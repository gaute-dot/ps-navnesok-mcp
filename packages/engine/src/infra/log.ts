import type { SearchSummary } from "../types";

/**
 * Strukturert logging uten personopplysninger: én JSON-linje per søk.
 * Søkeordet, beskrivelsen, IP-adressen og treffene logges aldri. Søkeord kan
 * avsløre forretningsplaner før et navn er registrert.
 */
export interface SearchLogEntry {
  event: "search" | "classes" | "report";
  outcome: "ok" | "cached" | "rate_limited" | "invalid" | "error";
  /** Satt når søket kom fra MCP-endepunktet (/api/mcp) og ikke fra nettsiden. */
  via?: "mcp";
  durationMs?: number;
  aiRequested?: boolean;
  aiUsed?: boolean;
  aiDenied?: string;
  aiError?: string;
  overallRisk?: string;
  relativeRisk?: string;
  absoluteRisk?: string;
  queryLength?: number;
  sources?: SearchSummary["sources"];
  usage?: SearchSummary["usage"];
  store?: string;
  error?: string;
  /** Klasseforslag: regelbasert eller AI, og antall foreslåtte klasser. */
  method?: string;
  classCount?: number;
}

export function logSearch(entry: SearchLogEntry): void {
  if (process.env.NAVNESOK_LOG === "off") return;
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }));
}

export function summaryToLog(s: SearchSummary): Pick<
  SearchLogEntry,
  "durationMs" | "aiRequested" | "aiUsed" | "aiError" | "overallRisk" | "relativeRisk" | "absoluteRisk" | "sources" | "usage"
> {
  return {
    durationMs: s.durationMs,
    aiRequested: s.aiRequested,
    aiUsed: s.aiUsed,
    aiError: s.aiError,
    overallRisk: s.overallRisk,
    relativeRisk: s.relativeRisk,
    absoluteRisk: s.absoluteRisk,
    sources: s.sources,
    usage: s.usage,
  };
}
