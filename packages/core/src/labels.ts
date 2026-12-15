/**
 * Norske tekster for risiko, faktorer og kilder. Brukes både på siden og i PDF-rapporten,
 * så de alltid sier det samme. Modulen er trygg å bruke i nettleseren.
 */
import type { Lang } from "./i18n";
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

/** Statuskoder fra ST.97 på norsk og engelsk. Ukjente koder vises som de er. */
const STATUS_LABEL: [RegExp, string, string][] = [
  [/^registered$/i, "Registrert", "Registered"],
  [/^pending$/i, "Under behandling", "Pending"],
  [/^filed$/i, "Søknad levert", "Filed"],
  [/^examined$/i, "Behandlet", "Examined"],
  [/^published$/i, "Kunngjort", "Published"],
  [/^opposed$/i, "Innsigelse", "Opposed"],
  [/^(ended|ceased)$/i, "Avsluttet", "Ended"],
  [/^expired$/i, "Utløpt", "Expired"],
  [/^(refused|rejected)$/i, "Avslått", "Refused"],
  [/^withdrawn$/i, "Trukket", "Withdrawn"],
  [/^(cancell?ed|canceled)$/i, "Slettet", "Cancelled"],
  [/^surrendered$/i, "Oppgitt", "Surrendered"],
  [/^lapsed$/i, "Bortfalt", "Lapsed"],
];

/**
 * Klassene som tekst: «klasse 30, 43» på norsk, «class 30» og «classes 30, 43» på engelsk.
 * `capital` gir stor forbokstav, til starten av en linje.
 */
export function classesText(classes: number[], lang: Lang = "nb", capital = false): string {
  const word = lang === "en" ? (classes.length === 1 ? "class" : "classes") : "klasse";
  const text = `${word} ${classes.join(", ")}`;
  return capital ? text[0]!.toUpperCase() + text.slice(1) : text;
}

export function statusLabel(status: string | undefined, lang: Lang = "nb"): string | undefined {
  if (!status) return undefined;
  const row = STATUS_LABEL.find(([re]) => re.test(status.trim()));
  return row ? (lang === "en" ? row[2] : row[1]) : status;
}

/**
 * Forbeholdet som vises ved vurderingen, nederst i resultatet, på forsiden og i PDF-en.
 * `ai`: om den utvidede vurderingen (KI) ble brukt. Uten den er vurderingen bare regelbasert,
 * og teksten sier det, så den alltid stemmer. `link` er teksten som lenker til søknadsskjemaet.
 */
export function disclaimerParts(ai: boolean, lang: Lang = "nb"): { lead: string; body: string; link: string; end: string } {
  if (lang === "en") {
    return {
      lead: ai ? "This assessment was made automatically using artificial intelligence (AI)." : "This assessment was made automatically using fixed rules.",
      body: "It is for guidance only and is not binding. For a valid assessment, contact a professional adviser, such as a trademark attorney, or",
      link: "file an application for registration with Patentstyret",
      end: ".",
    };
  }
  return {
    lead: ai ? "Vurderingen er laget automatisk med kunstig intelligens (KI)." : "Vurderingen er laget automatisk ut fra faste regler.",
    body: "Den er bare veiledende og ikke bindende. For en gyldig vurdering, ta kontakt med en profesjonell rådgiver, for eksempel en varemerkefullmektig, eller",
    link: "send en søknad om registrering til Patentstyret",
    end: ".",
  };
}

/** Forbeholdet som ren tekst (PDF og skjermlesermeldinger). */
export function disclaimerText(ai: boolean, lang: Lang = "nb"): string {
  const p = disclaimerParts(ai, lang);
  return `${p.lead} ${p.body} ${p.link}${p.end}`;
}

