import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { MEANING_LANGS, meaningLabels, meaningLangList, meaningLangName } from "@navnesok/core/labels";
import { buildReport, cacheableEvents, MEANING_SYSTEM_PROMPT, validateReport, type SearchEvent } from "@navnesok/engine";
import { DICT } from "../apps/web/lib/dict";

describe("språksjekken: etiketter", () => {
  it("har navn på begge språk for alle 15 språkene", () => {
    expect(MEANING_LANGS).toHaveLength(15);
    for (const c of MEANING_LANGS) {
      expect(meaningLangName(c, "nb")).toMatch(/^[a-zæøå]+$/);
      expect(meaningLangName(c, "en")).toMatch(/^[A-Z][a-z]+$/);
    }
    expect(meaningLangName("ja", "nb", true)).toBe("Japansk");
    expect(meaningLangList("nb")).toMatch(/^norsk, svensk, .* og japansk$/);
    expect(meaningLangList("en")).toMatch(/^Norwegian, Swedish, .* and Japanese$/);
  });

  it("har samme nøkler i etikettene på begge språk", () => {
    const nb = meaningLabels("nb");
    const en = meaningLabels("en");
    for (const k of ["category", "risk", "confidence"] as const) expect(Object.keys(en[k]).sort()).toEqual(Object.keys(nb[k]).sort());
  });

  it("sier hvor mange språk som sjekkes, i samsvar med listen", () => {
    expect(DICT.nb.meaningsChecking).toContain(String(MEANING_LANGS.length));
    expect(DICT.en.meaningsChecking).toContain(String(MEANING_LANGS.length));
  });

  it("gir modellen alle språkkodene og ber om latinske bokstaver", () => {
    for (const c of MEANING_LANGS) expect(MEANING_SYSTEM_PROMPT).toContain(c);
    expect(MEANING_SYSTEM_PROMPT).toMatch(/latinske bokstaver/);
  });

  it("caches sammen med resten av resultatet", () => {
    const events = [{ type: "meanings" }, { type: "tool", tool: "x", input: {} }] as SearchEvent[];
    expect(cacheableEvents(events).map((e) => e.type)).toEqual(["meanings"]);
  });
});

describe("språksjekken i PDF-en", () => {
  const base = { query: "Testnavn", classes: [30], overallRisk: "low", hits: [] };
  const meanings = {
    risk: "medium",
    summary: "Ett funn.",
    findings: [{ language: "ja", form: "shi", meaning: "kan minne om ordet for død", category: "unlucky", severity: "medium", confidence: "high" }],
  };

  it("tar med språksjekken og lager en gyldig PDF på begge språk", async () => {
    const data = validateReport({ ...base, meanings });
    expect(data.meanings?.findings[0]?.language).toBe("ja");
    for (const lang of ["nb", "en"] as const) {
      const bytes = await buildReport(data, new Date("2026-12-14T10:00:00Z"), lang);
      expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
    }
  });

  it("dropper en ugyldig språksjekk i stedet for å avvise rapporten", () => {
    const data = validateReport({ ...base, meanings: { risk: "x", findings: "nei" } });
    expect(data.meanings).toBeUndefined();
    expect(validateReport(base).meanings).toBeUndefined();
  });
});
