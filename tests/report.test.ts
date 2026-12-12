import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { buildReport, makeSanitizer, validateReport, type ReportData } from "@navnesok/engine";

const sim = { kind: "similar", score: 0.8, reason: "Ligner i skrift og lyd" };

function sample(overrides: Partial<ReportData> = {}): ReportData {
  return validateReport({
    query: "Bergen Kaffe",
    description: "Kafé som selger kaffe → og bakevarer 🍞",
    classes: [30, 43],
    terms: { "30": ["kaffe", "te"] },
    overallRisk: "high",
    relativeRisk: "medium",
    absoluteRisk: "high",
    absolute: {
      risk: "high",
      summary: "Navnet beskriver varene og stedet.",
      findings: [{ word: "Bergen", issue: "geographic", explanation: "Stedsnavn." }],
      classes: [30],
    },
    hits: [
      {
        source: "patentstyret",
        id: "tm-1",
        name: "BERGEN KAFFEBRENNERI",
        registrationNumber: "123456",
        status: "Registrert",
        active: true,
        classes: [30],
        owner: "Eier AS",
        similarity: sim,
        risk: "medium",
        matchedQuery: "Bergen Kaffe",
        classRelation: "same",
        registrationDate: "2024-01-10",
      },
      {
        source: "brreg",
        id: "co-1",
        name: "BERGEN KAFFE AS",
        orgnr: "999999999",
        active: true,
        status: "aktiv",
        subunit: false,
        url: "https://data.brreg.no/enhetsregisteret/oppslag/enheter/999999999",
        industry: "Drift av kafeer",
        similarity: { kind: "identical", score: 1, reason: "Identisk" },
        risk: "high",
        matchedQuery: "Bergen Kaffe",
      },
      {
        source: "norid",
        id: "d-1",
        domain: "bergenkaffe.no",
        tld: "no",
        status: "taken",
        method: "rdap",
        similarity: { kind: "identical", score: 1, reason: "Identisk" },
        risk: "medium",
        matchedQuery: "Bergen Kaffe",
      },
    ],
    ...overrides,
  });
}

describe("PDF-rapport", () => {
  it("lager en gyldig PDF med metadata", async () => {
    const bytes = await buildReport(sample(), new Date("2026-12-12T10:00:00Z"));
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getTitle()).toBe("Navnesøk: Bergen Kaffe");
  });

  it("tåler tegn standardfonten ikke har", async () => {
    const doc = await PDFDocument.create();
    const clean = makeSanitizer(await doc.embedFont(StandardFonts.Helvetica));
    expect(clean("kaffe → te")).toBe("kaffe -> te");
    expect(clean("brød 🍞")).toBe("brød ?");
    expect(clean("«Æøå» – ok")).toBe("«Æøå» – ok");
  });

  it("bryter til nye sider ved mange treff", async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      source: "patentstyret" as const,
      id: `tm-${i}`,
      name: `BERGEN KAFFE ${i}`,
      active: true,
      classes: [30],
      similarity: sim,
      risk: "medium" as const,
      matchedQuery: "Bergen Kaffe",
    }));
    const bytes = await buildReport(sample({ hits: many as ReportData["hits"] }));
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(2);
  });

  it("tar med kilder som ikke svarte", async () => {
    const d = sample({ sources: { patentstyret: { ok: false }, brreg: { ok: true } } });
    expect(d.sources?.patentstyret?.ok).toBe(false);
    const bytes = await buildReport(d);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("avviser ugyldige data", () => {
    expect(() => validateReport({ query: "x" })).toThrow();
    expect(validateReport({ ...sample(), classes: [99] }).classes).toEqual([]);
    expect(() => validateReport({ ...sample(), query: "a".repeat(500) })).toThrow();
  });

  it("fjerner ukjente felt", () => {
    const d = validateReport({ ...sample(), evil: "<script>" } as unknown);
    expect("evil" in d).toBe(false);
  });
});

describe("tolerant validering", () => {
  it("godtar null-felt, lange tekster og ukjente verdier", () => {
    const d = validateReport({
      query: "Fjellbris",
      classes: [3, 0, 99],
      overallRisk: "high",
      relativeRisk: "noe rart",
      absoluteRisk: "medium",
      absolute: null,
      model: null,
      errors: ["x".repeat(2000)],
      analysis: {
        summary: "s".repeat(10000),
        relativeRisk: "high",
        absoluteGrounds: { risk: "medium", assessment: "a", findings: [{ word: "bris", issue: "descriptive_scent", explanation: "e" }] },
        conflicts: Array.from({ length: 50 }, (_, i) => ({
          hitId: `tm-${i}`,
          risk: "medium",
          reason: "r",
          factors: { visual: "high", aural: "very high", conceptual: "low", goodsServices: "identical", earlierMarkStrength: "normal" },
        })),
        variantsSearched: Array.from({ length: 60 }, (_, i) => `v${i}`),
        nextSteps: ["a"],
      },
      hits: [
        { source: "patentstyret", id: "t1", name: "FJELLBRIS", owner: null, status: null, active: true, classes: [3], markType: "annet", similarity: { kind: "identical", score: 1, reason: "Identisk" }, risk: "high", matchedQuery: "Fjellbris", goods: [{ class: 3, text: "y".repeat(1000) }] },
        { source: "patentstyret", id: "bad" },
      ],
    });
    expect(d.classes).toEqual([3]);
    expect(d.relativeRisk).toBe("none");
    expect(d.absolute).toBeUndefined();
    expect(d.errors![0]!.length).toBeLessThanOrEqual(400);
    expect(d.analysis!.summary.length).toBeLessThanOrEqual(4000);
    expect(d.analysis!.conflicts.length).toBe(40);
    expect(d.analysis!.conflicts[0]!.factors.aural).toBe("none");
    expect(d.hits).toHaveLength(1);
    expect(d.hits[0]!.source).toBe("patentstyret");
  });

  it("navngir feltet når navnet mangler", () => {
    expect(() => validateReport({ hits: [] })).toThrow(/query/);
  });
});
