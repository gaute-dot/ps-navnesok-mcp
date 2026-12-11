import Anthropic from "@anthropic-ai/sdk";
import { overallRisk, RISK_ORDER, scoreHit, type RiskLevel, type ScoredHit } from "@navnesok/core";
import { runAgent, type AgentOptions } from "./agent";
import { runBaseline } from "./baseline";
import { McpHub, remoteServersFromEnv } from "./hub";
import type { Emit, SearchRequest } from "./types";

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
  const query = typeof r.query === "string" ? r.query.trim().slice(0, 120) : "";
  if (query.length < 2) throw new Error("Skriv inn et navn på minst to tegn.");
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
  return { query, description: description || undefined, niceClasses, sources, tlds, ai: r.ai !== false };
}

/**
 * Kjører et fullstendig navnesøk og strømmer hendelser til `emit`:
 * 1. Første runde mot alle kilder (raskt, uten AI).
 * 2. AI-analyse med variantsøk, risikovurdering og navneforslag.
 */
export async function runSearch(req: SearchRequest, emit: Emit, opts: EngineOptions = {}): Promise<void> {
  const started = Date.now();
  const hub = opts.hub ?? (await getHub());
  const collected: ScoredHit[] = [];
  const tap: Emit = (e) => {
    if (e.type === "source") collected.push(...e.hits);
    emit(e);
  };

  emit({ type: "status", phase: "baseline", message: "Søker i Patentstyret, Enhetsregisteret og domeneregistrene …" });
  const baseline = await runBaseline(hub, req, tap);

  const useAi = req.ai !== false && (opts.aiAvailable ?? aiConfigured());
  let aiUsed = false;
  let risk: RiskLevel = overallRisk(collected);

  if (req.ai !== false && !useAi) {
    emit({
      type: "error",
      message: "AI-vurdering er ikke satt opp på serveren (mangler ANTHROPIC_API_KEY). Viser regelbasert vurdering.",
      recoverable: true,
    });
  }

  if (useAi) {
    emit({ type: "status", phase: "ai", message: "AI søker etter varianter og vurderer treffene …" });
    try {
      const { analysis, model } = await runAgent(hub, req, baseline, tap, opts);
      aiUsed = true;
      emit({ type: "analysis", analysis, model });
      // AI-vurderingen er normalt mer presis enn regelverket, men den kan ikke senke risikoen
      // under et identisk, aktivt varemerke.
      const hardFloor = collected.some(
        (h) => h.source === "patentstyret" && h.active && h.similarity.kind === "identical",
      );
      risk = hardFloor && RISK_ORDER[analysis.overallRisk] < RISK_ORDER.high ? "high" : analysis.overallRisk;
    } catch (e) {
      const message =
        e instanceof Anthropic.AuthenticationError
          ? "AI-analysen er ikke tilgjengelig (ugyldig API-nøkkel). Viser treff uten AI-vurdering."
          : e instanceof Anthropic.RateLimitError
            ? "AI-analysen er midlertidig overbelastet. Viser treff uten AI-vurdering."
            : `AI-analysen feilet: ${e instanceof Error ? e.message : String(e)}`;
      emit({ type: "error", message, recoverable: true });
    }
  }

  emit({ type: "status", phase: "done", message: "Ferdig" });
  emit({ type: "done", overallRisk: risk, aiUsed, durationMs: Date.now() - started });
}

export { scoreHit };
