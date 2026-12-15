import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  assessRisk,
  classRelation,
  compareNames,
  NICE_CLASSES,
  relatedClasses,
  scoreHit,
  type TrademarkHit,
} from "@navnesok/core";
import { checkLimits, McpHub, MemoryStore, suggestClasses, suggestClassesByRules, validateClassRequest } from "@navnesok/engine";
import { findTerm, NICE_TERM_COUNT, rankClasses, searchTerms, wordsMatch } from "@navnesok/mcp-servers";
import { parseNiceText } from "../scripts/build-nice-data";

const FIXTURE = `
              TRETTENDE UTGAVE
              Oppdatert 2026.01.01
  KLASSELISTE OVER VARER OG TJENESTER
Klasse 25
Klær, fottøy, hodeplagg.
                               Forklarende bemerkninger
Klasse 25 omfatter hovedsakelig klær, fottøy og hodeplagg
for mennesker.
Denne klassen omfatter spesielt:
- deler av klær, fottøy og hodeplagg, for eksempel mansjetter,
  lommer
Denne klassen omfatter ikke:
- visse klær og fottøy til spesielle formål (kl. 9)
Klasse 28.
spill og leker; juletrepynt.
                                       Forklarende
                                      bemerkninger
Denne klassen omfatter spesielt:
- spillkort
\fKlasse Basisnummer    Varefortegnelse
     25        250005 t-skjorter
     28        280123 biljardbord*
 9    90873 apparater for testing av brystmelk, andre enn for medisinsk eller
            veterinær bruk
`;

describe("parseNiceText", () => {
  const p = parseNiceText(FIXTURE);
  it("leser utgave, klasser og merknader", () => {
    expect(p.edition).toBe("trettende");
    expect(p.version).toBe("2026.01.01");
    expect(p.classes.map((c) => c.class)).toEqual([25, 28]);
    expect(p.classes[0]).toMatchObject({
      kind: "goods",
      heading: "Klær, fottøy, hodeplagg.",
      note: "Klasse 25 omfatter hovedsakelig klær, fottøy og hodeplagg for mennesker.",
      includes: ["deler av klær, fottøy og hodeplagg, for eksempel mansjetter, lommer"],
      excludes: ["visse klær og fottøy til spesielle formål (kl. 9)"],
    });
    // «Klasse 28.» med punktum, og «Forklarende bemerkninger» delt over to linjer
    expect(p.classes[1]!.heading).toBe("Spill og leker; juletrepynt.");
    expect(p.classes[1]!.includes).toEqual(["spillkort"]);
  });
  it("leser varer og tjenester, også over flere linjer og uten stjerne", () => {
    expect(p.terms).toEqual([
      [25, "250005", "t-skjorter"],
      [28, "280123", "biljardbord"],
      [9, "90873", "apparater for testing av brystmelk, andre enn for medisinsk eller veterinær bruk"],
    ]);
  });
});

describe("klassedataene", () => {
  it("har alle 45 klassene og hele listen", () => {
    expect(NICE_CLASSES).toHaveLength(45);
    expect(NICE_CLASSES.every((c) => c.heading.length > 10 && c.label)).toBe(true);
    expect(NICE_CLASSES[24]).toMatchObject({ class: 25, kind: "goods" });
    expect(NICE_CLASSES[42]).toMatchObject({ class: 43, kind: "services" });
    expect(NICE_TERM_COUNT).toBeGreaterThan(9000);
  });
});

