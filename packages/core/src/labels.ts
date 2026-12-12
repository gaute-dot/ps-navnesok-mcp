/**
 * Norske tekster for risiko, faktorer og kilder. Brukes både på siden og i PDF-rapporten,
 * så de alltid sier det samme. Modulen er trygg å bruke i nettleseren.
 */
import type { FactorLevel } from "./legal";
import type { DomainStatus, MatchKind, RiskLevel } from "./types";

export { RISK_ORDER } from "./similarity";

/** Hvor like varene og tjenestene er, slik AI-en vurderer dem. */
export type GoodsSimilarity = "identical" | "similar" | "weak" | "dissimilar" | "unknown";
/** Hvor sterkt det eldre merket er (vid eller smal beskyttelse). */
export type MarkStrength = "high" | "normal" | "low" | "unknown";

export const RISK_LABEL: Record<RiskLevel, string> = {
  high: "Høy risiko",
  medium: "Middels risiko",
  low: "Lav risiko",
  none: "Ingen kjente hindringer",
};

export const MATCH_LABEL: Record<MatchKind, string> = {
  identical: "Identisk",
  phonetic: "Lyder likt",
  similar: "Ligner",
  contains: "Inneholder navnet",
  different: "Ulikt",
};

/** «unknown» brukes for faktorer regelverket ikke kan vurdere (f.eks. betydning uten AI). */
export const LEVEL_LABEL: Record<FactorLevel | "unknown", string> = {
  identical: "identisk",
  high: "høy",
  medium: "middels",
  low: "lav",
  none: "ingen",
  unknown: "ikke vurdert",
};

export const GOODS_LABEL: Record<GoodsSimilarity, string> = {
  identical: "identiske",
  similar: "like",
  weak: "svakt like",
  dissimilar: "ulike",
  unknown: "ukjent",
};

export const STRENGTH_LABEL: Record<MarkStrength, string> = {
  high: "sterkt (vid beskyttelse)",
  normal: "normalt",
  low: "svakt (smal beskyttelse)",
  unknown: "ukjent",
};

export const ISSUE_LABEL: Record<string, string> = {
  descriptive: "Beskrivende",
  laudatory: "Rosende",
  generic: "Generelt",
  geographic: "Geografisk",
  too_short: "For kort",
  misleading: "Kan villede",
  other: "Annet",
};

export type SourceKey = "patentstyret" | "brreg" | "norid" | "domains";
export const SOURCE_NAMES: Record<SourceKey, string> = {
  patentstyret: "Patentstyret",
  brreg: "Enhetsregisteret",
  norid: "Norid",
  domains: "RDAP",
};

export const DOMAIN_STATUS_LABEL: Record<DomainStatus, string> = { available: "ledig", taken: "opptatt", unknown: "ukjent" };
