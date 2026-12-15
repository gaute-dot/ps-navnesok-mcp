import type { FactorLevel, GoodsSimilarity, Lang, MarkStrength, RiskLevel, ScoredHit, SourceId } from "@navnesok/core";
import type { MeaningCategory, MeaningLang, MeaningLevel } from "@navnesok/core/labels";
import type { AbsoluteAssessment, DistinctivenessIssue } from "@navnesok/mcp-servers";

export type { AbsoluteAssessment };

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
  /** Språket svaret skal ha (meldinger, vurderingstekster). Standard: norsk. */
  lang?: Lang;
  /** Settes av motoren: ord i navnet uten særpreg (fra særpregssjekken). Ikke fra klienten. */
  weakWords?: string[];
}

/** Faktorene i forvekslingsvurderingen for ett treff, slik AI-en vurderer dem. */
export interface ConflictFactors {
  visual: FactorLevel;
  aural: FactorLevel;
  conceptual: FactorLevel;
  goodsServices: GoodsSimilarity;
  earlierMarkStrength: MarkStrength;
}

export interface ConflictAssessment {
  hitId: string;
  risk: Exclude<RiskLevel, "none">;
  reason: string;
  factors: ConflictFactors;
}

/** Absolutte registreringshindre: kan navnet i seg selv registreres? */
export interface AbsoluteGrounds {
  risk: "high" | "medium" | "low";
  assessment: string;
  findings: { word: string; issue: DistinctivenessIssue | "misleading" | "other"; explanation: string }[];
}

export interface Analysis {
  /** 2–4 setninger: samlet konklusjon. */
  summary: string;
  /** Relative hindre: risiko for konflikt med eldre rettigheter (varemerker, foretaksnavn). */
  relativeRisk: "high" | "medium" | "low";
  absoluteGrounds: AbsoluteGrounds;
  conflicts: ConflictAssessment[];
  variantsSearched: string[];
  nextSteps: string[];
}

/** Språksjekken: uheldige betydninger av navnet på andre språk. Egen vurdering, teller ikke i samlet risiko. */
export interface MeaningCheck {
  /** Regnet ut av funnene (se meaningRisk). */
  risk: MeaningLevel | "none";
  summary: string;
  findings: {
    language: MeaningLang;
    /** Ordet eller delen av navnet det gjelder. */
    form: string;
    meaning: string;
    category: MeaningCategory;
    severity: MeaningLevel;
    confidence: MeaningLevel;
  }[];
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
      /** Kilden har flere treff enn som ble hentet. */
      truncated?: boolean;
      note?: string;
      hits: ScoredHit[];
    }
  | { type: "tool"; tool: string; input: Record<string, unknown> }
  | { type: "absolute"; assessment: AbsoluteAssessment; via: "rules" }
  | { type: "analysis"; analysis: Analysis; model: string }
  /** Språksjekken. Uten meanings: den ble ikke fullført. */
  | { type: "meanings"; meanings?: MeaningCheck; model?: string }
  | { type: "error"; message: string; recoverable: boolean }
  | {
      type: "done";
      /** Det høyeste av relativ og absolutt risiko. */
      overallRisk: RiskLevel;
      relativeRisk: RiskLevel;
      absoluteRisk: RiskLevel;
      aiUsed: boolean;
      durationMs: number;
      cached?: boolean;
    };

/** Bruk av AI-modellen i ett søk (til logging og kostnadsoppfølging). */
export interface AiUsage {
  turns: number;
  toolCalls: number;
  /** Verktøykall modellen ba om, men som ikke ble kjørt fordi en grense var nådd. */
  toolCallsRefused?: number;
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
  relativeRisk: RiskLevel;
  absoluteRisk: RiskLevel;
  sources: Record<string, { calls: number; ok: number; failed: number; hits: number; errorKinds: string[] }>;
  usage?: AiUsage;
  /** Om resultatet kan caches (ingen midlertidige feil hos kildene eller AI-en). */
  cacheable: boolean;
}

export type Emit = (event: SearchEvent) => void;
