/**
 * Måler den regelbaserte juridiske modellen mot testsettet i tests/cases/legal-cases.json.
 *
 *   npm run eval                                  # konstruerte tilfeller
 *   npm run eval -- tests/cases/kfir-cases.json   # reelle KFIR-avgjørelser
 *
 * Rapporterer treffsikkerhet, og skiller mellom de to feilene som betyr noe:
 * - oversett risiko: modellen gir lavere risiko enn forventet (farligst for brukeren)
 * - falsk alarm: modellen gir høyere risiko enn forventet
 *
 * Reelle avgjørelser fra Klagenemnda for industrielle rettigheter (KFIR) ligger i
 * tests/cases/kfir-cases.json, med saksnummer og lenke i feltet source. AI-vurderingen
 * måles med `npm run eval:ai` (scripts/eval-ai.ts).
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

export type Grading = "exact" | "binary";

export interface CaseFile {
  cases: LegalCase[];
  /**
   * exact: nivået må stemme. binary: bare om det er risiko (medium/high) eller ikke (low/none).
   * Reelle avgjørelser er ja/nei, så de vurderes binært.
   */
  grading?: Grading;
}

export function loadCaseFile(path = "tests/cases/legal-cases.json"): CaseFile {
  return JSON.parse(readFileSync(path, "utf8")) as CaseFile;
}

export function loadCases(path = "tests/cases/legal-cases.json"): LegalCase[] {
  return loadCaseFile(path).cases;
}

/** Sammenligner et svar med forventet utfall. */
export function grade(expected: RiskLevel, actual: RiskLevel, grading: Grading = "exact"): CaseResult["outcome"] {
  let diff = RISK_ORDER[actual] - RISK_ORDER[expected];
  if (grading === "binary") {
    const risk = (r: RiskLevel) => RISK_ORDER[r] >= RISK_ORDER.medium;
    diff = Number(risk(actual)) - Number(risk(expected));
  }
  return diff === 0 ? "ok" : diff < 0 ? "missed" : "false_alarm";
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

export function evaluate(cases: LegalCase[], grading: Grading = "exact"): EvalReport {
  return summarize(cases.map((c): CaseResult => {
    const actual = runCase(c);
    return { case: c, actual, outcome: grade(c.expected, actual, grading) };
  }));
}

export function summarize(results: CaseResult[]): EvalReport {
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

export function printReport(report: EvalReport, grading: Grading): void {
  for (const r of report.results) {
    const mark = r.outcome === "ok" ? "✓" : r.outcome === "missed" ? "✗ oversett" : "! falsk alarm";
    console.log(`${mark.padEnd(14)} ${r.case.id.padEnd(8)} forventet ${r.case.expected.padEnd(6)} fikk ${r.actual.padEnd(6)} ${r.case.note}`);
  }
  console.log(
    `\n${report.correct}/${report.total} riktige (${Math.round(report.accuracy * 100)} %), ` +
      `${report.missed.length} oversett risiko, ${report.falseAlarms.length} falske alarmer.` +
      (grading === "binary" ? " Vurdert binært: risiko (medium/high) eller ikke (low/none)." : ""),
  );
}

function main(): void {
  const file = loadCaseFile(process.argv[2]);
  const grading = file.grading ?? "exact";
  const report = evaluate(file.cases, grading);
  printReport(report, grading);
  // Konstruerte tilfeller skal alltid gå gjennom. Reelle avgjørelser er en måling, ikke en sperre.
  if (grading === "exact" && report.missed.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