/** Forbeholdet på forsiden, før noe er søkt: avhenger av om utvidet vurdering er valgt. */
export function disclaimerBeforeSearch(ai: boolean, lang: Lang = "nb"): { lead: string; body: string; link: string; end: string } {
  const lead =
    lang === "en"
      ? ai
        ? "The assessment is made automatically using artificial intelligence (AI)."
        : "The assessment is made automatically using fixed rules."
      : ai
        ? "Vurderingen lages automatisk med kunstig intelligens (KI)."
        : "Vurderingen lages automatisk ut fra faste regler.";
  return { ...disclaimerParts(ai, lang), lead };
}

// ---- Engelsk ----------------------------------------------------------------

const RISK_LABEL_EN: Record<RiskLevel, string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
  none: "No known obstacles",
};

const MATCH_LABEL_EN: Record<MatchKind, string> = {
  identical: "Identical",
  phonetic: "Sounds alike",
  similar: "Similar",
  contains: "Contains the name",
  different: "Different",
};

const LEVEL_LABEL_EN: Record<FactorLevel | "unknown", string> = {
  identical: "identical",
  high: "high",
  medium: "medium",
  low: "low",
  none: "none",
  unknown: "not assessed",
};

const GOODS_LABEL_EN: Record<GoodsSimilarity, string> = {
  identical: "identical",
  similar: "similar",
  weak: "slightly similar",
  dissimilar: "dissimilar",
  unknown: "unknown",
};

const STRENGTH_LABEL_EN: Record<MarkStrength, string> = {
  high: "strong (broad protection)",
  normal: "normal",
  low: "weak (narrow protection)",
  unknown: "unknown",
};

const ISSUE_LABEL_EN: Record<string, string> = {
  descriptive: "Descriptive",
  laudatory: "Laudatory",
  generic: "Generic",
  geographic: "Geographical",
  too_short: "Too short",
  misleading: "Potentially misleading",
  other: "Other",
};

const DOMAIN_STATUS_LABEL_EN: Record<DomainStatus, string> = { available: "available", taken: "taken", unknown: "unknown" };

const MARK_TYPE_LABEL_EN: typeof MARK_TYPE_LABEL = {
  ord: "Word mark",
  figur: "Figurative mark",
  kombinert: "Combined mark",
  form: "Shape mark",
  farge: "Colour mark",
  lyd: "Sound mark",
  posisjon: "Position mark",
  monster: "Pattern mark",
  bevegelse: "Motion mark",
  multimedia: "Multimedia mark",
  hologram: "Hologram mark",
  annet: "Other mark type",
};

/** Foretaksstatus fra Enhetsregisteret. */
const COMPANY_STATUS: Record<string, [string, string]> = {
  aktiv: ["aktiv", "Active"],
  konkurs: ["konkurs", "Bankrupt"],
  "under avvikling": ["under avvikling", "Being wound up"],
  slettet: ["slettet", "Deleted"],
};

export function companyStatusLabel(status: string, lang: Lang = "nb"): string {
  const row = COMPANY_STATUS[status];
  return row ? (lang === "en" ? row[1] : row[0]) : status;
}

export interface Labels {
  RISK_LABEL: Record<RiskLevel, string>;
  MATCH_LABEL: Record<MatchKind, string>;
  LEVEL_LABEL: Record<FactorLevel | "unknown", string>;
  GOODS_LABEL: Record<GoodsSimilarity, string>;
  STRENGTH_LABEL: Record<MarkStrength, string>;
  ISSUE_LABEL: Record<string, string>;
  DOMAIN_STATUS_LABEL: Record<DomainStatus, string>;
  MARK_TYPE_LABEL: typeof MARK_TYPE_LABEL;
}

