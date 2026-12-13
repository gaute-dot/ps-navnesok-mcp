import { niceClass, normalize, stripLegalForm } from "@navnesok/core";
import { searchTerms, wordsMatch } from "./nice";

/**
 * Absolutte registreringshindre, regelbasert: kan navnet i seg selv
 * registreres som varemerke for de valgte varene og tjenestene?
 * Et merke må ha særpreg. Ord som bare beskriver varen eller en egenskap ved
 * den (art, kvalitet, mengde, formål, geografisk opprinnelse), rene
 * lovord og generiske ord gir ikke særpreg alene.
 *
 * Regelmotoren fanger de åpenbare tilfellene; AI-en gjør den egentlige vurderingen.
 */
export type DistinctivenessIssue = "descriptive" | "laudatory" | "generic" | "geographic" | "too_short";

export interface DistinctivenessFinding {
  word: string;
  issue: DistinctivenessIssue;
  explanation: string;
}

export interface AbsoluteAssessment {
  risk: "high" | "medium" | "low";
  summary: string;
  findings: DistinctivenessFinding[];
  /** Klassene vurderingen gjelder. Tom: ingen klasser valgt, beskrivende ord er da ikke sjekket. */
  classes: number[];
}

const LAUDATORY = new Set(
  (
    "best beste bedre super ekstra premium prima kvalitet kvalitets top topp eksklusiv exclusive luxury luksus deluxe " +
    "ekte original originale perfekt perfect gold gull ideal ideell optimal ultra mega smart pro professional proff " +
    "fresh fersk ferske ny nye new eco øko økologisk organic bio grønn green natur natural naturlig sunn healthy " +
    "billig cheap rask fast quick easy enkel lett trygg safe sikker"
  ).split(" "),
);

const GENERIC = new Set(
  (
    "as asa ans da enk sa group gruppen gruppe holding invest consulting konsult service services tjenester shop butikk " +
    "store online net nett web digital solutions løsninger company kompaniet firma partner partners norge norway " +
    "international nordic nordisk skandinavia scandinavia center senter senteret huset hus studio co compagniet"
  ).split(" "),
);

const GEOGRAPHIC = new Set(
  (
    "norge norway norsk norske norwegian nordic nordisk nordiske skandinavisk scandinavian oslo bergen trondheim " +
    "stavanger tromsø kristiansand drammen fredrikstad bodø ålesund lillehammer hamar tønsberg sandnes arendal " +
    "lofoten vestland viken nordland finnmark troms rogaland agder innlandet trøndelag møre romsdal telemark " +
    "vestfold østfold hardanger sogn europa europe"
  ).split(" "),
);

/** Ordene i navnet, uten selskapsform. Sammensatte navn som «FerskBakst» deles på stor bokstav. */
function nameWords(name: string): string[] {
  return stripLegalForm(name)
    .replace(/([a-zæøå])([A-ZÆØÅ])/g, "$1 $2")
    .split(/[^A-Za-z0-9ÆØÅæøåÄÖÜäöüÉé]+/)
    .map((w) => normalize(w))
    .filter(Boolean);
}

/** Stammen av et norsk ord: fjerner vanlige bøyningsendelser (bil-en, bar-er, kaffe-n). */
function stem(w: string): string {
  const m = /^(.{3,}?)(ene|ane|en|er|et|ar|e|n|s)$/.exec(w);
  return m ? m[1]! : w;
}

/** Samme ord, også i bøyd form. */
function sameWord(a: string, b: string): boolean {
  return a === b || stem(a) === stem(b);
}

function inSet(set: Set<string>, w: string): boolean {
  return set.has(w) || set.has(stem(w)) || [...set].some((x) => x.length >= 4 && sameWord(x, w));
}

/**
 * Om ordet beskriver varene eller tjenestene: det finnes i den offisielle listen for klassene.
 * `strict` (for deler av sammensatte ord): bare samme ord i bøyd form, ikke forledd/etterledd.
 */
function describesGoods(word: string, classes: number[], strict = false): string | undefined {
  if (word.length < 3) return undefined;
  const hit = searchTerms(word, { classes, limit: 10 }).find((t) =>
    t.term
      .toLowerCase()
      .split(/[^a-zæøåäöüé0-9]+/)
      .some((w) => (strict ? sameWord(word, w) : wordsMatch(word, w))),
  );
  return hit ? `${hit.term} (klasse ${hit.class})` : undefined;
}

