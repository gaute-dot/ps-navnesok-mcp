/**
 * Gruppering og sortering av treff i listen «Alle treff». Modulen er trygg å bruke i nettleseren,
 * så listen kan grupperes på nytt når brukeren endrer klassene uten at søket kjøres igjen.
 */
import type { Lang } from "./i18n";
import { assessRisk, companyRelation } from "./legal";
import { classRelation, type ClassRelation } from "./nice";
import { RISK_ORDER } from "./similarity";
import type { CompanyHit, ScoredHit, TrademarkHit } from "./types";

export type GroupKey = "same" | "related" | "unknown" | "active" | "unrelated" | "inactive";

export interface HitGroup<T> {
  key: GroupKey;
  title: string;
  hits: T[];
  /** Gruppen vises lukket, med en knapp for å åpne den. */
  collapsed: boolean;
}

export interface GroupOptions {
  /** Klassene listen skal vurderes mot. Tom liste: ingen klassegruppering. */
  classes: number[];
  /** Skjul treff som ikke lenger er aktive. */
  onlyActive: boolean;
  /** Skjul navn som er helt ulike søket. */
  onlyRelevant: boolean;
  /** Språket på gruppetitlene. Standard: norsk. */
  lang?: Lang;
}

type Groupable = ScoredHit & (TrademarkHit | CompanyHit);

const TITLES: Record<"patentstyret" | "brreg", Record<GroupKey, string>> = {
  patentstyret: {
    same: "Aktive i samme klasse",
    related: "Aktive i beslektet klasse",
    unknown: "Aktive uten klasseopplysninger",
    active: "Aktive",
    unrelated: "Aktive i andre klasser",
    inactive: "Ikke aktive",
  },
  brreg: {
    same: "Aktive i samme bransje",
    related: "Aktive i beslektet bransje",
    unknown: "Aktive med ukjent bransje",
    active: "Aktive",
    unrelated: "Aktive i andre bransjer",
    inactive: "Ikke aktive (slettet, konkurs eller under avvikling)",
  },
};

const TITLES_EN: typeof TITLES = {
  patentstyret: {
    same: "Active in the same class",
    related: "Active in a related class",
    unknown: "Active without class information",
    active: "Active",
    unrelated: "Active in other classes",
    inactive: "Not active",
  },
  brreg: {
    same: "Active in the same industry",
    related: "Active in a related industry",
    unknown: "Active, industry unknown",
    active: "Active",
    unrelated: "Active in other industries",
    inactive: "Not active (deleted, bankrupt or being wound up)",
  },
};

const ORDER: GroupKey[] = ["same", "related", "unknown", "active", "unrelated", "inactive"];

/** Klasseforholdet for et treff mot de valgte klassene. */
export function relationFor(hit: TrademarkHit | CompanyHit, classes: number[]): ClassRelation {
  return hit.source === "brreg" ? companyRelation(hit, classes) : classRelation(classes, hit.classes);
}

/**
 * Vurderer treffet på nytt mot andre klasser enn dem søket ble kjørt med: nytt klasseforhold og
 * regelbasert risiko. Likheten med navnet endres ikke.
 */
export function reassess<T extends Groupable>(hit: T, classes: number[]): T {
  const relation = relationFor(hit, classes);
  return { ...hit, classRelation: relation, risk: assessRisk(hit, hit.similarity, relation) };
}

function groupOf(hit: Groupable, hasClasses: boolean): GroupKey {
  if (!hit.active) return "inactive";
  if (!hasClasses) return "active";
  switch (hit.classRelation) {
    case "same":
      return "same";
    case "related":
    case "weak":
      return "related";
    case "unrelated":
      return "unrelated";
    default:
      return "unknown";
  }
}

/** Høyest risiko først, så mest likt navnet, så alfabetisk, så rekkefølgen er lik fra gang til gang. */
export function compareHits(a: Groupable, b: Groupable): number {
  return (
    RISK_ORDER[b.risk] - RISK_ORDER[a.risk] ||
    b.similarity.score - a.similarity.score ||
    a.name.localeCompare(b.name, "nb") ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Deler treffene i grupper: aktive i samme klasse, beslektet klasse, uten klasseopplysninger,
 * andre klasser (lukket), og til sist ikke aktive. Uten valgte klasser blir alle aktive én gruppe.
 * Tomme grupper tas ikke med.
 */
export function groupHits<T extends Groupable>(hits: T[], opts: GroupOptions): HitGroup<T>[] {
  const hasClasses = opts.classes.length > 0;
  const buckets = new Map<GroupKey, T[]>();
  for (const h of hits) {
    if (opts.onlyActive && !h.active) continue;
    if (opts.onlyRelevant && h.similarity.kind === "different") continue;
    const key = groupOf(h, hasClasses);
    buckets.set(key, [...(buckets.get(key) ?? []), h]);
  }
  return ORDER.filter((k) => buckets.has(k)).map((key) => {
    const list = buckets.get(key)!.sort(compareHits);
    const source = list[0]!.source === "brreg" ? "brreg" : "patentstyret";
    return { key, title: (opts.lang === "en" ? TITLES_EN : TITLES)[source][key], hits: list, collapsed: key === "unrelated" };
  });
}
