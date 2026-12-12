/**
 * Måler den regelbaserte juridiske modellen mot testsettet i tests/cases/legal-cases.json.
 *
 *   npm run eval
 *
 * Rapporterer treffsikkerhet, og skiller mellom de to feilene som betyr noe:
 * - oversett risiko: modellen gir lavere risiko enn forventet (farligst for brukeren)
 * - falsk alarm: modellen gir høyere risiko enn forventet
 *
 * Reelle avgjørelser fra Patentstyret og Klagenemnda for industrielle rettigheter (KFIR)
 * legges til i testsettet med saksnummer og lenke i feltet source.
 */
import { readFileSync } from "node:fs";
import { RISK_ORDER, scoreHit, type Hit, type RiskLevel } from "@navnesok/core";
import { checkDistinctiveness } from "@navnesok/mcp-servers";

export interface LegalCase {
  id: string;
  kind: "relative" | "absolute";
  source: string;
  note: string;
  query: string;
  classes: number[];
  hit?: Hit;
  expected: RiskLevel;
}

export interface CaseResult {
  case: LegalCase;
  actual: RiskLevel;
  outcome: "ok" | "missed" | "false_alarm";
}

export interface EvalReport {
  total: number;
  correct: number;
  accuracy: number;
  missed: CaseResult[];
  falseAlarms: CaseResult[];
  results: CaseResult[];
}

export function loadCases(path = "tests/cases/legal-cases.json"): LegalCase[] {
  return (JSON.parse(readFileSync(path, "utf8")) as { cases: LegalCase[] }).cases;
}

export function runCase(c: LegalCase): RiskLevel {
  if (c.kind === "absolute") return checkDistinctiveness(c.query, c.classes).risk;
  if (!c.hit) throw new Error(`${c.id}: mangler hit`);
  // Som i motoren: ord uten særpreg i det søkte navnet teller lite i sammenligningen.
  const weakWords = checkDistinctiveness(c.query, c.classes)
    .findings.filter((f) => f.issue !== "too_short")
    .map((f) => f.word);
  return scoreHit(c.query, c.hit, c.query, { niceClasses: c.classes, weakWords }).risk;
}

export function evaluate(cases: LegalCase[]): EvalReport {
  const results = cases.map((c): CaseResult => {
    const actual = runCase(c);
    const diff = RISK_ORDER[actual] - RISK_ORDER[c.expected];
    return { case: c, actual, outcome: diff === 0 ? "ok" : diff < 0 ? "missed" : "false_alarm" };
  });
  const correct = results.filter((r) => r.outcome === "ok").length;
  return {
    total: results.length,
    correct,
    accuracy: results.length ? correct / results.length : 1,
    missed: results.filter((r) => r.outcome === "missed"),
    falseAlarms: results.filter((r) => r.outcome === "false_alarm"),
    results,
  };
}

function main(): void {
  const report = evaluate(loadCases(process.argv[2]));
  for (const r of report.results) {
    const mark = r.outcome === "ok" ? "✓" : r.outcome === "missed" ? "✗ oversett" : "! falsk alarm";
    console.log(`${mark.padEnd(14)} ${r.case.id.padEnd(8)} forventet ${r.case.expected.padEnd(6)} fikk ${r.actual.padEnd(6)} ${r.case.note}`);
  }
  console.log(
    `\n${report.correct}/${report.total} riktige (${Math.round(report.accuracy * 100)} %), ` +
      `${report.missed.length} oversett risiko, ${report.falseAlarms.length} falske alarmer.`,
  );
  if (report.missed.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
