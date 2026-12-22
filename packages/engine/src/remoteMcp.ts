/**
 * Hele navnesøket som ett MCP-verktøy, for AI-assistenter som kobler seg til nettstedet
 * (apps/web/app/api/mcp/route.ts).
 *
 * Verktøyet kjører samme søk som nettsiden, men uten nettstedets egen AI-vurdering: assistenten
 * som kaller verktøyet, er selv en språkmodell. Svaret er en kort oppsummering med en lenke
 * til hele vurderingen på nettstedet.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { RISK_ORDER, type CompanyHit, type DomainHit, type RiskLevel, type ScoredHit, type TrademarkHit } from "@navnesok/core";
import { companyStatusLabel, ruleText, statusLabel } from "@navnesok/core/labels";
import { classRelationLabel } from "@navnesok/core/nice";
import { toSearchParams } from "@navnesok/core/share";
import type { Lang } from "@navnesok/core/i18n";
import { suggestClassesByRules } from "./classes";
import type { SearchEvent, SearchRequest } from "./types";

/** Hvor mange treff med risiko som tas med i oppsummeringen. */
export const MAX_CONFLICTS = 10;

export interface NameSearchSummary {
  name: string;
  classes: number[];
  overallRisk: RiskLevel;
  relativeRisk: RiskLevel;
  absoluteRisk: RiskLevel;
  distinctiveness?: { risk: string; summary: string; findings: { word: string; issue: string; explanation?: string }[] };
  /** Treffene med høyest risiko, høyeste først. */
  conflicts: {
    register: "trademark" | "company";
    name: string;
    risk: RiskLevel;
    match: string;
    status?: string;
    active: boolean;
    classes?: number[];
    classRelation?: string;
    owner?: string;
    orgnr?: string;
    industry?: string;
    url?: string;
  }[];
  /** Antall treff med risiko som ikke er med i conflicts. */
  moreConflicts: number;
  counts: { trademarks: number; companies: number };
  /** Domenene etter status. unknown: registeret svarte ikke. */
  domains: { available: string[]; taken: string[]; unknown: string[] };
  /** Kilder som ikke svarte; treff kan mangle. */
  unavailable: string[];
  /** Hele vurderingen på nettstedet, med AI-vurdering, varianter, klasser og PDF. */
  fullReview: string;
  cached: boolean;
  note: string;
}

const NOTE = {
  nb:
    "Veiledende, regelbasert vurdering av eksakte navnetreff. Den er ikke et juridisk råd og ikke en garanti for registrering. " +
    "Lenken i fullReview gir hele vurderingen med AI, stavevarianter og PDF-rapport.",
  en:
    "Guidance from a rule-based check of exact name matches. It is not legal advice and does not guarantee registration. " +
    "The fullReview link gives the full assessment with AI, spelling variants and a PDF report.",
};

