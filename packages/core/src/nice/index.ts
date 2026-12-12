import data from "./classes.json";

/**
 * Nice-klassifikasjonen (varer og tjenester ved registrering av varemerker).
 * Klasseoverskriftene kommer fra Patentstyrets norske utgave, se scripts/build-nice-data.ts.
 * Denne modulen er liten nok til å brukes i nettleseren; alle ~10 000 varer og
 * tjenester ligger i @navnesok/mcp-servers.
 */
export interface NiceClass {
  class: number;
  kind: "goods" | "services";
  /** Offisiell klasseoverskrift. */
  heading: string;
  /** Kort, uoffisiell etikett til visning. */
  label: string;
}

export const NICE_SOURCE: { name: string; publisher: string; url: string } = data.source;

/** Korte etiketter til visning. Den offisielle overskriften er `heading`. */
const LABELS: Record<number, string> = {
  1: "Kjemikalier",
  2: "Maling og fargestoffer",
  3: "Kosmetikk og rengjøringsmidler",
  4: "Oljer, smøremidler og brensel",
  5: "Legemidler og kosttilskudd",
  6: "Metaller og metallvarer",
  7: "Maskiner og motorer",
  8: "Håndverktøy og bestikk",
  9: "Elektronikk og programvare",
  10: "Medisinsk utstyr",
  11: "Belysning, oppvarming og ventilasjon",
  12: "Kjøretøyer",
  13: "Skytevåpen og fyrverkeri",
  14: "Smykker og ur",
  15: "Musikkinstrumenter",
  16: "Papir og trykksaker",
  17: "Gummi, plast og isolasjon",
  18: "Lær, vesker og bagasje",
  19: "Byggematerialer, ikke av metall",
  20: "Møbler og interiør",
  21: "Kjøkken- og husholdningsartikler",
  22: "Tau, telt og seil",
  23: "Garn og tråd",
  24: "Tekstiler og lintøy",
  25: "Klær og fottøy",
  26: "Sytilbehør og pynt",
  27: "Gulvbelegg og tapet",
  28: "Leker, spill og sportsutstyr",
  29: "Kjøtt, fisk, meieri og ferdigmat",
  30: "Kaffe, bakevarer og søtsaker",
  31: "Landbruksprodukter, planter og dyrefôr",
  32: "Øl og alkoholfrie drikker",
  33: "Alkoholholdige drikker",
  34: "Tobakk og e-sigaretter",
  35: "Reklame, forretningstjenester og handel",
  36: "Finans, forsikring og eiendom",
  37: "Bygg, reparasjon og installasjon",
  38: "Telekommunikasjon",
  39: "Transport, lagring og reiser",
  40: "Bearbeiding av materialer og trykk",
  41: "Utdanning, underholdning og sport",
  42: "IT, programvare og forskning",
  43: "Servering og overnatting",
  44: "Helse, skjønnhetspleie og landbrukstjenester",
  45: "Juridiske, sikkerhets- og personlige tjenester",
};

export const NICE_CLASSES: NiceClass[] = data.classes.map((c) => ({
  class: c.class,
  kind: c.kind === "services" ? "services" : "goods",
  heading: c.heading,
  label: LABELS[c.class] ?? `Klasse ${c.class}`,
}));

export function niceClass(n: number): NiceClass | undefined {
  return NICE_CLASSES[n - 1];
}

export function isNiceClass(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 45;
}

/**
 * Klasser der varene og tjenestene ofte regnes som likeartede eller nært beslektede,
 * fordi de er komplementære, selges i samme kanaler eller til de samme kundene.
 * Forenklet: om to konkrete varer faktisk er likeartede, avhenger av varene, ikke bare klassen.
 */
