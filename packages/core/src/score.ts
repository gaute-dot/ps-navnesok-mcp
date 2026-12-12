import { assessRisk, compareNames, RISK_ORDER } from "./similarity";
import { classRelation } from "./nice";
import type { Hit, RiskLevel, ScoredHit } from "./types";

/** Det treffet vurderes mot, utover selve navnet. */
export interface ScoreContext {
  /** Nice-klassene brukeren skal bruke navnet i. */
  niceClasses?: number[];
}

function hitName(hit: Hit): string {
  return "name" in hit ? hit.name : hit.domain.split(".")[0]!;
}

/** Beriker et treff med likhet og risiko mot det opprinnelige søkeordet. */
export function scoreHit(originalQuery: string, hit: Hit, matchedQuery = originalQuery, ctx: ScoreContext = {}): ScoredHit {
  const similarity = compareNames(originalQuery, hitName(hit));
  if (hit.source === "patentstyret") {
    const relation = classRelation(ctx.niceClasses, hit.classes);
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