/** Alle etikettene på ett språk. */
export function labelsFor(lang: Lang): Labels {
  return lang === "en"
    ? {
        RISK_LABEL: RISK_LABEL_EN,
        MATCH_LABEL: MATCH_LABEL_EN,
        LEVEL_LABEL: LEVEL_LABEL_EN,
        GOODS_LABEL: GOODS_LABEL_EN,
        STRENGTH_LABEL: STRENGTH_LABEL_EN,
        ISSUE_LABEL: ISSUE_LABEL_EN,
        DOMAIN_STATUS_LABEL: DOMAIN_STATUS_LABEL_EN,
        MARK_TYPE_LABEL: MARK_TYPE_LABEL_EN,
      }
    : { RISK_LABEL, MATCH_LABEL, LEVEL_LABEL, GOODS_LABEL, STRENGTH_LABEL, ISSUE_LABEL, DOMAIN_STATUS_LABEL, MARK_TYPE_LABEL };
}

/**
 * Korte, faste tekster fra regelmotoren og registrene (likhetsbegrunnelser, kildemerknader og
 * feil) på engelsk. Tekstene lages på norsk i motoren; her oversettes de kjente til visning.
 * Ukjente tekster vises som de er.
 */
const RULE_TEXTS_EN: [RegExp, string | ((...m: string[]) => string)][] = [
  // Likhet
  [/^Ingen sammenlignbar tekst$/, "No comparable text"],
  [/^Identisk navn$/, "Identical name"],
  [/^Uttales likt$/, "Pronounced the same"],
  [/^1 bokstav forskjell$/, "1 letter different"],
  [/^(\d+) bokstaver forskjell$/, (_, n) => `${n} letters different`],
  [/^Ligner i lyd$/, "Sounds similar"],
  [/^Inneholder det søkte navnet$/, "Contains the searched name"],
  [/^Er en del av det søkte navnet$/, "Is part of the searched name"],
  [/^Inneholder samme bokstavrekke$/, "Contains the same sequence of letters"],
  [/^Ulikt navn$/, "Different name"],
  [/^Bare felles ord uten særpreg$/, "Only common words without distinctiveness"],
  [/^Felles ord uten særpreg teller lite; resten av navnet er ulikt$/, "Common words without distinctiveness count for little; the rest of the name is different"],
  // Kildemerknader
  [/^Viser (\d+) av (\d+) foretak fra Enhetsregisteret, de mest relevante først\.$/, (_, n, t) => `Showing ${n} of ${t} companies from Enhetsregisteret, most relevant first.`],
  [/^Viser de første (\d+) treffene fra Patentstyret\. Registeret har flere\.$/, (_, n) => `Showing the first ${n} results from Patentstyret. The register has more.`],
  [/^Ikke alle sider fra Patentstyret kunne hentes \((.*)\)\. Treff kan mangle\.$/s, (_, e) => `Not all pages from Patentstyret could be fetched (${e}). Results may be missing.`],
  [/^Registeret begrenser antall oppslag \(rate limit\)\. Prøv igjen om litt\.$/, "The registry limits the number of lookups (rate limit). Try again shortly."],
  [/^RDAP svarte (\S+)$/, (_, c) => `RDAP responded ${c}`],
  [/^Kunne ikke avgjøre: toppdomenet har ikke RDAP, og DNS er ikke tilgjengelig fra serveren\.$/, "Could not determine: the top-level domain has no RDAP, and DNS is not available from the server."],
  [/^Ingen DNS-oppføring\. Trolig ledig, men bekreft hos en registrar\.$/, "No DNS record. Probably available, but confirm with a registrar."],
  [/^DNS-oppslag feilet \((.*)\)$/, (_, c) => `DNS lookup failed (${c === "ukjent feil" ? "unknown error" : c})`],
  // Feil fra kildene
  [/^Ingen gyldige \.no-domenenavn$/, "No valid .no domain names"],
  [/^Ugyldig domenenavn$/, "Invalid domain name"],
  [/^Enhetsregisteret svarte (\d+)$/, (_, c) => `Enhetsregisteret responded ${c}`],
  [/^PATENTSTYRET_API_KEY er ikke satt\..*$/s, "The Patentstyret API key is not set on the server."],
];

