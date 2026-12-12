import { describe, expect, it } from "vitest";
import { FILING_LINKS, filingCost, filingText, formatNok } from "@navnesok/core/filing";

describe("søknadsgebyr", () => {
  it("én klasse er inkludert i grunngebyret", () => {
    expect(filingCost(1)).toEqual({ classes: 1, base: 3800, extra: 0, total: 3800 });
  });
  it("hver klasse utover den første koster kr 1 000", () => {
    expect(filingCost(3).total).toBe(5800);
  });
  it("null klasser regnes som én", () => {
    expect(filingCost(0).total).toBe(3800);
  });
  it("formaterer kroner med mellomrom", () => {
    expect(formatNok(5800)).toBe("kr 5 800");
  });
});

describe("søknadstekst", () => {
  it("lister merketekst, klasser og betegnelser", () => {
    const t = filingText("Bergen Kaffe", [30, 43], { 30: ["kaffe", "te"] });
    expect(t).toContain("Merketekst (ordmerke): Bergen Kaffe");
    expect(t).toContain("Klasser: 30, 43");
    expect(t).toContain("Klasse 30: kaffe; te.");
    expect(t).toContain("Klasse 43: (velg varer og tjenester i søknaden)");
  });
  it("lenker til Altinn og Patentstyret", () => {
    expect(FILING_LINKS.altinnForm).toMatch(/^https:\/\/info\.altinn\.no\//);
    expect(FILING_LINKS.prepare).toMatch(/^https:\/\/www\.patentstyret\.no\//);
  });
});
