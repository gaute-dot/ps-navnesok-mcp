import { describe, expect, it } from "vitest";
import {
  assessRisk,
  compareNames,
  domainLabels,
  phoneticKey,
  rankHits,
  scoreHit,
  stripLegalForm,
  type CompanyHit,
  type TrademarkHit,
} from "@navnesok/core";

describe("compareNames", () => {
  it("ser bort fra selskapsform og store/små bokstaver", () => {
    expect(compareNames("Fjellbris", "FJELLBRIS AS").kind).toBe("identical");
  });

  it("fanger lydlike stavemåter", () => {
    expect(compareNames("Fjellbris", "Fjelbriz").kind).toBe("phonetic");
    expect(compareNames("Kafé Nord", "Cafe Nord").kind).toBe("phonetic");
    expect(compareNames("Photon", "Foton").kind).toBe("phonetic");
  });

  it("fanger skrivefeil og nesten like navn", () => {
    const s = compareNames("Equinor", "Equinir");
    expect(s.kind).toBe("similar");
    expect(s.score).toBeGreaterThan(0.6);
  });

  it("fanger navn som inneholder det søkte navnet", () => {
    expect(compareNames("Fjellbris", "Fjellbris Vest AS").kind).toBe("contains");
  });

  it("skiller tydelig ulike navn", () => {
    expect(compareNames("Fjellbris", "Havbølge").kind).toBe("different");
  });

  it("korte navn tåler ingen endringer", () => {
    expect(compareNames("Abc", "Abd").kind).not.toBe("similar");
  });
});

describe("hjelpere", () => {
  it("fjerner selskapsformer på slutten", () => {
    expect(stripLegalForm("Nordlys Holding AS")).toBe("Nordlys Holding");
    expect(stripLegalForm("AS")).toBe("AS");
  });

  it("lager lydnøkler", () => {
    expect(phoneticKey("Kjøkkenhjelp")).toBe(phoneticKey("Kjøkenjelp"));
    expect(phoneticKey("Scheie")).toBe(phoneticKey("Sjeie"));
  });

  it("lager domeneetiketter med og uten æøå", () => {
    expect(domainLabels("Blåbær Kafé AS")).toEqual({ ascii: "blaabaer-kafe", idn: "blåbær-kafé" });
    expect(domainLabels("Fjellbris")).toEqual({ ascii: "fjellbris" });
    expect(domainLabels("Hus & Hage")).toEqual({ ascii: "hus-og-hage" });
  });
});

describe("risiko", () => {
  const tm = (over: Partial<TrademarkHit>): TrademarkHit => ({
    source: "patentstyret",
    id: "patentstyret:1",
    name: "FJELLBRIS",
    active: true,
    classes: [43],
    ...over,
  });
  const co = (over: Partial<CompanyHit>): CompanyHit => ({
    source: "brreg",
    id: "brreg:1",
    name: "FJELLBRIS AS",
    orgnr: "123456789",
    active: true,
    status: "aktiv",
    subunit: false,
    url: "",
    ...over,
  });

  it("identisk aktivt varemerke er høy risiko", () => {
    expect(scoreHit("Fjellbris", tm({})).risk).toBe("high");
  });

  it("utgått varemerke er lav risiko", () => {
    expect(scoreHit("Fjellbris", tm({ active: false, status: "Expired" })).risk).toBe("low");
  });

  it("lignende foretaksnavn er middels risiko", () => {
    expect(scoreHit("Fjellbris", co({ name: "FJELBRIS AS" })).risk).toBe("high"); // lydlikt
    expect(scoreHit("Fjellbriss", co({ name: "FJELLBRES AS" })).risk).toBe("medium");
  });

  it("opptatt .no-domene er middels, andre toppdomener lav", () => {
    const base = { id: "x", domain: "fjellbris.no", tld: "no", status: "taken" as const, method: "rdap" as const };
    const sim = compareNames("a", "a");
    expect(assessRisk({ ...base, source: "norid" }, sim)).toBe("medium");
    expect(assessRisk({ ...base, source: "domains", domain: "fjellbris.com", tld: "com" }, sim)).toBe("low");
  });

  it("sorterer etter risiko og likhet", () => {
    const ranked = rankHits([
      scoreHit("Fjellbris", co({ id: "a", name: "Annet Navn AS" })),
      scoreHit("Fjellbris", tm({ id: "b" })),
      scoreHit("Fjellbris", co({ id: "c", name: "Fjellbris Vest AS" })),
    ]);
    expect(ranked.map((h) => h.id)).toEqual(["b", "c", "a"]);
  });
});
