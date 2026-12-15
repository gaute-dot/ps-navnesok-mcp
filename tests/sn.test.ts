import { describe, expect, it } from "vitest";
import { industryEn, orgFormEn } from "@navnesok/core/sn";
import { mapEnhet } from "../packages/mcp-servers/src/servers/brreg";

describe("engelske næringsnavn (SSB)", () => {
  it("gir engelsk navn for en SN2025-kode", () => {
    expect(industryEn("56.110", "Drift av restauranter")).toBe("Restaurant activities");
  });

  it("bruker SN2007 når koden bare finnes der", () => {
    expect(industryEn("62.010", "Programmeringstjenester")).toBe("Computer programming activities");
  });

  it("gir undefined for ukjente eller manglende koder", () => {
    expect(industryEn("99.999")).toBeUndefined();
    expect(industryEn(undefined)).toBeUndefined();
  });
});

describe("engelske organisasjonsformer (SSB)", () => {
  it("slår opp på kode", () => {
    expect(orgFormEn("AS")).toBe("Limited company");
    expect(orgFormEn("ENK")).toBe("Sole proprietorship");
  });

  it("slår opp på Enhetsregisterets norske navn når koden mangler (eldre bufrede treff)", () => {
    expect(orgFormEn(undefined, "Aksjeselskap")).toBe("Limited company");
    expect(orgFormEn(undefined, "Administrativ enhet - offentlig sektor")).toBe("Administrative entity - Public sector");
  });

  it("gir undefined for ukjente former", () => {
    expect(orgFormEn("XYZ")).toBeUndefined();
    expect(orgFormEn(undefined, "Noe annet")).toBeUndefined();
  });
});

describe("Enhetsregisteret-treff", () => {
  it("tar med koden for organisasjonsformen", () => {
    const hit = mapEnhet(
      {
        organisasjonsnummer: "123456789",
        navn: "TEST AS",
        organisasjonsform: { kode: "AS", beskrivelse: "Aksjeselskap" },
      } as Parameters<typeof mapEnhet>[0],
      false,
    );
    expect(hit.orgFormCode).toBe("AS");
    expect(orgFormEn(hit.orgFormCode, hit.orgForm)).toBe("Limited company");
  });
});
