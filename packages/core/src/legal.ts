/**
 * Den regelbaserte juridiske modellen.
 *
 * Forvekslingsvurderingen følger strukturen i varemerkeretten (relative
 * registreringshindre): likhet mellom kjennetegnene (skrift, lyd, betydning)
 * og likhet mellom varene og tjenestene vurderes hver for seg og veies så
 * samlet mot hverandre. Stor likhet på det ene kan oppveie mindre likhet på
 * det andre. Betydningslikhet og merkets særpreg krever skjønn og vurderes av AI-en.
 *
 * Alt her er veiledende og forenklet. Det erstatter ikke en juridisk vurdering.
 */
import type { Lang } from "./i18n";
import { classRelation, type ClassRelation } from "./nice";
import { editDistance, normalize, phoneticKey, stripLegalForm } from "./similarity";
import type { CompanyHit, Hit, RiskLevel, Similarity, TrademarkHit } from "./types";

/** Grad av likhet for én faktor. */
export type FactorLevel = "identical" | "high" | "medium" | "low" | "none";

export interface ConfusionFactors {
  /** Likhet i skrift (bokstavene). */
  visual: FactorLevel;
  /** Likhet i lyd (uttale). */
  aural: FactorLevel;
  /** Likhet i betydning. Vurderes bare av AI-en; «unknown» i regelmotoren. */
  conceptual: FactorLevel | "unknown";
  /** Samlet kjennetegnslikhet (det sterkeste av skrift og lyd). */
  sign: FactorLevel;
  /** Likhet mellom varene og tjenestene, ut fra klassene. */
  goods: ClassRelation;
}

const LEVEL_SCORE: Record<FactorLevel, number> = { identical: 4, high: 3, medium: 2, low: 1, none: 0 };

function levelFromRatio(ratio: number, exact: boolean): FactorLevel {
  if (exact) return "identical";
  if (ratio >= 0.85) return "high";
  if (ratio >= 0.65) return "medium";
  if (ratio >= 0.4) return "low";
  return "none";
}

/**
 * Samlet kjennetegnslikhet ut fra navnesammenligningen. Likt i uttale veier like
 * tungt som likt i skrift. Et navn som inngår som eget ord i et lengre navn
 * («Fjellbris Energi»), har middels likhet.
 */
export function signLevel(sim: Similarity): FactorLevel {
  switch (sim.kind) {
    case "identical":
    case "phonetic":
      return "identical";
    case "similar":
      return sim.score >= 0.75 ? "high" : "medium";
    case "contains":
      return sim.score >= 0.5 ? "medium" : "low";
    default:
      return "none";
  }
}

/** Skrift- og lydlikhet mellom to navn hver for seg (til visning), og samlet kjennetegnslikhet. */
export function signFactors(query: string, candidate: string, sim: Similarity): Pick<ConfusionFactors, "visual" | "aural" | "sign"> {
  const a = normalize(stripLegalForm(query));
  const b = normalize(stripLegalForm(candidate));
  const visual = levelFromRatio(1 - editDistance(a, b) / Math.max(a.length, b.length, 1), a === b);
  const pa = phoneticKey(a);
  const pb = phoneticKey(b);
  const aural = levelFromRatio(1 - editDistance(pa, pb) / Math.max(pa.length, pb.length, 1), pa === pb && pa.length > 0);
  return { visual, aural, sign: signLevel(sim) };
}

/** Hvor mye likheten mellom varene og tjenestene trekker ned. */
const GOODS_ADJUSTMENT: Record<ClassRelation, number> = { same: 0, unknown: 0, related: -1, weak: -2, unrelated: -3 };

/**
 * Samlet vurdering av forvekslingsfare: kjennetegnslikhet veid mot vare- og tjenestelikhet.
 *
 * | kjennetegn \ varer | samme | beslektet | svak | ulik |
 * |---|---|---|---|---|
 * | identisk / likt i lyd | høy | høy | middels | lav |
 * | høy likhet | høy | middels | lav | ingen |
 * | middels | middels | lav | ingen | ingen |
 * | lav | lav | ingen | ingen | ingen |
 */