const RELATED_PAIRS: [number, number, string][] = [
  [3, 5, "Kosmetikk og hygieniske eller medisinske preparater selges ofte i de samme kanalene"],
  [3, 21, "Kosmetikk og kosmetiske redskaper"],
  [3, 44, "Kosmetikk og skjønnhetspleie"],
  [5, 10, "Legemidler og medisinsk utstyr"],
  [5, 29, "Kosttilskudd og næringsmidler"],
  [5, 44, "Legemidler og medisinske tjenester"],
  [6, 37, "Byggematerialer av metall og byggevirksomhet"],
  [7, 8, "Maskiner og håndverktøy"],
  [7, 37, "Maskiner og installasjon eller reparasjon av dem"],
  [8, 21, "Bestikk og kjøkkenredskaper"],
  [9, 28, "Dataspill og spillapparater"],
  [9, 38, "Elektronikk og telekommunikasjon"],
  [9, 41, "Digitalt innhold og underholdning eller undervisning"],
  [9, 42, "Programvare og IT-tjenester (for eksempel SaaS)"],
  [10, 44, "Medisinsk utstyr og medisinske tjenester"],
  [11, 37, "Varme-, VVS- og ventilasjonsutstyr og installasjon av det"],
  [12, 37, "Kjøretøyer og reparasjon av dem"],
  [12, 39, "Kjøretøyer og transporttjenester"],
  [14, 18, "Smykker og vesker er motetilbehør som selges sammen"],
  [14, 25, "Smykker, ur og klær selges ofte sammen"],
  [16, 41, "Trykksaker og undervisning eller underholdning"],
  [18, 25, "Vesker og klær er motevarer som selges sammen"],
  [19, 37, "Byggematerialer og byggevirksomhet"],
  [20, 21, "Møbler og husholdningsartikler (interiør)"],
  [25, 28, "Sportsklær og sportsutstyr"],
  [28, 41, "Leker og sportsutstyr og underholdning eller sport"],
  [29, 30, "Næringsmidler"],
  [29, 31, "Næringsmidler og råvarer"],
  [29, 43, "Mat og servering"],
  [30, 31, "Næringsmidler og råvarer"],
  [30, 32, "Drikkevarer (kaffe og te og andre drikker)"],
  [30, 43, "Mat og servering"],
  [31, 44, "Planter og dyr og landbruks- eller veterinærtjenester"],
  [32, 33, "Drikkevarer"],
  [32, 43, "Drikke og servering"],
  [33, 43, "Drikke og servering"],
  [38, 42, "Telekommunikasjon og IT-tjenester"],
  [39, 43, "Reiser og overnatting"],
  [41, 43, "Arrangementer og servering"],
];

const RETAIL_CLASS = 35;
const RETAIL_REASON = "Handel med varene (klasse 35) kan være likeartet med varene selv";

const related = new Map<number, Map<number, string>>();
for (const [a, b, reason] of RELATED_PAIRS) {
  (related.get(a) ?? related.set(a, new Map()).get(a)!).set(b, reason);
  (related.get(b) ?? related.set(b, new Map()).get(b)!).set(a, reason);
}

export interface RelatedClass {
  class: number;
  reason: string;
  /** «close»: ofte likeartet. «weak»: kan være likeartet, typisk handel med varene. */
  strength: "close" | "weak";
}

/** Klasser som ofte er beslektet med klasse n. */
export function relatedClasses(n: number): RelatedClass[] {
  const out: RelatedClass[] = [...(related.get(n) ?? new Map<number, string>())].map(([c, reason]) => ({
    class: c,
    reason,
    strength: "close" as const,
  }));
  const kind = niceClass(n)?.kind;
  if (kind === "goods") out.push({ class: RETAIL_CLASS, reason: RETAIL_REASON, strength: "weak" });
  return out.sort((a, b) => a.class - b.class);
}

/**
 * Hvordan et merkes klasser forholder seg til klassene brukeren skal bruke navnet i.
 * - same: minst én felles klasse
 * - related: nært beslektede klasser
 * - weak: bare svak forbindelse (handel med varene i klasse 35)
 * - unrelated: ingen kjent forbindelse
 * - unknown: brukeren har ikke valgt klasser, eller merket mangler klasser
 */
export type ClassRelation = "same" | "related" | "weak" | "unrelated" | "unknown";

export function classRelation(userClasses: number[] | undefined, markClasses: number[] | undefined): ClassRelation {
  if (!userClasses?.length || !markClasses?.length) return "unknown";
  const mine = new Set(userClasses);
  if (markClasses.some((c) => mine.has(c))) return "same";
  let weak = false;
  for (const m of markClasses) {
    for (const r of relatedClasses(m)) {
      if (!mine.has(r.class)) continue;
      if (r.strength === "close") return "related";
      weak = true;
    }
    // Handel (35) på den ene siden og varer på den andre: svak forbindelse.
    if (mine.has(RETAIL_CLASS) && niceClass(m)?.kind === "goods") weak = true;
    if (m === RETAIL_CLASS && userClasses.some((c) => niceClass(c)?.kind === "goods")) weak = true;
  }
  return weak ? "weak" : "unrelated";
}

export const CLASS_RELATION_LABEL: Record<ClassRelation, string> = {
  same: "Samme klasse",
  related: "Beslektet klasse",
  weak: "Svakt beslektet klasse",
  unrelated: "Andre klasser",
  unknown: "Klasse ikke vurdert",
};
