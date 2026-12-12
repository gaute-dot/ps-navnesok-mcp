import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  combineFactors,
  compareDistinctive,
  companyRisk,
  compareNames,
  naceToNiceClasses,
  signFactors,
  trademarkNotes,
  type TrademarkHit,
} from "@navnesok/core";
import { checkDistinctiveness, mapTrademark } from "@navnesok/mcp-servers";
import { evaluate, loadCases } from "../scripts/eval-legal";

describe("forvekslingsvurdering trinn for trinn", () => {
  it("veier kjennetegnslikhet mot vare- og tjenestelikhet", () => {
    expect(combineFactors("identical", "same")).toBe("high");
    expect(combineFactors("identical", "related")).toBe("high");
    expect(combineFactors("identical", "weak")).toBe("medium");
    expect(combineFactors("identical", "unrelated")).toBe("low");
    expect(combineFactors("high", "same")).toBe("high");
    expect(combineFactors("high", "related")).toBe("medium");
    expect(combineFactors("medium", "same")).toBe("medium");
    expect(combineFactors("medium", "related")).toBe("low");
    expect(combineFactors("low", "same")).toBe("low");
    expect(combineFactors("none", "same")).toBe("none");
    // Uten klasser: vurderes som samme varer
    expect(combineFactors("high", "unknown")).toBe("high");
  });

  it("viser skrift- og lydlikhet hver for seg", () => {
    const f = signFactors("Fjellbris", "Fjelbriz", compareNames("Fjellbris", "Fjelbriz"));
    expect(f.aural).toBe("identical");
    expect(["high", "medium"]).toContain(f.visual);
    expect(f.sign).toBe("identical");
    expect(signFactors("Fjellbris", "FJELLBRIS AS", compareNames("Fjellbris", "FJELLBRIS AS")).visual).toBe("identical");
  });
});

describe("felles ord uten særpreg", () => {
  it("sammenligner resten av navnene", () => {
    expect(compareDistinctive("Bergen Kaffe", "Bratten Kaffe", ["bergen", "kaffe"]).kind).toBe("different");
    expect(compareDistinctive("Fjellbris Kaffe", "Fjellbris", ["kaffe"]).kind).toBe("identical");
    expect(compareDistinctive("Fjellbris Kaffe", "Havbris Kaffe", ["kaffe"]).kind).not.toBe("identical");
    // Identiske navn er identiske uansett
    expect(compareDistinctive("Bergen Kaffe", "BERGEN KAFFE AS", ["bergen", "kaffe"]).kind).toBe("identical");
    // Uten svake ord: vanlig sammenligning
    expect(compareDistinctive("Fjellbris", "Fjelbris").kind).toBe("phonetic");
  });
});

describe("foretak og bransje", () => {
  it("kobler næringskode til klasser", () => {
    expect(naceToNiceClasses("14.130")).toEqual([25]);
    expect(naceToNiceClasses("62.010")).toEqual([42, 9]);
    expect(naceToNiceClasses("56.101")).toEqual([43]);
    expect(naceToNiceClasses(undefined)).toEqual([]);
    expect(naceToNiceClasses("99.999")).toEqual([]);
  });
  it("identisk foretaksnavn er høy risiko uansett bransje", () => {
    const identical = compareNames("Fjellbris", "FJELLBRIS AS");
    expect(companyRisk(identical, "unrelated")).toBe("high");
    const similar = compareNames("Fjellbris", "Fjellbros AS");
    expect(companyRisk(similar, "same")).toBe("medium");
    expect(companyRisk(similar, "unrelated")).toBe("low");
  });
});

describe("varemerkets tidslinje", () => {
  const base: TrademarkHit = { source: "patentstyret", id: "tm", name: "X", active: true, classes: [25], registrationNumber: "1" };
  const now = new Date("2026-12-12");
  it("merker gamle registreringer (bruksplikt) og nylige (innsigelse)", () => {
    expect(trademarkNotes({ ...base, registrationDate: "2015-01-01" }, now).map((n) => n.kind)).toContain("non_use");
    expect(trademarkNotes({ ...base, registrationDate: "2026-11-01" }, now).map((n) => n.kind)).toContain("opposition_period");
    expect(trademarkNotes({ ...base, registrationDate: "2024-01-01" }, now)).toEqual([]);
  });
  it("merker utløp, søknader, internasjonale registreringer og forbehold", () => {
    expect(trademarkNotes({ ...base, expiryDate: "2027-02-01" }, now)[0]!.kind).toBe("expires_soon");
    expect(trademarkNotes({ ...base, expiryDate: "2026-01-01" }, now)[0]!.kind).toBe("expired");
    expect(trademarkNotes({ ...base, status: "Pending", registrationNumber: undefined }, now)[0]!.kind).toBe("pending");
    const kinds = trademarkNotes({ ...base, international: true, disclaimer: "Ingen enerett til «sport».", acquiredDistinctiveness: true }, now).map((n) => n.kind);
    expect(kinds).toEqual(["international", "disclaimer", "acquired"]);
  });
  it("leser datoer, varer, forbehold og internasjonal registrering fra Patentstyrets data", () => {
    const hit = mapTrademark(JSON.parse(readFileSync("tests/fixtures/patentstyret-trademark-example.json", "utf8")))!;
    expect(hit).toMatchObject({
      registrationDate: "2023-07-11",
      expiryDate: "2033-07-11",
      international: true,
      disclaimer: "Ved registrering oppnås ikke enerett for bokstav R og tallet 6.",
    });
    expect(hit.goods?.[0]).toEqual({
      class: 7,
      text: "Airplane motors; airplane engines; airplane engine parts; helicopter motors; helicopter engines; helicopter engine parts.",
    });
    expect(hit.acquiredDistinctiveness).toBeUndefined();
  });
});

describe("særpreg (absolutte hindre)", () => {
  it("finner beskrivende, rosende, geografiske og generelle ord", () => {
    expect(checkDistinctiveness("Iskrem", [30]).findings[0]).toMatchObject({ word: "iskrem", issue: "descriptive" });
    expect(checkDistinctiveness("Bergen Kaffe", [30]).findings.map((f) => f.issue)).toEqual(["geographic", "descriptive"]);
    expect(checkDistinctiveness("Nordic Solutions AS", [42]).risk).toBe("high");
  });
  it("oppdiktede navn og navn uten klasser", () => {
    expect(checkDistinctiveness("Fjellbris", [25])).toMatchObject({ risk: "low", findings: [] });
    // Uten klasser sjekkes ikke beskrivende ord
    expect(checkDistinctiveness("Iskrem", []).risk).toBe("low");
    expect(checkDistinctiveness("Iskrem", []).summary).toContain("Velg klasser");
  });
  it("sammensatte ord: delvis og helt beskrivende", () => {
    expect(checkDistinctiveness("Supersko", [25])).toMatchObject({ risk: "high" });
    expect(checkDistinctiveness("Fjellbris Kaffe", [30]).risk).toBe("medium");
    // «ris» i «fjellbris» er ikke et funn
    expect(checkDistinctiveness("Fjellbris Kaffe", [30]).findings.map((f) => f.word)).toEqual(["kaffe"]);
  });
});

describe("testsettet", () => {
  const report = evaluate(loadCases());
  it("oversett ingen risiko", () => {
    expect(report.missed.map((r) => `${r.case.id}: ${r.actual}`)).toEqual([]);
  });
  it("har høy treffsikkerhet", () => {
    expect(report.accuracy).toBeGreaterThanOrEqual(0.9);
    expect(report.total).toBeGreaterThanOrEqual(20);
  });
});
