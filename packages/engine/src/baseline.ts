import { DEFAULT_TLDS, scoreHit, type ScoreContext, type SourceId, type SourceResult } from "@navnesok/core";
import type { McpHub } from "./hub";
import type { AbsoluteAssessment, Emit, SearchRequest } from "./types";

/** Tolker et verktøysvar som et SourceResult dersom det har riktig form. */
export function asSourceResult(data: unknown): SourceResult | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Partial<SourceResult>;
  if (typeof d.source === "string" && Array.isArray(d.hits) && typeof d.ok === "boolean") return d as SourceResult;
  return null;
}

/** Sender et kilderesultat til klienten, beriket med likhet og risiko. */
export function emitSource(
  emit: Emit,
  originalQuery: string,
  result: SourceResult,
  via: "baseline" | "ai",
  ctx: ScoreContext = {},
): void {
  emit({
    type: "source",
    source: result.source,
    query: result.query,
    via,
    ok: result.ok,
    error: result.error,
    errorKind: result.ok ? undefined : (result.errorKind ?? "transient"),
    total: result.total,
    ...(result.truncated ? { truncated: true } : {}),
    ...(result.note ? { note: result.note } : {}),
    hits: result.hits.map((h) => scoreHit(originalQuery, h, result.query, ctx)),
  });
}

/**
 * Første, deterministiske runde: det eksakte navnet slås opp i alle kilder
 * parallelt via MCP-serverne. Gir brukeren treff raskt, også uten AI.
 */
/**
 * Regelbasert sjekk av absolutte registreringshindre (særpreg) via Nice-serveren.
 * Returnerer undefined hvis serveren ikke er koblet til eller svaret har feil form.
 */
export async function runAbsoluteCheck(hub: McpHub, req: SearchRequest, emit: Emit): Promise<AbsoluteAssessment | undefined> {
  if (!hub.hasServer("nice")) return undefined;
  const out = await hub.call("nice", "check_distinctiveness", { name: req.query, classes: req.niceClasses ?? [], ...(req.lang === "en" ? { lang: "en" } : {}) });
  const a = out.data as AbsoluteAssessment | undefined;
  if (!out.ok || !a || typeof a.risk !== "string" || !Array.isArray(a.findings)) return undefined;
  emit({ type: "absolute", assessment: a, via: "rules" });
  return a;
}

export async function runBaseline(hub: McpHub, req: SearchRequest, emit: Emit): Promise<SourceResult[]> {
  const sources = new Set<SourceId>(req.sources ?? ["patentstyret", "brreg", "norid", "domains"]);
  const calls: Promise<SourceResult | null>[] = [];
  const call = async (server: SourceId, tool: string, args: Record<string, unknown>) => {
    if (!hub.hasServer(server)) return null;
    const out = await hub.call(server, tool, args);
    const result = asSourceResult(out.data) ?? {
      source: server,
      query: req.query,
      ok: false,
      error: out.text || "Ukjent svar fra kilden",
      hits: [],
    };
    emitSource(emit, req.query, result, "baseline", { niceClasses: req.niceClasses, weakWords: req.weakWords });
    return result;
  };

  if (sources.has("patentstyret")) {
    // Ikke filtrer på klasse her: alle treff vises, og klassene vektes i risikovurderingen.
    calls.push(call("patentstyret", "search_trademarks", { text: req.query }));
  }
  if (sources.has("brreg")) calls.push(call("brreg", "search_companies", { name: req.query, size: 30 }));
  if (sources.has("norid")) calls.push(call("norid", "check_name_as_no_domain", { name: req.query }));
  if (sources.has("domains")) calls.push(call("domains", "check_domains", { label: req.query, tlds: req.tlds ?? DEFAULT_TLDS }));

  const results = await Promise.all(calls);
  return results.filter((r): r is SourceResult => r !== null);
}
