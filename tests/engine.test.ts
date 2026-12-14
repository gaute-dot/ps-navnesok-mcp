import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { McpHub, MEANING_SYSTEM_PROMPT, meaningRisk, runSearch, validateRequest, type SearchEvent } from "@navnesok/engine";
import { setDnsAvailableForTests } from "@navnesok/mcp-servers";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const NO_MEANINGS = { risk: "none", summary: "Ingen uheldige betydninger funnet.", findings: [] };

/**
 * En Claude-klient der språksjekken (eget kall med egen systemprompt, parallelt med hovedvurderingen)
 * får sitt eget svar, så `create` bare ser hovedvurderingens kall.
 */
function clientWith(create: (req: { system: string }) => unknown, meanings: unknown = NO_MEANINGS): Anthropic {
  const routed = vi.fn(async (req: { system: string }) => {
    if (req.system !== MEANING_SYSTEM_PROMPT) return create(req);
    if (meanings instanceof Error) throw meanings;
    return { model: "claude-opus-5-5", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(meanings) }] };
  });
  return { beta: { messages: { create: routed } } } as unknown as Anthropic;
}

/** Falske registre: Brreg finner ett foretak, Norid sier ledig, IANA har ingen RDAP-servere. */
function fakeRegistries(url: string): Response {
  if (url.includes("data.brreg.no")) {
    const name = new URL(url).searchParams.get("navn") ?? "";
    return json({
      _embedded: { enheter: [{ organisasjonsnummer: "999888777", navn: `${name.toUpperCase()} AS` }] },
      page: { totalElements: 1 },
    });
  }
  if (url.includes("rdap.norid.no")) return new Response("", { status: 404 });
  if (url.includes("data.iana.org")) return json({ services: [] });
  throw new Error(`uventet url ${url}`);
}

let hub: McpHub;
beforeAll(async () => {
  hub = await McpHub.create();
});
afterAll(async () => {
  await hub.close();
});
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (u: string) => fakeRegistries(String(u))));
  vi.stubEnv("PATENTSTYRET_API_KEY", "");
  setDnsAvailableForTests(false);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  setDnsAvailableForTests(undefined);
});

describe("validateRequest", () => {
  it("avviser for korte navn og renser input", () => {
    expect(() => validateRequest({ query: " a " })).toThrow();
    const r = validateRequest({ query: "  Fjellbris ", niceClasses: [43, 99, "35"], sources: ["brreg", "evil"], tlds: ["com", "../x"] });
    expect(r).toMatchObject({ query: "Fjellbris", niceClasses: [43, 35], sources: ["brreg"], tlds: ["com"], ai: true });
  });
});

describe("McpHub", () => {
  it("eksponerer verktøyene fra alle innebygde servere med navnerom", () => {
    const names = hub.listTools().map((t) => t.qualifiedName);
    expect(names).toEqual(
      expect.arrayContaining([
        "brreg__search_companies",
        "patentstyret__search_trademarks",
        "norid__check_no_domains",
        "domains__check_domains",
      ]),
    );
  });
});

describe("runSearch uten AI", () => {
  it("strømmer resultater fra alle kilder og avslutter med done", async () => {
    const events: SearchEvent[] = [];
    await runSearch(validateRequest({ query: "Basisbris" }), (e) => events.push(e), { hub, aiAvailable: false });
    const sources = events.filter((e) => e.type === "source");
    expect(sources.map((e) => e.source).sort()).toEqual(["brreg", "domains", "norid", "patentstyret"]);
    const brreg = sources.find((e) => e.source === "brreg")!;
    // Identisk, aktivt foretaksnavn kan ikke registreres på nytt (foretaksnavneloven)
    expect(brreg.hits[0]).toMatchObject({ name: "BASISBRIS AS", risk: "high", similarity: { kind: "identical" } });
    const pat = sources.find((e) => e.source === "patentstyret")!;
    expect(pat.ok).toBe(false); // mangler nøkkel
    const done = events.at(-1);
    expect(done).toMatchObject({ type: "done", aiUsed: false, overallRisk: "high" });
  });
});