describe("søk i varer og tjenester", () => {
  it("matcher bøyde og sammensatte ord", () => {
    expect(wordsMatch("kaffe", "kaffen")).toBe(true);
    expect(wordsMatch("bakevare", "bakevarer")).toBe(true);
    expect(wordsMatch("veganiskrem", "iskrem")).toBe(true);
    expect(wordsMatch("is", "iskrem")).toBe(false);
    expect(wordsMatch("kaffe", "fremskaffelse")).toBe(false);
    // Første del av et sammensatt ord må være et ord: «servering» er ikke en del av «reservering».
    expect(wordsMatch("servering", "reservering")).toBe(false);
    expect(wordsMatch("servering", "matservering")).toBe(true);
    // Siste del er det lengste ordet fra listen: «hotellreservering» slutter på «reservering».
    expect(wordsMatch("servering", "hotellreservering")).toBe(false);
    expect(wordsMatch("iskrem", "veganiskrem")).toBe(true);
  });
  it("finner offisielle betegnelser", () => {
    expect(searchTerms("iskrem", { limit: 3 })[0]).toMatchObject({ class: 30, term: "iskrem" });
    expect(searchTerms("iskrem", { classes: [21] }).every((t) => t.class === 21)).toBe(true);
  });

  it("finner kafé og restaurant i klasse 43, med aksent, engelsk stavemåte og sammensatte ord", () => {
    for (const q of ["kafé", "café", "kafe", "kafétjenester", "kafédrift", "drift av kafé"])
      expect(searchTerms(q, { classes: [43], limit: 3 }).map((t) => t.term), q).toContain("kafeer");
    expect(searchTerms("restaurant", { classes: [43], limit: 5 }).map((t) => t.term)).toContain("restauranttjenester");
    expect(searchTerms("servering av mat og drikke", { classes: [43] }).map((t) => t.term).join(" ")).not.toMatch(/reservering/);
    expect(findTerm(25, "T-SKJORTER")?.term).toBe("t-skjorter");
    expect(findTerm(25, "magiske sokker")).toBeUndefined();
  });
  it("rangerer klasser ut fra en beskrivelse", () => {
    expect(rankClasses("Klesmerke med t-skjorter og hettegensere")[0]!.class).toBe(25);
    expect(rankClasses("Kafé og bakeri, salg av kaffe og bakevarer")[0]!.class).toBe(30);
  });
});

describe("beslektede klasser", () => {
  it("kjenner vanlige sammenhenger", () => {
    const r9 = relatedClasses(9);
    expect(r9.find((r) => r.class === 42)?.strength).toBe("close");
    expect(r9.find((r) => r.class === 35)?.strength).toBe("weak");
    expect(relatedClasses(42).find((r) => r.class === 9)).toBeDefined();
    expect(relatedClasses(43).some((r) => r.class === 35)).toBe(false);
  });
  it("vurderer klasseforholdet", () => {
    expect(classRelation([25], [25, 18])).toBe("same");
    expect(classRelation([25], [18])).toBe("related");
    expect(classRelation([35], [25])).toBe("weak");
    expect(classRelation([25], [35])).toBe("weak");
    expect(classRelation([25], [36])).toBe("unrelated");
    expect(classRelation([], [25])).toBe("unknown");
    expect(classRelation([25], [])).toBe("unknown");
  });
});

describe("risiko med klasser", () => {
  const mark: TrademarkHit = { source: "patentstyret", id: "tm:1", name: "Fjellbris", active: true, classes: [25] };
  const identical = compareNames("Fjellbris", "Fjellbris");
  const similar = compareNames("Fjellbris", "Fjellbros");
  it("et identisk merke i samme eller beslektet klasse er høy risiko", () => {
    expect(assessRisk(mark, identical, "same")).toBe("high");
    expect(assessRisk(mark, identical, "related")).toBe("high");
    expect(assessRisk(mark, similar, "related")).toBe("medium");
  });
  it("et identisk merke i helt andre klasser er lav risiko", () => {
    expect(assessRisk(mark, identical, "weak")).toBe("medium");
    expect(assessRisk(mark, identical, "unrelated")).toBe("low");
    expect(assessRisk(mark, similar, "unrelated")).toBe("none");
  });
  it("scoreHit bruker brukerens klasser og merker klasseforholdet", () => {
    expect(scoreHit("Fjellbris", mark, "Fjellbris", { niceClasses: [9] })).toMatchObject({ risk: "low", classRelation: "unrelated" });
    expect(scoreHit("Fjellbris", mark, "Fjellbris", { niceClasses: [25] })).toMatchObject({ risk: "high", classRelation: "same" });
    expect(scoreHit("Fjellbris", mark)).toMatchObject({ risk: "high", classRelation: "unknown" });
  });
});

