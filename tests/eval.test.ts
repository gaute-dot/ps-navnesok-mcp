import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { McpHub, emptyUsage } from "@navnesok/engine";
import { evaluate, grade, loadCaseFile } from "../scripts/eval-legal";
import { caseInput, riskFromAnalysis, runAiCase } from "../scripts/eval-ai";

const kfir = loadCaseFile("tests/cases/kfir-cases.json");

describe("testsettet med reelle KFIR-avgjørelser", () => {
  it("er ja/nei-avgjørelser som vurderes binært", () => {
    expect(kfir.grading).toBe("binary");
    expect(kfir.cases.length).toBeGreaterThanOrEqual(20);
    for (const c of kfir.cases) {
      expect(["high", "low"]).toContain(c.expected);
      expect(c.source).toMatch(/^KFIR VM \d\d\/\d{5}, https:\/\/kfir\.no\//);
      expect(c.classes.length).toBeGreaterThan(0);
      if (c.kind === "relative") expect((c.hit as { classes?: number[] } | undefined)?.classes?.length).toBeGreaterThan(0);
    }
    expect(new Set(kfir.cases.map((c) => c.id)).size).toBe(kfir.cases.length);
  });

  it("har både merker som ble nektet og merker som ble godtatt, for begge slags hindre", () => {
    for (const kind of ["relative", "absolute"] as const) {
      for (const expected of ["high", "low"] as const) {
        expect(kfir.cases.filter((c) => c.kind === kind && c.expected === expected).length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it("kan kjøres av den regelbaserte modellen", () => {
    const r = evaluate(kfir.cases, "binary");
    expect(r.total).toBe(kfir.cases.length);
  });
});

describe("binær vurdering", () => {
  it("regner medium og high som risiko, low og none som ingen", () => {
    expect(grade("high", "medium", "binary")).toBe("ok");
    expect(grade("low", "none", "binary")).toBe("ok");
    expect(grade("high", "low", "binary")).toBe("missed");
    expect(grade("low", "medium", "binary")).toBe("false_alarm");
  });

  it("krever nøyaktig nivå i vanlig vurdering", () => {
    expect(grade("high", "medium")).toBe("missed");
    expect(grade("medium", "medium")).toBe("ok");
  });
});

describe("AI-evalueringen (Claude-klienten er en stub)", () => {
  let hub: McpHub;
  beforeAll(async () => {
    hub = await McpHub.create({ builtin: ["nice"] });
  });
  afterAll(async () => {
    await hub.close();
  });

  const rel = kfir.cases.find((c) => c.id === "kfir-r05")!;
  const abs = kfir.cases.find((c) => c.id === "kfir-a03")!;
  const analysis = (conflicts: unknown[], absRisk = "low") => ({
    summary: "s",
    relativeRisk: "high",
    absoluteGrounds: { risk: absRisk, assessment: "Beskrivende.", findings: [] },
    conflicts,
    variantsSearched: [],
    nextSteps: [],
  });

  it("gir modellen treffet fra tilfellet og ingen verktøy", async () => {
    const create = vi.fn(async () => ({
      model: "claude-opus-5-5",
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify(
            analysis([
              {
                hitId: rel.hit!.id,
                risk: "high",
                reason: "Nesten like merker for identiske varer.",
                factors: { visual: "high", aural: "high", conceptual: "none", goodsServices: "identical", earlierMarkStrength: "normal" },
              },
            ]),
          ),
        },
      ],
    }));
    const client = { beta: { messages: { create } } } as unknown as Anthropic;
    const run = await runAiCase(hub, rel, { client }, emptyUsage());
    expect(run.risk).toBe("high");
    expect(create).toHaveBeenCalledTimes(1);
    const req = (create.mock.calls[0] as unknown as [{ tools?: unknown[]; messages: { content: unknown }[] }])[0];
    expect(req.tools ?? []).toHaveLength(0);
    expect(JSON.stringify(req.messages)).toContain("TIPLA");
  });

  it("leser absolutte hindre fra særpregsvurderingen", () => {
    expect(riskFromAnalysis(abs, analysis([], "high") as never).risk).toBe("high");
  });

  it("regner et treff modellen ikke vurderte som ingen konflikt", () => {
    expect(riskFromAnalysis(rel, analysis([]) as never).risk).toBe("none");
  });

  it("sender ikke treff for absolutte hindre", () => {
    expect(caseInput(abs).baseline[0]!.hits).toHaveLength(0);
    expect(caseInput(rel).baseline[0]!.hits).toHaveLength(1);
  });
});
