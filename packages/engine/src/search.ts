import Anthropic from "@anthropic-ai/sdk";
import { overallRisk, RISK_ORDER, scoreHit, type RiskLevel, type ScoredHit } from "@navnesok/core";
import { emptyUsage, runAgent, type AgentOptions } from "./agent";
import { runAbsoluteCheck, runBaseline } from "./baseline";
import { McpHub, remoteServersFromEnv } from "./hub";
import { runMeaningCheck } from "./meanings";
import { ProviderHttpError } from "./providers";
import type { Emit, SearchRequest, SearchSummary } from "./types";

export interface EngineOptions extends AgentOptions {
  hub?: McpHub;
  /** Overstyrer om AI er tilgjengelig. Standard: når ANTHROPIC_API_KEY (eller annen Anthropic-legitimasjon) er satt. */
  aiAvailable?: boolean;
}

let sharedHub: Promise<McpHub> | undefined;

/** Én delt hub per prosess; MCP-tilkoblingene gjenbrukes mellom søk. */
export function getHub(): Promise<McpHub> {
  sharedHub ??= McpHub.create({ remote: remoteServersFromEnv() }).catch((e) => {
    sharedHub = undefined;
    throw e;
  });
  return sharedHub;
}

export function aiConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NAVNESOK_DISABLE_AI === "1") return false;
  return Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE);
}

export function validateRequest(raw: unknown): SearchRequest {
  const r = (raw ?? {}) as Record<string, unknown>;
  const en = r.lang === "en";
  const query = typeof r.query === "string" ? r.query.trim().slice(0, 120) : "";
  if (query.length < 2) throw new Error(en ? "Enter a name of at least two characters." : "Skriv inn et navn på minst to tegn.");
  const description = typeof r.description === "string" ? r.description.trim().slice(0, 500) : undefined;
  const niceClasses = Array.isArray(r.niceClasses)
    ? r.niceClasses.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 45).slice(0, 45)
    : undefined;
  const allowed = ["patentstyret", "brreg", "norid", "domains"] as const;
  const sources = Array.isArray(r.sources)
    ? (r.sources.filter((s) => (allowed as readonly unknown[]).includes(s)) as SearchRequest["sources"])
    : undefined;
  const tlds = Array.isArray(r.tlds)
    ? r.tlds.filter((t): t is string => typeof t === "string" && /^[a-z]{2,24}$/i.test(t)).slice(0, 30)
    : undefined;
  return { query, description: description || undefined, niceClasses, sources, tlds, ai: r.ai !== false, ...(en ? { lang: "en" as const } : {}) };
}

/**
 * Kjører et fullstendig navnesøk og strømmer hendelser til `emit`:
 * 1. Første runde mot alle kilder (raskt, uten AI).
 * 2. AI-analyse med variantsøk og risikovurdering.
 */
/** Hele ord i navnet som særpregssjekken fant svake (deler av sammensatte ord tas ikke med). */
export function weakWordsFrom(a: { findings: { word: string; issue: string }[] } | undefined): string[] {
  return (a?.findings ?? []).filter((f) => f.issue !== "too_short").map((f) => f.word.toLowerCase());
}