describe("klasseforslag", () => {
  let hub: McpHub;
  beforeAll(async () => {
    hub = await McpHub.create({ builtin: ["nice"] });
  });
  afterAll(async () => {
    await hub.close();
  });

  it("validerer forespørselen", () => {
    expect(() => validateClassRequest({ description: "is" })).toThrow();
    expect(validateClassRequest({ description: "  vi selger   iskrem  " })).toEqual({ description: "vi selger iskrem", ai: true });
  });

  it("regelbasert: klær først, og handel (35) ved salg", () => {
    const r = suggestClassesByRules("Klesmerke med t-skjorter og hettegensere, salg i nettbutikk");
    expect(r.method).toBe("rules");
    expect(r.suggestions[0]).toMatchObject({ class: 25, label: "Klær og fottøy" });
    expect(r.consider.map((c) => c.class)).toContain(35);
  });

  it("MCP-serveren for Nice har verktøyene", () => {
    expect(hub.listTools().map((t) => t.qualifiedName)).toEqual([
      "nice__check_distinctiveness",
      "nice__get_nice_class",
      "nice__list_nice_classes",
      "nice__rank_classes_for_description",
      "nice__search_goods_services",
    ]);
  });

  it("med AI: bare Nice-verktøyene, og betegnelser kontrolleres mot listen", async () => {
    const answer = {
      classes: [
        { class: 30, confidence: "high", reason: "Iskrem er en vare i klasse 30.", terms: ["iskrem", "Iskrem", "magisk iskrem"] },
        { class: 43, confidence: "medium", reason: "Salg fra matbil.", terms: ["kafeteriaer"] },
        { class: 99, confidence: "high", reason: "Finnes ikke", terms: [] },
      ],
      consider: [
        { class: 35, reason: "Nettbutikk." },
        { class: 30, reason: "Allerede foreslått." },
      ],
    };
    const create = vi
      .fn()
      .mockResolvedValueOnce({
        model: "claude-opus-5-5",
        stop_reason: "tool_use",
        content: [{ type: "tool_use", id: "tu_1", name: "nice__search_goods_services", input: { query: "iskrem" } }],
      })
      .mockResolvedValueOnce({ model: "claude-opus-5-5", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(answer) }] });
    const client = { beta: { messages: { create } } } as unknown as Anthropic;

    const r = await suggestClasses({ description: "Vi selger vegansk iskrem fra en matbil" }, { hub, client, aiAvailable: true });
    expect(r.method).toBe("ai");
    expect(r.suggestions.map((s) => s.class)).toEqual([30, 43]);
    expect(r.suggestions[0]!.terms).toEqual(["iskrem"]);
    expect(r.consider).toEqual([{ class: 35, label: "Reklame, forretningstjenester og handel", reason: "Nettbutikk." }]);

    const req = create.mock.calls[0]![0];
    expect(req.tools.every((t: { name: string }) => t.name.startsWith("nice__"))).toBe(true);
    expect(req.output_config.effort).toBe("low");
    // Verktøysvaret fra MCP-serveren sendes tilbake til modellen
    const toolResult = create.mock.calls[1]![0].messages.at(-1).content[0];
    expect(toolResult.content).toContain("iskrem");
  });

  it("faller tilbake til regelbasert forslag når AI feiler", async () => {
    const client = { beta: { messages: { create: vi.fn().mockRejectedValue(new Error("boom")) } } } as unknown as Anthropic;
    const r = await suggestClasses({ description: "Klesmerke med t-skjorter" }, { hub, client, aiAvailable: true });
    expect(r).toMatchObject({ method: "rules", aiError: "Error" });
    expect(r.suggestions[0]!.class).toBe(25);
  });

  it("klasseforslag har egen AI-kvote", async () => {
    const store = new MemoryStore();
    const cfg = { perMinute: 0, aiPerDay: 1, cacheTtlSeconds: 0, salt: "t" };
    expect(await checkLimits(store, cfg, "1.1.1.1", true)).toMatchObject({ ai: true });
    expect(await checkLimits(store, cfg, "1.1.1.1", true)).toMatchObject({ ai: false });
    expect(await checkLimits(store, cfg, "1.1.1.1", true, "cls:")).toMatchObject({ ai: true });
  });
});