describe("runSearch med AI (Claude-klienten er en stub)", () => {
  it("kjører verktøykall via MCP og returnerer strukturert analyse", async () => {
    const analysis = {
      summary: "Navnet er i bruk som foretaksnavn.",
      relativeRisk: "medium",
      absoluteGrounds: { risk: "low", assessment: "Oppdiktet ord med godt særpreg.", findings: [] },
      conflicts: [
        {
          hitId: "brreg:999888777",
          risk: "medium",
          reason: "Identisk foretaksnavn",
          factors: { visual: "identical", aural: "identical", conceptual: "none", goodsServices: "unknown", earlierMarkStrength: "unknown" },
        },
      ],
      variantsSearched: ["Agentbriz"],
      nextSteps: ["Vurder et annet navn"],
    };
    const create = vi
      .fn()
      .mockResolvedValueOnce({
        model: "claude-opus-5-5",
        stop_reason: "tool_use",
        content: [
          { type: "tool_use", id: "tu_1", name: "brreg__search_companies", input: { name: "Agentbriz" } },
          { type: "tool_use", id: "tu_2", name: "norid__check_no_domains", input: { domains: ["agentlys"] } },
        ],
      })
      .mockResolvedValueOnce({
        model: "claude-opus-5-5",
        stop_reason: "end_turn",
        content: [{ type: "text", text: JSON.stringify(analysis) }],
      });
    const client = clientWith(create);

    const events: SearchEvent[] = [];
    await runSearch(validateRequest({ query: "Agentbris" }), (e) => events.push(e), {
      hub,
      aiAvailable: true,
      client,
    });

    // Variantsøket fra AI-en vises som egne kilderesultater
    const aiSources = events.filter((e) => e.type === "source" && e.via === "ai");
    expect(aiSources.map((e) => (e as { query: string }).query).sort()).toEqual(["Agentbriz", "agentlys"]);
    expect(events.find((e) => e.type === "analysis")).toMatchObject({ analysis: { relativeRisk: "medium" } });
    expect(events.find((e) => e.type === "absolute")).toMatchObject({ via: "rules", assessment: { risk: "low" } });
    expect(events.at(-1)).toMatchObject({
      type: "done",
      aiUsed: true,
      overallRisk: "medium",
      relativeRisk: "medium",
      absoluteRisk: "none",
    });

    // Forespørselen følger oppsettet: riktig modell, verktøy, strukturert output og fallback
    const req = create.mock.calls[0]![0];
    expect(req.model).toBe("claude-opus-5-5");
    expect(req.fallbacks).toBe("default");
    expect(req.output_config.format.type).toBe("json_schema");
    expect(req.tools.map((t: { name: string }) => t.name)).toContain("brreg__search_companies");
    // Begge verktøysvarene sendes tilbake i én melding
    const second = create.mock.calls[1]![0];
    const lastUser = second.messages.at(-1);
    expect(lastUser.content.map((b: { tool_use_id: string }) => b.tool_use_id)).toEqual(["tu_1", "tu_2"]);
  });

  it("faller tilbake til treff uten AI når modellen feiler", async () => {
    const create = vi.fn().mockRejectedValue(new Error("boom"));
    const client = clientWith(create);
    const events: SearchEvent[] = [];
    await runSearch(validateRequest({ query: "Feilbris" }), (e) => events.push(e), { hub, aiAvailable: true, client });
    expect(events.find((e) => e.type === "error")).toMatchObject({ recoverable: true });
    expect(events.at(-1)).toMatchObject({ type: "done", aiUsed: false });
  });
});