export function combineFactors(sign: FactorLevel, goods: ClassRelation): RiskLevel {
  const score = LEVEL_SCORE[sign] + GOODS_ADJUSTMENT[goods];
  if (score >= 3) return "high";
  if (score === 2) return "medium";
  if (score === 1) return "low";
  return "none";
}

export function trademarkFactors(query: string, hit: TrademarkHit, sim: Similarity, userClasses?: number[]): ConfusionFactors {
  return { ...signFactors(query, hit.name, sim), conceptual: "unknown", goods: classRelation(userClasses, hit.classes) };
}

/**
 * Risiko for ett treff. AI-motoren kan overstyre denne, men den gir et
 * forutsigbart utgangspunkt også når AI ikke er tilgjengelig.
 * `relation` er forholdet mellom treffets klasser (eller bransje) og brukerens klasser.
 */
export function assessRisk(hit: Hit, sim: Similarity, relation: ClassRelation = "unknown"): RiskLevel {
  if ("domain" in hit) {
    // For domener er spørsmålet om navnet er ledig, ikke om det ligner.
    if (hit.status === "taken") return hit.source === "norid" ? "medium" : "low";
    return "none";
  }
  if (!hit.active) return sim.kind === "identical" ? "low" : "none";
  if (hit.source === "brreg") return companyRisk(sim, relation);
  return combineFactors(signLevel(sim), relation);
}

// ---- Foretak: næringskode (NACE) → Nice-klasser ------------------------------

/**
 * Grov kobling fra næringshovedgruppe (de to første sifrene i NACE-koden) til
 * Nice-klasser, slik at et foretaks bransje kan sammenlignes med klassene
 * brukeren har valgt. Grov: en næringskode sier hva foretaket hovedsakelig driver med.
 */
const NACE_TO_NICE: Record<string, number[]> = {
  "01": [31, 29], "02": [31, 19], "03": [29, 31],
  "10": [29, 30, 31], "11": [32, 33], "12": [34], "13": [23, 24], "14": [25], "15": [18, 25],
  "16": [19, 20], "17": [16], "18": [16, 40], "19": [4], "20": [1, 2, 3, 4, 5], "21": [5], "22": [17],
  "23": [19, 21], "24": [6], "25": [6, 8], "26": [9], "27": [9, 11], "28": [7], "29": [12], "30": [12],
  "31": [20], "32": [14, 15, 28, 10], "33": [37],
  "35": [4, 40], "36": [40], "37": [40], "38": [40], "39": [40],
  "41": [37], "42": [37], "43": [37],
  "45": [35, 37, 12], "46": [35], "47": [35],
  "49": [39], "50": [39], "51": [39], "52": [39], "53": [39],
  "55": [43], "56": [43],
  "58": [16, 9, 41], "59": [41, 9], "60": [38, 41], "61": [38], "62": [42, 9], "63": [42, 38],
  "64": [36], "65": [36], "66": [36], "68": [36],
  "69": [45, 35], "70": [35], "71": [42], "72": [42], "73": [35], "74": [42, 40, 41], "75": [44],
  "77": [39, 37], "78": [35], "79": [39, 43], "80": [45], "81": [37, 44], "82": [35],
  "85": [41], "86": [44], "87": [44], "88": [45],
  "90": [41], "91": [41], "92": [41], "93": [41], "95": [37], "96": [44, 45],
};

export function naceToNiceClasses(industryCode: string | undefined): number[] {
  const division = industryCode?.replace(/\D/g, "").slice(0, 2);
  return (division && NACE_TO_NICE[division]) || [];
}

/** Hvordan et foretaks bransje forholder seg til brukerens klasser. */
export function companyRelation(hit: CompanyHit, userClasses?: number[]): ClassRelation {
  return classRelation(userClasses, naceToNiceClasses(hit.industryCode));
}

/**
 * Risiko for et foretaksnavn. Et identisk navn er alltid høy risiko: et nytt
 * aksjeselskap må ha et navn som tydelig skiller seg fra registrerte navn,
 * uansett bransje. For lignende navn teller bransjen.
 */
export function companyRisk(sim: Similarity, relation: ClassRelation): RiskLevel {
  switch (sim.kind) {
    case "identical":
      return "high";
    case "phonetic":
      return relation === "weak" || relation === "unrelated" ? "medium" : "high";
    case "similar":
      return relation === "weak" || relation === "unrelated" ? "low" : "medium";
    case "contains":
      return relation === "same" || relation === "related" ? "low" : relation === "unknown" ? "low" : "none";
    default:
      return "none";
  }
}

