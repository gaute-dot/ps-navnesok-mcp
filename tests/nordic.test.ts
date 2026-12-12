import { describe, expect, it } from "vitest";
import { NORDIC_REGISTERS } from "@navnesok/core/nordic";

describe("nordiske registre", () => {
  it("dekker Sverige, Danmark, Finland og EU", () => {
    expect(NORDIC_REGISTERS.map((r) => r.id)).toEqual(expect.arrayContaining(["se", "dk", "fi", "eu"]));
  });
  it("har https-lenker og unike id-er", () => {
    for (const r of NORDIC_REGISTERS) expect(r.url).toMatch(/^https:\/\//);
    expect(new Set(NORDIC_REGISTERS.map((r) => r.id)).size).toBe(NORDIC_REGISTERS.length);
  });
  it("sier at EU-varemerker ikke gjelder i Norge", () => {
    expect(NORDIC_REGISTERS.find((r) => r.id === "eu")!.note).toMatch(/ikke i Norge/);
  });
});