/** Lenken til samme søk på nettstedet. Uten ai=0, så nettstedet gir hele vurderingen. */
export function fullReviewUrl(siteUrl: string, req: SearchRequest): string {
  const params = toSearchParams({
    query: req.query,
    description: req.description,
    niceClasses: req.niceClasses ?? [],
    sources: ["patentstyret", "brreg", "norid", "domains"],
    ai: true,
  });
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}${req.lang === "en" ? "/en" : "/"}?${params.toString()}`;
}

/** Lager oppsummeringen av hendelsene fra ett søk. */
export function summarizeSearch(events: SearchEvent[], req: SearchRequest, siteUrl: string): NameSearchSummary {
  const lang: Lang = req.lang === "en" ? "en" : "nb";
  const hits = new Map<string, ScoredHit>();
  const unavailable = new Set<string>();
  let done: Extract<SearchEvent, { type: "done" }> | undefined;
  let absolute: Extract<SearchEvent, { type: "absolute" }>["assessment"] | undefined;
  for (const e of events) {
    if (e.type === "source") {
      if (!e.ok) unavailable.add(e.source);
      for (const h of e.hits) {
        const prev = hits.get(h.id);
        if (!prev || RISK_ORDER[h.risk] > RISK_ORDER[prev.risk]) hits.set(h.id, h);
      }
    } else if (e.type === "done") done = e;
    else if (e.type === "absolute") absolute = e.assessment;
  }

  const all = [...hits.values()];
  const trademarks = all.filter((h) => h.source === "patentstyret");
  const companies = all.filter((h) => h.source === "brreg");
  const risky = [...trademarks, ...companies]
    .filter((h) => h.risk !== "none")
    .sort((a, b) => RISK_ORDER[b.risk] - RISK_ORDER[a.risk] || b.similarity.score - a.similarity.score);

  const conflicts = risky.slice(0, MAX_CONFLICTS).map((h) => {
    const relation = h.classRelation ? classRelationLabel(h.classRelation, lang) : undefined;
    if (h.source === "patentstyret") {
      const t = h as ScoredHit & TrademarkHit;
      return {
        register: "trademark" as const,
        name: t.name,
        risk: t.risk,
        match: ruleText(t.similarity.reason, lang),
        status: statusLabel(t.status, lang) ?? t.status,
        active: t.active,
        classes: t.classes,
        classRelation: relation,
        owner: t.owner,
        url: t.url,
      };
    }
    const c = h as ScoredHit & CompanyHit;
    return {
      register: "company" as const,
      name: c.name,
      risk: c.risk,
      match: ruleText(c.similarity.reason, lang),
      status: companyStatusLabel(c.status, lang),
      active: c.active,
      classRelation: relation,
      orgnr: c.orgnr,
      industry: c.industry,
      url: c.url,
    };
  });

  const domains: NameSearchSummary["domains"] = { available: [], taken: [], unknown: [] };
  for (const d of all.filter((h): h is ScoredHit & DomainHit => h.source === "norid" || h.source === "domains")) {
    domains[d.status === "available" || d.status === "taken" ? d.status : "unknown"].push(d.domain);
  }
  for (const list of Object.values(domains)) list.sort();

  return {
    name: req.query,
    classes: req.niceClasses ?? [],
    overallRisk: done?.overallRisk ?? "none",
    relativeRisk: done?.relativeRisk ?? "none",
    absoluteRisk: done?.absoluteRisk ?? "none",
    distinctiveness: absolute && {
      risk: absolute.risk,
      summary: absolute.summary,
      findings: absolute.findings.map((f) => ({ word: f.word, issue: f.issue, explanation: f.explanation })),
    },
    conflicts,
    moreConflicts: Math.max(0, risky.length - MAX_CONFLICTS),
    counts: { trademarks: trademarks.length, companies: companies.length },
    domains,
    unavailable: [...unavailable],
    fullReview: fullReviewUrl(siteUrl, req),
    cached: Boolean(done?.cached),
    note: NOTE[lang],
  };
}

export type SearchRunner = (req: SearchRequest) => Promise<
  { ok: true; events: SearchEvent[] } | { ok: false; error: string; retryAfterSeconds?: number }
>;

export interface RemoteMcpOptions {
  /** Kjører et regelbasert søk (med nettstedets cache og grenser). */
  search: SearchRunner;
  /** Nettstedets adresse, til lenken med hele vurderingen. */
  siteUrl: string;
  version?: string;
}

const text = (value: unknown, isError = false) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

/** MCP-serveren nettstedet tilbyr på /api/mcp. Én ny server per forespørsel (tilstandsløs). */
export function createRemoteMcpServer(opts: RemoteMcpOptions): McpServer {
  const server = new McpServer(
    { name: "navnesok", title: "Navnesøk", version: opts.version ?? "0.1.0" },
    {
      instructions:
        "Checks whether a name is free to use in Norway as a trademark, company name and domain. " +
        "Call suggest_classes first when the user describes the business but gives no Nice classes, then search_name with the classes. " +
        "Always give the user the fullReview link from search_name for the complete assessment, and say that the result is guidance, not legal advice.",
    },
  );

  server.registerTool(
    "search_name",
    {
      title: "Search a name",
      description:
        "Searches the Norwegian trademark register (Patentstyret), the register of companies (Enhetsregisteret) and .no and other domains for a name, " +
        "in one call, and assesses the risk with Navnesøk's rule-based model. " +
        "Returns the overall risk, the strongest conflicts with reasons, a distinctiveness check (is the name descriptive?), domain status, " +
        "and fullReview: a link to the full assessment on the Navnesøk website (with AI, spelling variants and a PDF report). " +
        "Only exact and near-exact matches of the name are searched; the website's AI also searches variants.",
      inputSchema: {
        name: z.string().min(2).max(120).describe("The name to check, e.g. «Fjellbris»"),
        classes: z
          .array(z.number().int().min(1).max(45))
          .max(45)
          .optional()
          .describe("Nice classes for the goods and services the name will be used for. Without classes, trademarks are not assessed against an industry."),
        description: z
          .string()
          .max(500)
          .optional()
          .describe("What the name will be used for, in the user's words. Included in the fullReview link, where the website suggests classes from it."),
        lang: z.enum(["nb", "en"]).optional().describe("Language of the texts in the answer: nb (Norwegian, default) or en (English)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ name, classes, description, lang }) => {
      const req: SearchRequest = {
        query: name.trim(),
        description: description?.trim() || undefined,
        niceClasses: classes?.length ? [...new Set(classes)].sort((a, b) => a - b) : undefined,
        ai: false,
        ...(lang === "en" ? { lang: "en" as const } : {}),
      };
      const result = await opts.search(req);
      if (!result.ok) return text({ error: result.error, retryAfterSeconds: result.retryAfterSeconds }, true);
      return text(summarizeSearch(result.events, req, opts.siteUrl));
    },
  );

  server.registerTool(
    "suggest_classes",
    {
      title: "Suggest Nice classes",
      description:
        "Suggests Nice classes (1–45) for a description of the business, using the official Norwegian Nice list and Navnesøk's rules. " +
        "Works best with a description in Norwegian. Returns classes with headings, confidence and matching official terms. " +
        "Use the classes in search_name.",
      inputSchema: {
        description: z.string().min(3).max(500).describe("What the name will be used for, e.g. «vi selger vegansk iskrem fra en matbil»"),
        lang: z.enum(["nb", "en"]).optional().describe("Language of the texts in the answer: nb (default) or en"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ description, lang }) => {
      const r = suggestClassesByRules(description, lang === "en" ? "en" : "nb");
      return text({
        suggestions: r.suggestions.map((s) => ({
          class: s.class,
          heading: s.heading,
          confidence: s.confidence,
          reason: s.reason,
          terms: s.terms.slice(0, 5),
        })),
        consider: r.consider,
      });
    },
  );

  return server;
}

/** Accept-verdien MCP-standarden krever for POST i Streamable HTTP. */
export const MCP_ACCEPT = "application/json, text/event-stream";

/**
 * Noen klienter og testkommandoer (blant annet eksempelet i Mistrals veiledning) sender ikke
 * Accept-hodet MCP krever, og SDK-en svarer da 406. Serveren svarer uansett med JSON, så en
 * manglende eller ufullstendig Accept byttes ut med standardverdien. Andre hoder beholdes.
 */
export function withMcpAccept(headers: Headers): Headers {
  const accept = headers.get("accept") ?? "";
  if (accept.includes("application/json") && accept.includes("text/event-stream")) return headers;
  const fixed = new Headers(headers);
  fixed.set("accept", MCP_ACCEPT);
  return fixed;
}
