import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { trademarkNotes, type TrademarkHit } from "@navnesok/core";
import { formatNok } from "@navnesok/core/filing";
import { isLang, toLang } from "@navnesok/core/i18n";
import {
  classesText,
  companyStatusLabel,
  disclaimerBeforeSearch,
  disclaimerText,
  labelsFor,
  ruleText,
  statusLabel,
} from "@navnesok/core/labels";
import { classHeading, classLabel, NICE_CLASSES, relatedClasses } from "@navnesok/core/nice";
import { groupHits } from "@navnesok/core/results";
import { NORDIC_REGISTERS } from "@navnesok/core/nordic";
import {
  buildReport,
  cacheKey,
  classCacheKey,
  suggestClassesByRules,
  validateClassRequest,
  validateReport,
  validateRequest,
} from "@navnesok/engine";
import { checkDistinctiveness } from "@navnesok/mcp-servers";
import { preferredLang } from "../apps/web/lib/acceptLanguage";
import { DICT } from "../apps/web/lib/dict";

const NORWEGIAN = /[æøåÆØÅ]|\b(og|ikke|klasse|treff|søknad)\b/;

describe("språkvalg", () => {
  it("kjenner bare nb og en", () => {
    expect(isLang("en")).toBe(true);
    expect(isLang("sv")).toBe(false);
    expect(toLang("en")).toBe("en");
    expect(toLang("xx")).toBe("nb");
  });

  it("velger engelsk bare når nettleseren foretrekker engelsk over norsk", () => {
    expect(preferredLang("en-GB,en;q=0.9")).toBe("en");
    expect(preferredLang("en-US,en;q=0.9,nb;q=0.8")).toBe("en");
    expect(preferredLang("nb-NO,nb;q=0.9,en;q=0.8")).toBe("nb");
    expect(preferredLang("no,en;q=0.5")).toBe("nb");
    expect(preferredLang("nn,en")).toBe("nb");
    expect(preferredLang("de-DE")).toBe("nb");
    expect(preferredLang("")).toBe("nb");
    expect(preferredLang(null)).toBe("nb");
  });
});

describe("ordlistene på nettsiden", () => {
  it("har de samme nøklene på begge språk", () => {
    expect(Object.keys(DICT.en).sort()).toEqual(Object.keys(DICT.nb).sort());
  });

  it("har ingen norske tekster i den engelske ordlisten, utenom de bevisste", () => {
    // Utkastet til varefortegnelsen er på norsk (avgjørelse 0.4), og lenken til norsk side står på norsk.
    const allowed = new Set(["draftLine", "switchTo", "switchToLabel"]);
    for (const [key, value] of Object.entries(DICT.en)) {
      if (allowed.has(key) || typeof value !== "string") continue;
      const text = value.replace(/Brønnøysund|Navnesøk|Patentstyret|Altinn|Norsk/g, "");
      expect(text, key).not.toMatch(/[æøå]/);
    }
  });
});

describe("engelske etiketter og regeltekster", () => {
  it("oversetter etiketter, status og foretaksstatus", () => {
    const L = labelsFor("en");
    expect(L.RISK_LABEL.high).toMatch(/high/i);
    expect(L.MARK_TYPE_LABEL.ord).toBe("Word mark");
    expect(statusLabel("Registered", "en")).toBe("Registered");
    expect(statusLabel("Registered")).toBe("Registrert");
    expect(companyStatusLabel("konkurs", "en")).toBe("Bankrupt");
    expect(labelsFor("nb").MARK_TYPE_LABEL.ord).toBe("Ordmerke");
  });

  it("oversetter likhetsgrunnene fra motoren", () => {
    expect(ruleText("Identisk navn", "en")).toBe("Identical name");
    expect(ruleText("Uttales likt", "en")).toBe("Pronounced the same");
    expect(ruleText("Inneholder det søkte navnet", "en")).toBe("Contains the searched name");
    expect(ruleText("Er en del av det søkte navnet", "en")).toBe("Is part of the searched name");
    expect(ruleText("1 bokstav forskjell", "en")).not.toMatch(NORWEGIAN);
    expect(ruleText("3 bokstaver forskjell", "en")).toMatch(/3/);
    expect(ruleText("Ligner i lyd", "en")).not.toMatch(NORWEGIAN);
    expect(ruleText("Identisk navn", "nb")).toBe("Identisk navn");
  });

  it("skriver «classes» i flertall på engelsk og lar norsk stå", () => {
    expect(classesText([30], "en")).toBe("class 30");
    expect(classesText([30, 43], "en")).toBe("classes 30, 43");
    expect(classesText([30, 43], "en", true)).toBe("Classes 30, 43");
    expect(classesText([30, 43])).toBe("klasse 30, 43");
    expect(classesText([30], "nb", true)).toBe("Klasse 30");
    expect(DICT.en.clashWithClasses([30, 43])).toContain("against classes 30, 43,");
    expect(DICT.en.clashWithClasses([30])).toContain("against class 30,");
    expect(DICT.nb.clashWithClasses([30, 43])).toBe("Varemerker er vurdert mot klasse 30, 43, foretak mot bransjen.");
  });

  it("lar ukjent tekst stå som den er", () => {
    expect(ruleText("Noe helt annet", "en")).toBe("Noe helt annet");
  });

  it("skriver forbeholdet på engelsk", () => {
    expect(disclaimerText(true, "en")).toContain("artificial intelligence (AI)");
    expect(disclaimerText(false, "en")).toContain("fixed rules");
    expect(disclaimerBeforeSearch(true, "en").lead).toMatch(/AI/);
  });

  it("formaterer kroner på engelsk", () => {
    expect(formatNok(5800, "en")).toBe("NOK 5,800");
    expect(formatNok(5800)).toBe("kr 5 800");
  });
});

