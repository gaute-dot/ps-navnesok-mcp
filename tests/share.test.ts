import { describe, expect, it } from "vitest";
import { fromSearchParams, toSearchParams } from "@navnesok/core/share";

describe("lenke til søk", () => {
  it("tar bare med det som avviker fra standard", () => {
    const p = toSearchParams({ query: " Fjellbris ", niceClasses: [43, 30, 30], sources: ["brreg", "patentstyret", "norid", "domains"], ai: true });
    expect(p.toString()).toBe("q=Fjellbris&klasser=30%2C43");
    const all = toSearchParams({
      query: "Fjellbris",
      description: "kafé og bakeri",
      niceClasses: [],
      sources: ["patentstyret", "norid"],
      ai: false,
    });
    expect(Object.fromEntries(all)).toEqual({ q: "Fjellbris", beskrivelse: "kafé og bakeri", kilder: "patentstyret,norid", ai: "0" });
  });

  it("leser tilbake det samme søket", () => {
    const s = { query: "Fjellbris", description: "kafé", niceClasses: [30, 43], sources: ["patentstyret" as const], ai: false };
    expect(fromSearchParams(toSearchParams(s))).toEqual(s);
  });

  it("forkaster ugyldige verdier og bruker standard", () => {
    expect(fromSearchParams(new URLSearchParams("q=a"))).toBeUndefined();
    expect(fromSearchParams(new URLSearchParams(""))).toBeUndefined();
    const s = fromSearchParams(new URLSearchParams(`q=${"x".repeat(200)}&klasser=0,46,abc,9,9,2.5&kilder=ukjent&ai=ja`))!;
    expect(s.query.length).toBe(120);
    expect(s.niceClasses).toEqual([9]);
    expect(s.sources).toEqual(["patentstyret", "brreg", "norid", "domains"]);
    expect(s.ai).toBe(true);
    expect(s.description).toBeUndefined();
  });
});