export function ruleText(text: string, lang: Lang = "nb"): string {
  if (lang !== "en") return text;
  // ««variant»: merknad» fra variantsøk: oversett merknaden og behold søket.
  const prefixed = /^(«[^»]*»: )(.*)$/s.exec(text);
  if (prefixed) return prefixed[1]!.replace("«", "\u201c").replace("»", "\u201d") + ruleText(prefixed[2]!, lang);
  for (const [re, out] of RULE_TEXTS_EN) {
    const m = re.exec(text);
    if (m) return typeof out === "string" ? out : out(...m);
  }
  return text;
}

/* ---------- Språksjekken: uheldige betydninger på andre språk ---------- */

/** Språkene navnet sjekkes på, som ISO 639-1-koder. Samme liste i hvert søk. */
export const MEANING_LANGS = ["no", "sv", "da", "fi", "en", "de", "fr", "es", "it", "pt", "nl", "pl", "ar", "zh", "ja"] as const;
export type MeaningLang = (typeof MEANING_LANGS)[number];
export type MeaningCategory = "vulgar" | "offensive" | "slang" | "negative" | "unlucky";
export type MeaningLevel = "high" | "medium" | "low";

const MEANING_LANG_NAME: Record<Lang, Record<MeaningLang, string>> = {
  nb: {
    no: "norsk", sv: "svensk", da: "dansk", fi: "finsk", en: "engelsk", de: "tysk", fr: "fransk", es: "spansk",
    it: "italiensk", pt: "portugisisk", nl: "nederlandsk", pl: "polsk", ar: "arabisk", zh: "kinesisk", ja: "japansk",
  },
  en: {
    no: "Norwegian", sv: "Swedish", da: "Danish", fi: "Finnish", en: "English", de: "German", fr: "French", es: "Spanish",
    it: "Italian", pt: "Portuguese", nl: "Dutch", pl: "Polish", ar: "Arabic", zh: "Chinese", ja: "Japanese",
  },
};

const MEANING_TEXT = {
  nb: {
    category: {
      vulgar: "Vulgært",
      offensive: "Støtende",
      slang: "Slang eller uttrykk",
      negative: "Negativ assosiasjon",
      unlucky: "Uheldig eller tabu",
    } as Record<MeaningCategory, string>,
    risk: { high: "Høy risiko", medium: "Middels risiko", low: "Lav risiko", none: "Ingen funn" } as Record<MeaningLevel | "none", string>,
    confidence: { high: "sikkert", medium: "trolig", low: "usikkert" } as Record<MeaningLevel, string>,
  },
  en: {
    category: {
      vulgar: "Vulgar",
      offensive: "Offensive",
      slang: "Slang or idiom",
      negative: "Negative association",
      unlucky: "Unlucky or taboo",
    } as Record<MeaningCategory, string>,
    risk: { high: "High risk", medium: "Medium risk", low: "Low risk", none: "Nothing found" } as Record<MeaningLevel | "none", string>,
    confidence: { high: "certain", medium: "likely", low: "uncertain" } as Record<MeaningLevel, string>,
  },
};

/** Navnet på et språk i språksjekken, med stor forbokstav når det står først. */
export function meaningLangName(code: MeaningLang, lang: Lang = "nb", capital = false): string {
  const name = MEANING_LANG_NAME[lang][code] ?? code;
  return capital ? name[0]!.toUpperCase() + name.slice(1) : name;
}

/** Etikettene i språksjekken: kategori, samlet risiko og sikkerhet. */
export function meaningLabels(lang: Lang = "nb") {
  return MEANING_TEXT[lang];
}

/** Alle språkene som en lesbar liste, til teksten om hva som er sjekket. */
export function meaningLangList(lang: Lang = "nb"): string {
  const names = MEANING_LANGS.map((c) => meaningLangName(c, lang));
  return `${names.slice(0, -1).join(", ")} ${lang === "en" ? "and" : "og"} ${names.at(-1)}`;
}