/** Om ordet mangler særpreg for klassene, og i så fall hvorfor. */
function weakWord(w: string, classes: number[], strict = false): { issue: DistinctivenessIssue; term?: string } | undefined {
  if (inSet(LAUDATORY, w)) return { issue: "laudatory" };
  if (inSet(GENERIC, w)) return { issue: "generic" };
  if (inSet(GEOGRAPHIC, w)) return { issue: "geographic" };
  const term = classes.length ? describesGoods(w, classes, strict) : undefined;
  return term ? { issue: "descriptive", term } : undefined;
}

type Part = { word: string; issue: DistinctivenessIssue; term?: string };

/**
 * Deler av et sammensatt ord («kaffebaren» → «kaffe» + «baren») som mangler særpreg.
 * Prøver hvert delepunkt og velger det der flest bokstaver dekkes av svake deler.
 * `whole` er sant når hele ordet består av svake deler (bindebokstav s/e tåles).
 */
function weakCompoundParts(w: string, classes: number[]): { parts: Part[]; whole: boolean } {
  if (w.length < 6) return { parts: [], whole: false };
  let best: { parts: Part[]; covered: number; whole: boolean } = { parts: [], covered: 0, whole: false };
  for (let i = 3; i <= w.length - 3; i++) {
    const left = w.slice(0, i);
    const leftWeak = weakWord(left, classes, true);
    for (const link of ["", "s", "e"]) {
      if (link && !w.slice(i).startsWith(link)) continue;
      const right = w.slice(i + link.length);
      if (right.length < 3) continue;
      const rightWeak = weakWord(right, classes, true);
      const both = Boolean(leftWeak && rightWeak);
      const parts: Part[] = [];
      // Korte deler (3 bokstaver, «sko») teller bare når hele ordet er svakt; ellers gir de tilfeldige treff («ris» i «fjellbris»).
      if (leftWeak && (both || left.length >= 4)) parts.push({ word: left, ...leftWeak });
      if (rightWeak && (both || right.length >= 4)) parts.push({ word: right, ...rightWeak });
      const covered = parts.reduce((n, p) => n + p.word.length, 0);
      if (covered > best.covered) best = { parts, covered, whole: both };
    }
  }
  return { parts: best.parts, whole: best.whole };
}

