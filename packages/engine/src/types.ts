import type { RiskLevel, ScoredHit, SourceId } from "@navnesok/core";

export interface SearchRequest {
  /** Navnet som skal undersøkes. */
  query: string;
  /** Valgfri beskrivelse av hva navnet skal brukes til (bransje, varer og tjenester). */
  description?: string;
  /** Valgfrie Nice-klasser (1–45) å vurdere varemerker mot. */
  niceClasses?: number[];
  /** Kilder som skal tas med. Standard: alle. */
  sources?: SourceId[];
  /** Toppdomener utenom .no. */
  tlds?: string[];
  /** Bruk AI-analyse når den er tilgjengelig. Standard: true. */
  ai?: boolean;
}

export interface ConflictAssessment {
  hitId: string;
  risk: Exclude<RiskLevel, "none">;
  reason: string;
}

export interface NameSuggestion {
  name: string;
  rationale: string;
  noDomain: "available" | "taken" | "unknown" | "unchecked";
}

export interface Analysis {
  summary: string;
  overallRisk: "high" | "medium" | "low";
  distinctiveness: string;
  conflicts: ConflictAssessment[];
  variantsSearched: string[];
  suggestions: NameSuggestion[];
  nextSteps: string[];
}

export type SearchEvent =
  | { type: "status"; phase: "baseline" | "ai" | "done"; message: string }
  | {
      type: "source";
      source: SourceId | string;
      query: string;
      via: "baseline" | "ai";
      ok: boolean;
      error?: string;
      errorKind?: "config" | "transient";
      total?: number;
      hits: ScoredHit[];
    }
  | { type: "tool"; tool: string; input: Record<string, unknown> }
  | { type: "analysis"; analysis: Analysis; model: string }
  | { type: "error"; message: string; recoverable: boolean }
  | { type: "done"; overallRisk: RiskLevel; aiUsed: boolean; durationMs: number; cached?: boolean };

/** Bruk av AI-modellen i ett søk (til logging og kostnadsoppfølging). */
export interface AiUsage {
  turns: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

/** Oppsummering av ett søk uten søkeordet, trygt å logge. */
export interface SearchSummary {
  durationMs: number;
  aiRequested: boolean;
  aiUsed: boolean;
  aiError?: string;
  overallRisk: RiskLevel;
  sources: Record<string, { calls: number; ok: number; failed: number; hits: number; errorKinds: string[] }>;
  usage?: AiUsage;
  /** Om resultatet kan caches (ingen midlertidige feil hos kildene eller AI-en). */
  cacheable: boolean;
}

export type Emit = (event: SearchEvent) => void;