// ---- Varemerkets tidslinje og forbehold -------------------------------------

export type TrademarkNoteKind =
  | "pending"
  | "opposition_period"
  | "non_use"
  | "expires_soon"
  | "expired"
  | "international"
  | "disclaimer"
  | "acquired"
  | "sound_mark";

export interface TrademarkNote {
  kind: TrademarkNoteKind;
  text: string;
}

const MONTH = 30.44 * 24 * 3600 * 1000;
const YEAR = 365.25 * 24 * 3600 * 1000;

/**
 * Forhold ved et varemerke som påvirker hvor sterk rettigheten er i praksis.
 * Fristene er forenklet: innsigelsesfristen regnes fra kunngjøring av registreringen,
 * og bruksplikten gjelder fem år etter registrering.
 */
export function trademarkNotes(hit: TrademarkHit, now = new Date(), lang: Lang = "nb"): TrademarkNote[] {
  const notes: TrademarkNote[] = [];
  const en = lang === "en";
  const t = now.getTime();
  const reg = hit.registrationDate ? Date.parse(hit.registrationDate) : NaN;
  const exp = hit.expiryDate ? Date.parse(hit.expiryDate) : NaN;
  const registered = /^(registered|registrert)$/i.test((hit.status ?? "").trim());
  const pending =
    !registered && (/pending|under behandling|søkt|filed|application/i.test(hit.status ?? "") || (!hit.registrationNumber && hit.active));

  if (hit.active && pending) {
    notes.push({
      kind: "pending",
      text: en
        ? "Application pending. If registered, it gives an earlier right from the filing date."
        : "Søknad under behandling. Den gir en eldre rett fra søknadsdatoen hvis den blir registrert.",
    });
  }
  if (hit.active && Number.isFinite(reg) && t - reg >= 0 && t - reg < 3 * MONTH) {
    notes.push({
      kind: "opposition_period",
      text: en ? "Recently registered: the opposition period (3 months) may still be running." : "Nylig registrert: innsigelsesfristen (3 måneder) kan fortsatt løpe.",
    });
  }
  if (hit.active && Number.isFinite(reg) && t - reg > 5 * YEAR) {
    notes.push({
      kind: "non_use",
      text: en
        ? "Registered more than five years ago. If the mark has not been used for these goods, its cancellation can be requested for non-use."
        : "Registrert for over fem år siden. Er merket ikke brukt for disse varene, kan det kreves slettet for manglende bruk.",
    });
  }
  if (Number.isFinite(exp)) {
    if (exp < t) {
      notes.push({
        kind: "expired",
        text: en
          ? `The registration expired on ${hit.expiryDate}. It can be renewed for a short period after expiry.`
          : `Registreringen utløp ${hit.expiryDate}. Den kan fornyes i en kort periode etter utløp.`,
      });
    } else if (exp - t < 6 * MONTH) {
      notes.push({ kind: "expires_soon", text: en ? `Expires on ${hit.expiryDate} unless renewed.` : `Utløper ${hit.expiryDate} hvis den ikke fornyes.` });
    }
  }
  if (hit.international) {
    notes.push({ kind: "international", text: en ? "International registration with effect in Norway." : "Internasjonal registrering med virkning i Norge." });
  }
  if (hit.markType === "lyd") {
    notes.push({
      kind: "sound_mark",
      text: en
        ? "Sound mark: protection covers the sound. It can clash with the name if the sound contains the name, spoken or sung. Listen to the mark at Patentstyret."
        : "Lydmerke: vernet gjelder lyden. Det kan kollidere med navnet hvis lyden inneholder navnet, sagt eller sunget. Lytt til merket hos Patentstyret.",
    });
  }
  if (hit.disclaimer) notes.push({ kind: "disclaimer", text: hit.disclaimer });
  if (hit.acquiredDistinctiveness) {
    notes.push({
      kind: "acquired",
      text: en
        ? "Registered on the basis of acquired distinctiveness: the mark was originally descriptive."
        : "Registrert på grunnlag av innarbeidelse: merket var i utgangspunktet beskrivende.",
    });
  }
  return notes;
}