/** Tekstene i sjekken på norsk og engelsk. Ordlistene er norske; språket gjelder bare forklaringene. */
const TEXT = {
  nb: {
    letters: "Én eller to bokstaver har normalt for lite særpreg alene.",
    digits: "Bare tall har normalt for lite særpreg alene.",
    laudatory: "Rosende ord som andre også må kunne bruke om sine varer.",
    geographic: "Kan oppfattes som angivelse av geografisk opprinnelse.",
    generic: "Generelt ord for virksomhet eller selskap, uten særpreg.",
    descriptive: (term: string) => `Beskriver varene eller tjenestene, jf. «${term}».`,
    partDescriptive: (w: string, term: string) => `Del av «${w}» som beskriver varene eller tjenestene, jf. «${term}».`,
    partWeak: (w: string, issue: DistinctivenessIssue) =>
      `Del av «${w}» uten særpreg (${issue === "laudatory" ? "rosende" : issue === "geographic" ? "geografisk" : "generelt"} ord).`,
    forClasses: (c: number[]) => `for klasse ${c.join(", ")}`,
    noClasses: "uten valgte klasser",
    high: (ct: string) =>
      `Navnet ser ut til å mangle særpreg ${ct}: det består bare av ord som beskriver, roser eller er generelle. Slike navn blir normalt nektet registrert.`,
    medium: (words: string) =>
      `Deler av navnet har svakt særpreg (${words}). Andre kan fortsatt bruke disse ordene; vernet vil i praksis ligge i de andre delene av navnet og i helheten.`,
    lowClasses: (ct: string) => `Fant ingen ord i navnet som beskriver varene eller tjenestene ${ct}, eller som er rosende eller generelle.`,
    lowNoClasses: "Fant ingen rosende eller generelle ord. Velg klasser for å sjekke om navnet beskriver varene eller tjenestene.",
  },
  en: {
    letters: "One or two letters are normally not distinctive enough on their own.",
    digits: "Numbers alone are normally not distinctive enough.",
    laudatory: "A laudatory word that others must also be free to use about their goods.",
    geographic: "May be seen as an indication of geographical origin.",
    generic: "A generic word for a business or company, not distinctive.",
    descriptive: (term: string) => `Describes the goods or services, cf. \u201c${term}\u201d.`,
    partDescriptive: (w: string, term: string) => `Part of \u201c${w}\u201d that describes the goods or services, cf. \u201c${term}\u201d.`,
    partWeak: (w: string, issue: DistinctivenessIssue) =>
      `Part of \u201c${w}\u201d that is not distinctive (a ${issue === "laudatory" ? "laudatory" : issue === "geographic" ? "geographical" : "generic"} word).`,
    forClasses: (c: number[]) => `for ${c.length === 1 ? "class" : "classes"} ${c.join(", ")}`,
    noClasses: "without chosen classes",
    high: (ct: string) =>
      `The name appears to lack distinctiveness ${ct}: it consists only of words that describe, praise or are generic. Such names are normally refused registration.`,
    medium: (words: string) =>
      `Parts of the name have weak distinctiveness (${words}). Others remain free to use these words; in practice, protection will lie in the other parts of the name and in the name as a whole.`,
    lowClasses: (ct: string) => `Found no words in the name that describe the goods or services ${ct.replace(/^for /, "in ")}, or that are laudatory or generic.`,
    lowNoClasses: "Found no laudatory or generic words. Choose classes to check whether the name describes the goods or services.",
  },
} as const;

export function checkDistinctiveness(name: string, classes: number[] = [], lang: "nb" | "en" = "nb"): AbsoluteAssessment {
  const T = TEXT[lang];
  const words = nameWords(name);
  const findings: DistinctivenessFinding[] = [];
  const weak = new Set<string>();

  const letters = normalize(stripLegalForm(name));
  if (letters.length > 0 && letters.length <= 2) {
    findings.push({ word: letters, issue: "too_short", explanation: T.letters });
  } else if (/^\d+$/.test(letters)) {
    findings.push({ word: letters, issue: "too_short", explanation: T.digits });
  }

  for (const w of words) {
    if (inSet(LAUDATORY, w)) {
      findings.push({ word: w, issue: "laudatory", explanation: T.laudatory });
      weak.add(w);
    } else if (inSet(GEOGRAPHIC, w)) {
      findings.push({ word: w, issue: "geographic", explanation: T.geographic });
      weak.add(w);
    } else if (inSet(GENERIC, w)) {
      findings.push({ word: w, issue: "generic", explanation: T.generic });
      weak.add(w);
    } else if (classes.length) {
      const term = describesGoods(w, classes);
      if (term) {
        findings.push({ word: w, issue: "descriptive", explanation: T.descriptive(term) });
        weak.add(w);
        continue;
      }
      // Sammensatte ord («kaffebaren»): sjekk om delene mangler særpreg.
      const { parts, whole } = weakCompoundParts(w, classes);
      for (const p of parts) {
        findings.push({
          word: p.word,
          issue: p.issue,
          explanation: p.term ? T.partDescriptive(w, p.term) : T.partWeak(w, p.issue),
        });
      }
      if (whole) weak.add(w);
    }
  }

  const strongWords = words.filter((w) => !weak.has(w));
  const tooShort = findings.some((f) => f.issue === "too_short");
  const risk: AbsoluteAssessment["risk"] =
    tooShort || (words.length > 0 && strongWords.length === 0) ? "high" : findings.length ? "medium" : "low";

  const classText = classes.length ? T.forClasses(classes) : T.noClasses;
  const summary =
    risk === "high"
      ? T.high(classText)
      : risk === "medium"
        ? T.medium([...new Set(findings.map((f) => f.word))].join(", "))
        : classes.length
          ? T.lowClasses(classText)
          : T.lowNoClasses;

  return { risk, summary, findings, classes: [...classes].sort((a, b) => a - b).filter((c) => niceClass(c)) };
}
