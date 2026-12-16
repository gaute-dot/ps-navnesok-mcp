/**
 * Måler AI-vurderingen mot testsettet, på samme måte som `npm run eval` måler den regelbaserte modellen.
 *
 *   npm run eval:ai                                     # reelle KFIR-avgjørelser
 *   npm run eval:ai -- tests/cases/legal-cases.json     # konstruerte tilfeller
 *   npm run eval:ai -- --limit 5                        # bare de fem første
 *   npm run eval:ai -- --model claude-haiku-5-5         # en annen modell
 *
 * Kaller Claude én gang per tilfelle og koster penger. Krever innlogging (`ant auth login`)
 * eller ANTHROPIC_API_KEY. Kjøres ikke i CI.
 *
 * Modellen får samme systemprompt og svarformat som i søket, men ingen verktøy: den vurderer
 * bare treffet i tilfellet (relative hindre) eller navnet alene (absolutte hindre).
 */
import { scoreHit, type RiskLevel, type SourceResult } from "@navnesok/core";
import { checkDistinctiveness } from "@navnesok/mcp-servers";
import {
  aiConfigured,
  assessGivenHits,
  emptyUsage,
  estimateCostUsd,
  McpHub,
  type AgentOptions,
  type AiUsage,
  type Analysis,
  type SearchRequest,
} from "@navnesok/engine";
import { grade, loadCaseFile, printReport, summarize, type CaseResult, type LegalCase } from "./eval-legal";

export interface AiCaseRun {
  risk: RiskLevel;
  reason: string;
  model: string;
}

/** Hvilket nivå AI-svaret gir for tilfellet. */
export function riskFromAnalysis(c: LegalCase, a: Analysis): { risk: RiskLevel; reason: string } {
  if (c.kind === "absolute") return { risk: a.absoluteGrounds.risk, reason: a.absoluteGrounds.assessment };
  const conflict = a.conflicts.find((x) => x.hitId === c.hit?.id);
  // Uten vurdering av treffet regnes det som at modellen ikke så noen konflikt.
  return conflict ? { risk: conflict.risk, reason: conflict.reason } : { risk: "none", reason: "Treffet ble ikke vurdert som en konflikt." };
}

/** Bygger forespørselen og treffene modellen får for ett tilfelle. */
export function caseInput(c: LegalCase): { req: SearchRequest; baseline: SourceResult[] } {
  const weakWords = checkDistinctiveness(c.query, c.classes)
    .findings.filter((f) => f.issue !== "too_short")
    .map((f) => f.word);
  const req: SearchRequest = { query: c.query, niceClasses: c.classes, sources: ["patentstyret"], weakWords };
  const hits = c.kind === "relative" && c.hit ? [c.hit] : [];
  const baseline: SourceResult[] = [{ source: "patentstyret", query: c.query, ok: true, total: hits.length, hits }];
  return { req, baseline };
}

export async function runAiCase(hub: McpHub, c: LegalCase, opts: AgentOptions, usage: AiUsage): Promise<AiCaseRun> {
  const { req, baseline } = caseInput(c);
  const absolute = checkDistinctiveness(c.query, c.classes);
  const { analysis, model } = await assessGivenHits(hub, req, baseline, opts, usage, absolute);
  return { ...riskFromAnalysis(c, analysis), model };
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  if (!aiConfigured()) {
    console.error("AI er ikke satt opp. Logg inn med `ant auth login`, eller sett ANTHROPIC_API_KEY.");
    process.exitCode = 1;
    return;
  }
  const path = process.argv.slice(2).find((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--")) ?? "tests/cases/kfir-cases.json";
  const file = loadCaseFile(path);
  const grading = file.grading ?? "exact";
  const limit = Number(arg("--limit")) || file.cases.length;
  const opts: AgentOptions = { model: arg("--model") };
  const cases = file.cases.slice(0, limit);

  const hub = await McpHub.create({ builtin: ["nice"] });
  const usage = emptyUsage();
  const results: CaseResult[] = [];
  const rules: CaseResult[] = [];
  let model = "";
  try {
    for (const c of cases) {
      try {
        const run = await runAiCase(hub, c, opts, usage);
        model = run.model;
        results.push({ case: c, actual: run.risk, outcome: grade(c.expected, run.risk, grading) });
        console.log(`  ${c.id}: ${run.risk} – ${run.reason}`);
      } catch (e) {
        console.error(`  ${c.id}: feilet – ${e instanceof Error ? e.message : e}`);
      }
      const ruleRisk = c.kind === "absolute"
        ? checkDistinctiveness(c.query, c.classes).risk
        : scoreHit(c.query, c.hit!, c.query, { niceClasses: c.classes, weakWords: caseInput(c).req.weakWords }).risk;
      rules.push({ case: c, actual: ruleRisk, outcome: grade(c.expected, ruleRisk, grading) });
    }
  } finally {
    await hub.close();
  }

  console.log(`\nAI (${model || "ukjent modell"}):`);
  printReport(summarize(results), grading);
  const r = summarize(rules);
  console.log(`\nRegelbasert modell på de samme tilfellene: ${r.correct}/${r.total} riktige, ${r.missed.length} oversett, ${r.falseAlarms.length} falske alarmer.`);
  const cost = estimateCostUsd(model, {
    input: usage.inputTokens,
    output: usage.outputTokens,
    cacheRead: usage.cacheReadTokens,
    cacheWrite: usage.cacheCreationTokens,
  });
  console.log(
    `Tokens: ${usage.inputTokens} inn, ${usage.outputTokens} ut, ${usage.cacheReadTokens} fra cache.` +
      (cost !== undefined ? ` Anslått kostnad: ${cost.toFixed(3)} USD.` : ""),
  );
  const failed = cases.length - results.length;
  if (failed) console.log(`${failed} tilfeller feilet og er ikke med i tallene.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
