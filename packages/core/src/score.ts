import { assessRisk, companyRelation } from "./legal";
import { compareNames, RISK_ORDER, stripLegalForm } from "./similarity";
import { classRelation } from "./nice";
import type { Hit, RiskLevel, ScoredHit, Similarity } from "./types";

/** Det treffet vurderes mot, utover selve navnet. */
export interface ScoreContext {
  /** Nice-klassene brukeren skal bruke navnet i. */
  niceClasses?: number[];
  /**
   * Ord i det søkte navnet uten særpreg (beskrivende, rosende, generelle, geografiske),
   * fra særpregssjekken. Felles ord av denne typen teller lite i forvekslingsvurderingen.
   */
  weakWords?: string[];
}

const splitWords = (s: string) =>
  stripLegalForm(s)
    .toLowerCase()
    .split(/[^a-z0-9æøåäöüé]+/)
    .filter(Boolean);

/**
 * Sammenligner navnene slik forvekslingsvurderingen gjør: felles ord uten særpreg
 * («kaffe» i «Bergen Kaffe» og «Bratten Kaffe») teller lite, så det er resten av
 * navnene som sammenlignes.
 */
export function compareDistinctive(query: string, candidate: string, weakWords: string[] = []): Similarity {
  const full = compareNames(query, candidate);
  if (!weakWords.length || full.kind === "identical" || full.kind === "phonetic") return full;
  const weak = new Set(weakWords.map((w) => w.toLowerCase()));
  const q = splitWords(query);
  const c = splitWords(candidate);
  const qRest = q.filter((w) => !weak.has(w));
  if (qRest.length === q.length) return full; // ingen svake ord i det søkte navnet
  if (!qRest.length) {
    // Navnet består bare av svake ord: bare (nesten) identiske navn er i konflikt.
    return { kind: "different", score: Math.min(full.score, 0.4), reason: "Bare felles ord uten særpreg" };
  }
  const cRest = c.filter((w) => !weak.has(w));
  if (!cRest.length) return { kind: "different", score: Math.min(full.score, 0.4), reason: "Bare felles ord uten særpreg" };
  const rest = compareNames(qRest.join(" "), cRest.join(" "));
  return rest.kind === "different" ? { ...rest, reason: "Felles ord uten særpreg teller lite; resten av navnet er ulikt" } : rest;
}

function hitName(hit: Hit): string {
  return "name" in hit ? hit.name : hit.domain.split(".")[0]!;
}

/** Beriker et treff med likhet og risiko mot det opprinnelige søkeordet. */
export function scoreHit(originalQuery: string, hit: Hit, matchedQuery = originalQuery, ctx: ScoreContext = {}): ScoredHit {
  const similarity =
    "domain" in hit ? compareNames(originalQuery, hitName(hit)) : compareDistinctive(originalQuery, hitName(hit), ctx.weakWords);
  if (hit.source === "patentstyret") {
    const relation = classRelation(ctx.niceClasses, hit.classes);
    return { ...hit, similarity, risk: assessRisk(hit, similarity, relation), matchedQuery, classRelation: relation };
  }
  if (hit.source === "brreg") {
    const relation = companyRelation(hit, ctx.niceClasses);
    return { ...hit, similarity, risk: assessRisk(hit, similarity, relation), matchedQuery, classRelation: relation };
  }
  return { ...hit, similarity, risk: assessRisk(hit, similarity), matchedQuery };
}

/** Sorterer treff etter risiko, deretter likhet. */
export function rankHits<T extends ScoredHit>(hits: T[]): T[] {
  return [...hits].sort(
    (x, y) => RISK_ORDER[y.risk] - RISK_ORDER[x.risk] || y.similarity.score - x.similarity.score,
  );
}

/** Samlet risiko for et navn ut fra de enkelte treffene. */
export function overallRisk(hits: ScoredHit[]): RiskLevel {
  let max: RiskLevel = "none";
  for (const h of hits) if (RISK_ORDER[h.risk] > RISK_ORDER[max]) max = h.risk;
  return max;
}