export async function runSearch(req: SearchRequest, emit: Emit, opts: EngineOptions = {}): Promise<SearchSummary> {
  const started = Date.now();
  const hub = opts.hub ?? (await getHub());
  const collected: ScoredHit[] = [];
  const sources: SearchSummary["sources"] = {};
  let transientFailure = false;
  const tap: Emit = (e) => {
    if (e.type === "source") {
      collected.push(...e.hits);
      const s = (sources[e.source] ??= { calls: 0, ok: 0, failed: 0, hits: 0, errorKinds: [] });
      s.calls += 1;
      s.hits += e.hits.length;
      if (e.ok) s.ok += 1;
      else {
        s.failed += 1;
        if (e.errorKind && !s.errorKinds.includes(e.errorKind)) s.errorKinds.push(e.errorKind);
        if (e.errorKind !== "config") transientFailure = true;
      }
      // Domener som ikke kunne avgjøres (rate limit, tidsavbrudd) skal ikke caches.
      if (e.hits.some((h) => "domain" in h && h.status === "unknown" && h.method === "rdap")) transientFailure = true;
    }
    emit(e);
  };

  const en = req.lang === "en";
  emit({
    type: "status",
    phase: "baseline",
    message: en ? "Searching Patentstyret, Enhetsregisteret and the domain registries …" : "Søker i Patentstyret, Enhetsregisteret og domeneregistrene …",
  });
  // Særpregssjekken er lokal og rask; den kjøres først fordi ordene uten særpreg brukes i sammenligningen.
  const absoluteRules = await runAbsoluteCheck(hub, req, tap).catch(() => undefined);
  req = { ...req, weakWords: weakWordsFrom(absoluteRules) };
  const baseline = await runBaseline(hub, req, tap);

  const useAi = req.ai !== false && (opts.aiAvailable ?? aiConfigured());
  let aiUsed = false;
  let aiError: string | undefined;
  // Relativ risiko gjelder eldre rettigheter (varemerker og foretaksnavn). Et opptatt domene er et
  // praktisk problem, ikke en rettighet, og vises i domeneoversikten.
  let relativeRisk: RiskLevel = overallRisk(collected.filter((h) => !("domain" in h)));
  // Lav absolutt risiko betyr «ingen kjente hindringer»; bare middels og høy teller i samlet risiko.
  const absoluteLevel = (r: "high" | "medium" | "low" | undefined): RiskLevel => (r === "high" || r === "medium" ? r : "none");
  let absoluteRisk: RiskLevel = absoluteLevel(absoluteRules?.risk);
  const usage = emptyUsage();
  let meaningsDone: Promise<void> = Promise.resolve();
  let meaningsFailed = false;

  if (req.ai !== false && !useAi) {
    emit({
      type: "error",
      message: en
        ? "The extended assessment is not available. Showing the rule-based assessment."
        : "Den utvidede vurderingen er ikke tilgjengelig. Viser regelbasert vurdering.",
      recoverable: true,
    });
  }

  if (useAi) {
    emit({ type: "status", phase: "ai", message: en ? "Searching for variants and assessing the results …" : "Søker etter varianter og vurderer treffene …" });
    // Språksjekken går parallelt med hovedvurderingen og vises så snart den er ferdig.
    // Den har egen vurdering og påvirker ikke samlet risiko. Feiler den, vises resten som vanlig.
    meaningsDone = runMeaningCheck(hub, req, opts, usage).then(
      ({ meanings, model }) => emit({ type: "meanings", meanings, model }),
      () => {
        meaningsFailed = true;
        emit({ type: "meanings" });
      },
    );
    try {
      const { analysis, model } = await runAgent(hub, req, baseline, tap, opts, usage, absoluteRules);
      aiUsed = true;
      emit({ type: "analysis", analysis, model });
      // AI-vurderingen er normalt mer presis enn regelverket, men den kan ikke senke risikoen
      // under et identisk, aktivt varemerke i samme eller beslektet klasse.
      const hardFloor = collected.some(
        (h) =>
          h.source === "patentstyret" &&
          h.active &&
          h.similarity.kind === "identical" &&
          (h.classRelation === undefined || ["same", "related", "unknown"].includes(h.classRelation)),
      );
      relativeRisk = hardFloor && RISK_ORDER[analysis.relativeRisk] < RISK_ORDER.high ? "high" : analysis.relativeRisk;
      absoluteRisk = absoluteLevel(analysis.absoluteGrounds.risk);
    } catch (e) {
      const status = e instanceof Anthropic.APIError ? e.status : e instanceof ProviderHttpError ? e.status : undefined;
      const message =
        status === 401 || status === 403
          ? en
            ? "The extended assessment is not available right now. Showing the rule-based assessment."
            : "Den utvidede vurderingen er ikke tilgjengelig akkurat nå. Viser regelbasert vurdering."
          : status === 429
            ? en
              ? "The service is overloaded right now. Showing the rule-based assessment."
              : "Tjenesten er overbelastet akkurat nå. Viser regelbasert vurdering."
            : // Ikke vis rå feiltekst (kan inneholde API-detaljer). Feiltypen logges som aiError.
              en
              ? "The extended assessment could not be completed. Showing the rule-based assessment."
              : "Den utvidede vurderingen kunne ikke fullføres. Viser regelbasert vurdering.";
      aiError = status !== undefined ? `api_${status}` : e instanceof Error ? e.name : "unknown";
      emit({ type: "error", message, recoverable: true });
    }
  }

  await meaningsDone;
  const durationMs = Date.now() - started;
  emit({ type: "status", phase: "done", message: en ? "Done" : "Ferdig" });
  const risk: RiskLevel = RISK_ORDER[absoluteRisk] > RISK_ORDER[relativeRisk] ? absoluteRisk : relativeRisk;
  emit({ type: "done", overallRisk: risk, relativeRisk, absoluteRisk, aiUsed, durationMs });
  return {
    durationMs,
    aiRequested: req.ai !== false,
    aiUsed,
    aiError,
    overallRisk: risk,
    relativeRisk,
    absoluteRisk,
    sources,
    usage: usage.turns > 0 ? usage : undefined,
    cacheable: !transientFailure && !aiError && !meaningsFailed,
  };
}

export { scoreHit };
