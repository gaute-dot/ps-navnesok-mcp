import { assessRisk, compareNames, RISK_ORDER } from "./similarity";
import type { Hit, RiskLevel, ScoredHit } from "./types";

function hitName(hit: Hit): string {
  return "name" in hit ? hit.name : hit.domain.split(".")[0]!;
}

/** Beriker et treff med likhet og risiko mot det opprinnelige søkeordet. */
export function scoreHit(originalQuery: string, hit: Hit, matchedQuery = originalQuery): ScoredHit {
  const similarity = compareNames(originalQuery, hitName(hit));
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