describe("SearchSummary", () => {
  it("logger ikke søkeordet og regner manglende nøkkel som oppsett, ikke midlertidig feil", async () => {
    const summary = await runSearch(validateRequest({ query: "Summerbris" }), () => undefined, { hub, aiAvailable: false });
    expect(JSON.stringify(summary)).not.toMatch(/summerbris/i);
    expect(summary.sources.patentstyret).toMatchObject({ failed: 1, errorKinds: ["config"] });
    expect(summary.cacheable).toBe(true);
  });

  it("markerer resultatet som ikke-cachebart når en kilde feiler midlertidig", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => (String(u).includes("brreg") ? new Response("", { status: 503 }) : fakeRegistries(String(u)))));
    const summary = await runSearch(validateRequest({ query: "Nedebris" }), () => undefined, { hub, aiAvailable: false });
    expect(summary.sources.brreg).toMatchObject({ failed: 1, errorKinds: ["transient"] });
    expect(summary.cacheable).toBe(false);
  });

  it("et opptatt domene teller ikke som en eldre rettighet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        const url = String(u);
        if (url.includes("data.brreg.no")) return json({ _embedded: { enheter: [] }, page: { totalElements: 0 } });
        if (url.includes("rdap.norid.no")) return json({ objectClassName: "domain", ldhName: "x.no" });
        return fakeRegistries(url);
      }),
    );
    const summary = await runSearch(validateRequest({ query: "Domenebris", sources: ["brreg", "norid"] }), () => undefined, {
      hub,
      aiAvailable: false,
    });
    expect(summary.relativeRisk).toBe("none");
  });

  it("summerer tokenbruk fra AI-runder", async () => {
    const create = vi.fn().mockResolvedValueOnce({
      model: "claude-opus-5-5",
      stop_reason: "end_turn",
      usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 800, cache_creation_input_tokens: 0 },
      content: [
        {
          type: "text",
          text: JSON.stringify({
            summary: "s",
            relativeRisk: "low",
            absoluteGrounds: { risk: "low", assessment: "a", findings: [] },
            conflicts: [],
            variantsSearched: [],
            nextSteps: [],
          }),
        },
      ],
    });
    const client = clientWith(create);
    const summary = await runSearch(validateRequest({ query: "Tokenbris" }), () => undefined, { hub, aiAvailable: true, client });
    // To runder: hovedvurderingen og språksjekken (uten tokenbruk i stubben).
    expect(summary.usage).toMatchObject({ turns: 2, inputTokens: 1000, outputTokens: 200, cacheReadTokens: 800 });
    expect(summary).toMatchObject({ aiUsed: true, aiError: undefined });
  });
});

describe("språksjekken", () => {
  const analysis = {
    summary: "s",
    relativeRisk: "low",
    absoluteGrounds: { risk: "low", assessment: "a", findings: [] },
    conflicts: [],
    variantsSearched: [],
    nextSteps: [],
  };
  const main = vi.fn(async () => ({ model: "claude-opus-5-5", stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(analysis) }] }));

  it("sender et eget event og påvirker ikke samlet risiko", async () => {
    const meanings = {
      risk: "low",
      summary: "Betyr noe grovt på ett språk.",
      findings: [{ language: "sv", form: "Testbris", meaning: "et grovt ord", category: "vulgar", severity: "high", confidence: "high" }],
    };
    const events: SearchEvent[] = [];
    const summary = await runSearch(validateRequest({ query: "Testbris" }), (e) => events.push(e), {
      hub,
      aiAvailable: true,
      client: clientWith(main, meanings),
    });
    const m = events.find((e) => e.type === "meanings");
    // Risikoen regnes ut av funnene, ikke tatt fra modellen.
    expect(m).toMatchObject({ meanings: { risk: "high", findings: [{ language: "sv" }] } });
    expect(events.findIndex((e) => e.type === "meanings")).toBeLessThan(events.findIndex((e) => e.type === "done"));
    expect(events.at(-1)).toMatchObject({ type: "done", overallRisk: "low" });
    expect(summary.cacheable).toBe(true);
  });

  it("viser resten når språksjekken feiler, og cacher ikke resultatet", async () => {
    const events: SearchEvent[] = [];
    const summary = await runSearch(validateRequest({ query: "Feilsjekk" }), (e) => events.push(e), {
      hub,
      aiAvailable: true,
      client: clientWith(main, new Error("boom")),
    });
    expect(events.find((e) => e.type === "meanings")).toEqual({ type: "meanings" });
    expect(events.find((e) => e.type === "analysis")).toBeTruthy();
    expect(summary).toMatchObject({ aiUsed: true, cacheable: false });
  });

  it("kjøres ikke uten AI", async () => {
    const events: SearchEvent[] = [];
    await runSearch(validateRequest({ query: "Utenai" }), (e) => events.push(e), { hub, aiAvailable: false });
    expect(events.some((e) => e.type === "meanings")).toBe(false);
  });

  it("setter usikre funn ett nivå ned", () => {
    const f = (severity: "high" | "medium" | "low", confidence: "high" | "medium" | "low") =>
      ({ language: "en", form: "x", meaning: "y", category: "slang", severity, confidence }) as const;
    expect(meaningRisk({ findings: [] })).toBe("none");
    expect(meaningRisk({ findings: [f("high", "high")] })).toBe("high");
    expect(meaningRisk({ findings: [f("high", "low")] })).toBe("medium");
    expect(meaningRisk({ findings: [f("medium", "low"), f("low", "high")] })).toBe("low");
  });
});
