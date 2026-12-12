import type { ClassRelation } from "./nice";
import type { Hit, RiskLevel, Similarity } from "./types";

/** Fjerner alt unntatt bokstaver/tall og gjør om til små bokstaver. Beholder æøå. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^a-z0-9æøåäöüéèáàóòúùñç]/g, "");
}

/** Vanlige selskapsformer som ikke skal telle med når navn sammenlignes. */
const LEGAL_SUFFIXES = [
  "as", "asa", "ans", "da", "enk", "nuf", "sa", "ba", "ks", "stiftelse", "forening",
  "ab", "ltd", "limited", "inc", "gmbh", "llc", "plc", "oy",
];

export function stripLegalForm(name: string): string {
  const words = name.trim().split(/\s+/);
  while (words.length > 1 && LEGAL_SUFFIXES.includes(words[words.length - 1]!.toLowerCase().replace(/\./g, ""))) {
    words.pop();
  }
  return words.join(" ");
}

/**
 * Grov lydnøkkel for norsk og engelsk skrivemåte, slik at for eksempel
 * «Fjelbriz» ≈ «Fjellbris», «Kafé» ≈ «Cafe» og «Nordisk» ≈ «Nordiq».
 */
export function phoneticKey(s: string): string {
  let k = normalize(
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC"),
  );
  k = k
    .replace(/æ|ä/g, "e")
    .replace(/ø|ö/g, "o")
    .replace(/å|aa/g, "o")
    .replace(/ü/g, "y")
    .replace(/sch|skj|sj|sh/g, "s")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/qu/g, "kv")
    .replace(/q/g, "k")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/x/g, "ks")
    .replace(/z/g, "s")
    .replace(/w/g, "v")
    .replace(/th/g, "t")
    .replace(/hj|gj/g, "j")
    .replace(/y/g, "i")
    .replace(/(.)\1+/g, "$1");
  // Stum «e» på slutten (Nordike ≈ Nordik) og «h» etter konsonant.
  k = k.replace(/([bcdfgjklmnpqrstvwxz])h/g, "$1");
  if (k.length > 4) k = k.replace(/e$/, "");
  return k;
}

/** Damerau–Levenshtein-avstand (ombytte av to naboer teller som én endring). */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i]![0] = i;
  for (let j = 0; j <= n; j++) d[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = v;
    }
  }
  return d[m]![n]!;
}

/** Hvor mange endringer et navn tåler før det ikke lenger regnes som «nesten likt». */
function tolerance(len: number): number {
  if (len <= 3) return 0;
  if (len <= 6) return 1;
  if (len <= 10) return 2;
  return 3;
}

function words(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9æøåäöü]+/).filter((w) => w.length > 1);
}

/** Sammenligner et søkt navn med et registrert navn. */
export function compareNames(query: string, candidate: string): Similarity {
  const qBase = stripLegalForm(query);
  const cBase = stripLegalForm(candidate);
  const a = normalize(qBase);
  const b = normalize(cBase);
  if (!a || !b) return { kind: "different", score: 0, reason: "Ingen sammenlignbar tekst" };
  if (a === b) return { kind: "identical", score: 1, reason: "Identisk navn" };

  const pa = phoneticKey(qBase);
  const pb = phoneticKey(cBase);
  if (pa && pa === pb) return { kind: "phonetic", score: 0.92, reason: "Uttales likt" };

  const textDist = editDistance(a, b);
  const soundDist = editDistance(pa, pb);
  const dist = Math.min(textDist, soundDist);
  const tol = tolerance(Math.min(a.length, b.length));
  if (dist <= tol && Math.abs(a.length - b.length) <= Math.max(tol, 1)) {
    const reason =
      textDist <= tol
        ? textDist === 1
          ? "1 bokstav forskjell"
          : `${textDist} bokstaver forskjell`
        : "Ligner i lyd";
    const score = Math.max(0.6, 0.9 - dist * 0.08);
    return { kind: "similar", score, reason };
  }

  // Det søkte navnet finnes som eget ord i kandidaten (eller omvendt), f.eks. «Fjellbris Energi».
  const qw = words(qBase);
  const cw = words(cBase);
  const qKeys = new Set(qw.map(phoneticKey));
  const cKeys = new Set(cw.map(phoneticKey));
  const qInC = qw.length > 0 && qw.every((w) => cKeys.has(phoneticKey(w)));
  const cInQ = cw.length > 0 && cw.every((w) => qKeys.has(phoneticKey(w)));
  if (qInC || cInQ) {
    return { kind: "contains", score: 0.55, reason: qInC ? "Inneholder det søkte navnet" : "Er en del av det søkte navnet" };
  }
  if (a.length >= 4 && (b.includes(a) || a.includes(b))) {
    return { kind: "contains", score: 0.45, reason: "Inneholder samme bokstavrekke" };
  }

  const maxLen = Math.max(a.length, b.length);
  const score = Math.max(0, 1 - dist / maxLen) * 0.5;
  return { kind: "different", score, reason: "Ulikt navn" };
}

/**
 * Grov risikovurdering for ett treff. AI-motoren kan overstyre denne, men den
 * gir et forutsigbart utgangspunkt også når AI ikke er tilgjengelig.
 *
 * For varemerker teller også klassene: et likt merke for helt andre varer og
 * tjenester gir normalt ikke forvekslingsfare (unntatt for velkjente merker).
 */
export function assessRisk(hit: Hit, sim: Similarity, relation: ClassRelation = "unknown"): RiskLevel {
  if ("domain" in hit) {
    // For domener er spørsmålet om navnet er ledig, ikke om det ligner.
    if (hit.status === "taken") return hit.source === "norid" ? "medium" : "low";
    return "none";
  }
  if (!hit.active) return sim.kind === "identical" ? "low" : "none";
  const strong = sim.kind === "identical" || sim.kind === "phonetic";
  if (hit.source === "patentstyret") {
    switch (relation) {
      case "related":
        return strong ? "high" : sim.kind === "similar" ? "medium" : sim.kind === "contains" ? "low" : "none";
      case "weak":
        return strong ? "medium" : sim.kind === "similar" ? "low" : "none";
      case "unrelated":
        return strong ? "low" : "none";
    }
  }
  switch (sim.kind) {
    case "identical":
    case "phonetic":
      return "high";
    case "similar":
      return hit.source === "patentstyret" ? "high" : "medium";
    case "contains":
      return hit.source === "patentstyret" ? "medium" : "low";
    default:
      return "none";
  }
}

export const RISK_ORDER: Record<RiskLevel, number> = { high: 3, medium: 2, low: 1, none: 0 };
