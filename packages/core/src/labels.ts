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

/** Merketyper slik Patentstyret omtaler dem. */
export const MARK_TYPE_LABEL: Record<Exclude<import("./types").MarkType, "">, string> = {
  ord: "Ordmerke",
  figur: "Figurmerke",
  kombinert: "Kombinert merke",
  form: "Formmerke",
  farge: "Fargemerke",
  lyd: "Lydmerke",
  posisjon: "Posisjonsmerke",
  monster: "Mønstermerke",
  bevegelse: "Bevegelsesmerke",
  multimedia: "Multimediemerke",
  hologram: "Hologrammerke",
  annet: "Annen merketype",
};

/** Statuskoder fra ST.97 på norsk. Ukjente koder vises som de er. */
const STATUS_LABEL: [RegExp, string][] = [
  [/^registered$/i, "Registrert"],
  [/^pending$/i, "Under behandling"],
  [/^filed$/i, "Søknad levert"],
  [/^examined$/i, "Behandlet"],
  [/^published$/i, "Kunngjort"],
  [/^opposed$/i, "Innsigelse"],
  [/^(ended|ceased)$/i, "Avsluttet"],
  [/^expired$/i, "Utløpt"],
  [/^(refused|rejected)$/i, "Avslått"],
  [/^withdrawn$/i, "Trukket"],
  [/^(cancell?ed|canceled)$/i, "Slettet"],
  [/^surrendered$/i, "Oppgitt"],
  [/^lapsed$/i, "Bortfalt"],
];

export function statusLabel(status: string | undefined): string | undefined {
  if (!status) return undefined;
  return STATUS_LABEL.find(([re]) => re.test(status.trim()))?.[1] ?? status;
}

/**
 * Forbeholdet som vises ved vurderingen, nederst i resultatet, på forsiden og i PDF-en.
 * `ai`: om den utvidede vurderingen (KI) ble brukt. Uten den er vurderingen bare regelbasert,
 * og teksten sier det, så den alltid stemmer. `link` er teksten som lenker til søknadsskjemaet.
 */
export function disclaimerParts(ai: boolean): { lead: string; body: string; link: string; end: string } {
  return {
    lead: ai ? "Vurderingen er laget automatisk med kunstig intelligens (KI)." : "Vurderingen er laget automatisk ut fra faste regler.",
    body: "Den er bare veiledende og ikke bindende. For en gyldig vurdering, ta kontakt med en profesjonell rådgiver, for eksempel en varemerkefullmektig, eller",
    link: "send en søknad om registrering til Patentstyret",
    end: ".",
  };
}

/** Forbeholdet som ren tekst (PDF og skjermlesermeldinger). */
export function disclaimerText(ai: boolean): string {
  const p = disclaimerParts(ai);
  return `${p.lead} ${p.body} ${p.link}${p.end}`;
}

/** Forbeholdet på forsiden, før noe er søkt: avhenger av om utvidet vurdering er valgt. */
export function disclaimerBeforeSearch(ai: boolean): { lead: string; body: string; link: string; end: string } {
  return {
    ...disclaimerParts(ai),
    lead: ai
      ? "Vurderingen lages automatisk med kunstig intelligens (KI)."
      : "Vurderingen lages automatisk ut fra faste regler.",
  };
}