describe("klasser på engelsk", () => {
  it("har den offisielle WIPO-overskriften for alle 45 klasser", () => {
    for (const c of NICE_CLASSES) {
      const h = classHeading(c.class, "en");
      expect(h, String(c.class)).not.toBe(`Class ${c.class}`);
      expect(h).not.toMatch(/[æøå]/);
      expect(classLabel(c.class, "en")).toBe(h);
    }
    expect(classHeading(30, "en")).toMatch(/^Coffee, tea, cocoa/);
  });

  it("gir engelske grunner for beslektede klasser", () => {
    for (const r of relatedClasses(30, "en")) expect(r.reason).not.toMatch(/[æøå]/);
  });

  it("foreslår ingen klasser etter reglene på engelsk", () => {
    expect(suggestClassesByRules("vegan ice cream from a food truck", "en").suggestions).toEqual([]);
    expect(suggestClassesByRules("kafé som selger kaffe og kaker").suggestions.length).toBeGreaterThan(0);
  });

  it("gir engelske gruppenavn i hele treffisten", () => {
    const hit: Parameters<typeof groupHits>[0][number] = {
      source: "patentstyret",
      id: "tm",
      name: "X",
      active: true,
      classes: [30],
      similarity: { kind: "identical", score: 1, reason: "Identisk navn" },
      risk: "high",
      matchedQuery: "X",
    };
    const nb = groupHits([hit], { classes: [30], onlyActive: false, onlyRelevant: false });
    const en = groupHits([hit], { classes: [30], onlyActive: false, onlyRelevant: false, lang: "en" });
    expect(en[0]!.title).not.toBe(nb[0]!.title);
    expect(en[0]!.title).not.toMatch(/[æøå]/);
  });

  it("har engelsk region og merknad for de nordiske registrene", () => {
    for (const r of NORDIC_REGISTERS) {
      expect(r.regionEn).toBeTruthy();
      expect(r.noteEn).not.toMatch(/[æøå]/);
    }
  });
});

describe("motoren på engelsk", () => {
  it("gir engelske valideringsfeil og tar bare med lang når den er engelsk", () => {
    expect(() => validateRequest({ query: "x", lang: "en" })).toThrow(/at least two characters/);
    expect(() => validateRequest({ query: "x" })).toThrow(/minst to tegn/);
    expect(validateRequest({ query: "Fjellbris", lang: "en" }).lang).toBe("en");
    expect(validateRequest({ query: "Fjellbris", lang: "nb" })).not.toHaveProperty("lang");
    expect(() => validateClassRequest({ description: "x", lang: "en" })).toThrow(/describe/i);
  });

  it("holder norske hurtigbuffernøkler uendret og skiller ut engelske", () => {
    const nb = validateRequest({ query: "Fjellbris" });
    const en = validateRequest({ query: "Fjellbris", lang: "en" });
    expect(cacheKey(nb, true)).not.toBe(cacheKey(en, true));
    expect(cacheKey(nb, true)).toBe(cacheKey(validateRequest({ query: "fjellbris" }), true));
    expect(classCacheKey("kaffe og kaker", true)).toBe(classCacheKey("kaffe og kaker", true, undefined, "nb"));
    expect(classCacheKey("kaffe og kaker", true)).not.toBe(classCacheKey("kaffe og kaker", true, undefined, "en"));
  });

  it("skriver særpregsvurderingen etter reglene på engelsk", () => {
    const a = checkDistinctiveness("Beste Kaffe", [30], "en");
    expect(a.summary).not.toMatch(/[æøå]/);
    for (const f of a.findings) expect(f.explanation).not.toMatch(/[æøå]/);
    expect(checkDistinctiveness("Beste Kaffe", [30]).summary).toMatch(/[a-z]/);
  });

  it("skriver merknadene om varemerket på engelsk", () => {
    const tm: TrademarkHit = { source: "patentstyret", id: "tm", name: "X", active: true, classes: [25], registrationNumber: "1" };
    const notes = trademarkNotes({ ...tm, registrationDate: "2015-01-01" }, new Date("2026-12-12"), "en");
    expect(notes.map((n) => n.kind)).toContain("non_use");
    for (const n of notes) expect(n.text).not.toMatch(/[æøå]/);
  });

  it("lager en gyldig engelsk PDF", async () => {
    const data = validateReport({
      query: "Bergen Kaffe",
      classes: [30],
      terms: { "30": ["kaffe"] },
      overallRisk: "medium",
      hits: [],
    });
    const en = await buildReport(data, new Date("2026-12-12T10:00:00Z"), "en");
    const nb = await buildReport(data, new Date("2026-12-12T10:00:00Z"));
    expect((await PDFDocument.load(en)).getPageCount()).toBeGreaterThanOrEqual(1);
    expect(Buffer.from(en).equals(Buffer.from(nb))).toBe(false);
  });
});
