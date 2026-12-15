/**
 * Merketyper etter WIPO ST.96/ST.97 (markFeatureCategory). Tom streng: ukjent.
 * «form» er tredimensjonale merker (formmerker).
 */
export type MarkType =
  | "ord"
  | "figur"
  | "kombinert"
  | "form"
  | "farge"
  | "lyd"
  | "posisjon"
  | "monster"
  | "bevegelse"
  | "multimedia"
  | "hologram"
  | "annet"
  | "";

import type { ClassRelation } from "./nice";

/** Kildene navnesøket henter data fra. */
export type SourceId = "patentstyret" | "brreg" | "norid" | "domains";

export const SOURCE_LABELS: Record<SourceId, string> = {
  patentstyret: "Varemerker (Patentstyret)",
  brreg: "Foretak (Enhetsregisteret)",
  norid: ".no-domener (Norid)",
  domains: "Domener (andre toppdomener)",
};

/** Hvor likt et treff er det søkte navnet. Sortert fra mest til minst likt. */
export type MatchKind = "identical" | "phonetic" | "similar" | "contains" | "different";

export interface Similarity {
  kind: MatchKind;
  /** 0–1, der 1 er identisk. */
  score: number;
  /** Kort, menneskelesbar begrunnelse på norsk. */
  reason: string;
}

export type RiskLevel = "high" | "medium" | "low" | "none";

export interface TrademarkHit {
  source: "patentstyret";
  id: string;
  name: string;
  applicationNumber?: string;
  registrationNumber?: string;
  status?: string;
  active: boolean;
  /** Nice-klasser (varer og tjenester). */
  classes: number[];
  owner?: string;
  markType?: MarkType;
  imageUrl?: string;
  url?: string;
  applicationDate?: string;
  registrationDate?: string;
  expiryDate?: string;
  /** Internasjonal registrering (Madrid) med virkning i Norge. */
  international?: boolean;
  /** Varene og tjenestene merket er registrert for, per klasse (forkortet tekst). */
  goods?: { class: number; text: string }[];
  /** Forbehold, f.eks. «Ved registrering oppnås ikke enerett for …». */
  disclaimer?: string;
  /** Registrert på grunnlag av innarbeidelse (bruk) fordi merket i seg selv manglet særpreg. */
  acquiredDistinctiveness?: boolean;
}

export interface CompanyHit {
  source: "brreg";
  id: string;
  name: string;
  orgnr: string;
  orgForm?: string;
  /** Kode for organisasjonsformen i Enhetsregisteret (AS, ENK …). */
  orgFormCode?: string;
  municipality?: string;
  industry?: string;
  industryCode?: string;
  registered?: string;
  active: boolean;
  status: "aktiv" | "konkurs" | "under avvikling" | "slettet";
  subunit: boolean;
  url: string;
}

export type DomainStatus = "available" | "taken" | "unknown";

export interface DomainHit {
  source: "norid" | "domains";
  id: string;
  domain: string;
  tld: string;
  status: DomainStatus;
  /** Hvordan statusen ble avgjort. */
  method: "rdap" | "dns" | "none";
  registrar?: string;
  registered?: string;
  note?: string;
}

export type Hit = TrademarkHit | CompanyHit | DomainHit;

/** Resultat fra ett kall mot én kilde, slik MCP-serverne returnerer det. */
export interface SourceResult<T extends Hit = Hit> {
  source: SourceId;
  query: string;
  ok: boolean;
  /** Satt når kilden ikke kunne svare (manglende nøkkel, nettverksfeil, rate limit). */
  error?: string;
  /** «config» = oppsettfeil (f.eks. manglende nøkkel), «transient» = midlertidig feil hos kilden. */
  errorKind?: "config" | "transient";
  total?: number;
  /** Kilden har flere treff enn som ble hentet. Treff kan mangle. */
  truncated?: boolean;
  /** Merknad om resultatet, f.eks. at en side ikke kunne hentes. */
  note?: string;
  hits: T[];
}

/** Et treff beriket med likhet og risiko mot det opprinnelige søket. */
export type ScoredHit = Hit & {
  similarity: Similarity;
  risk: RiskLevel;
  /** Søkeordet (eventuelt en variant) som ga treffet. */
  matchedQuery: string;
  /** Varemerker: merkets klasser mot brukerens klasser. Foretak: bransjen (NACE) mot brukerens klasser. */
  classRelation?: ClassRelation;
};
