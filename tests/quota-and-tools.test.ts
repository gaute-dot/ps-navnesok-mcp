import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TOOL_CALLS_PER_TURN,
  MemoryStore,
  McpHub,
  cacheKey,
  checkRate,
  classCacheKey,
  emptyUsage,
  guardConfigFromEnv,
  runSearch,
  runToolLoop,
  takeAiQuota,
  validateRequest,
  type SearchEvent,
} from "@navnesok/engine";
import { setDnsAvailableForTests } from "@navnesok/mcp-servers";
import { getStore } from "@/lib/store";
import { POST as searchPOST } from "@/app/api/search/route";
import { POST as classesPOST } from "@/app/api/classes/route";
import { resolveModels } from "@/lib/settings";

const cfg = { perMinute: 2, aiPerDay: 1, cacheTtlSeconds: 60, salt: "s" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("guard: minuttgrense og AI-kvote er adskilt", () => {
  it("checkRate bruker ikke AI-kvoten", async () => {
    const s = new MemoryStore();
    expect((await checkRate(s, cfg, "ip")).allowed).toBe(true);
    expect((await checkRate(s, cfg, "ip")).allowed).toBe(true);
    expect((await checkRate(s, cfg, "ip")).allowed).toBe(false);
    expect(await takeAiQuota(s, cfg, "ip")).toEqual({ ai: true });
    expect(await takeAiQuota(s, cfg, "ip")).toEqual({ ai: false, aiDeniedReason: "ip_quota" });
  });
  it("kvotene for ulike funksjoner er adskilt", async () => {
    const s = new MemoryStore();
    expect(await takeAiQuota(s, cfg, "ip")).toEqual({ ai: true });
    expect(await takeAiQuota(s, cfg, "ip", "cls:")).toEqual({ ai: true });
  });
});

describe("F6: svar fra cachen bruker ikke AI-kvoten", () => {
  const env = () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("AI_SEARCHES_PER_IP_PER_DAY", "1");
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "100");
    vi.stubEnv("SEARCH_CACHE_TTL_SECONDS", "60");
    vi.stubEnv("RATE_LIMIT_SALT", "test");
  };
  const post = (url: string, body: unknown, ip: string) =>
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": ip },
      body: JSON.stringify(body),
    });

  it("søk: to cachetreff etter hverandre, og kvoten er fortsatt urørt", async () => {
    env();
    const req = validateRequest({ query: "Cachebris", ai: true });
    const done: SearchEvent = { type: "done", overallRisk: "none", relativeRisk: "none", absoluteRisk: "none", aiUsed: true, durationMs: 1 };
    await getStore().set(cacheKey(req, true, resolveModels({ colors: {} }).search.model), JSON.stringify([done]), 60);

    for (let i = 0; i < 2; i++) {
      const res = await searchPOST(post("http://x/api/search", { query: "Cachebris" }, "10.0.0.1"));
      expect(res.headers.get("X-Navnesok-Cache")).toBe("hit");
      const events = (await res.text()).trim().split("\n").map((l: string) => JSON.parse(l) as SearchEvent);
      expect(events.at(-1)).toMatchObject({ type: "done", cached: true, aiUsed: true });
    }
    // Kvoten på 1 er ikke brukt: første AI-kall i dag er fortsatt tillatt.
    expect(await takeAiQuota(getStore(), guardConfigFromEnv(), "10.0.0.1")).toEqual({ ai: true });
  });

  it("klasseforslag: cachetreff bruker ikke kvoten", async () => {
    env();
    const description = "Kafé som selger kaffe og bakevarer";
    await getStore().set(classCacheKey(description, true, resolveModels({ colors: {} }).classes.model), JSON.stringify({ method: "ai", suggestions: [], consider: [] }), 60);
    const res = await classesPOST(post("http://x/api/classes", { description }, "10.0.0.2"));
    expect(res.headers.get("X-Navnesok-Cache")).toBe("hit");
    expect(await takeAiQuota(getStore(), guardConfigFromEnv(), "10.0.0.2", "cls:")).toEqual({ ai: true });
  });

  it("minuttgrensen gjelder også cachetreff", async () => {
    env();
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "1");
    const ip = "10.0.0.3";
    await searchPOST(post("http://x/api/search", { query: "Cachebris" }, ip));
    const res = await searchPOST(post("http://x/api/search", { query: "Cachebris" }, ip));
    expect(res.status).toBe(429);
  });
});

describe("F7: grenser for verktøykall", () => {
  let hub: McpHub;
  beforeAll(async () => {
    hub = await McpHub.create({ builtin: ["nice"] });
  });
  afterAll(async () => {
    await hub.close();
  });

  const toolTurn = (n: number, offset = 0) => ({
    model: "m",
    stop_reason: "tool_use",
    content: Array.from({ length: n }, (_, i) => ({
      type: "tool_use",
      id: `tu_${offset + i}`,
      name: "nice__get_nice_class",
      input: { class: ((offset + i) % 45) + 1 },
    })),
  });
  const final = { model: "m", stop_reason: "end_turn", content: [{ type: "text", text: '{"ok":true}' }] };

  it("kjører maks 8 kall per runde; resten får et feilsvar", async () => {
    const create = vi.fn().mockResolvedValueOnce(toolTurn(12)).mockResolvedValueOnce(final);
    const spy = vi.spyOn(hub, "callQualified");
    const usage = emptyUsage();
    await runToolLoop({
      hub,
      system: "s",
      userMessage: "u",
      schema: { type: "object" },
      parse: (v) => v,
      usage,
      opts: { client: { beta: { messages: { create } } } as unknown as Anthropic },
    });
    expect(spy).toHaveBeenCalledTimes(DEFAULT_TOOL_CALLS_PER_TURN);
    const results = create.mock.calls[1]![0].messages.at(-1).content as { tool_use_id: string; is_error?: boolean; content: string }[];
    expect(results).toHaveLength(12);
    expect(results.filter((r) => r.is_error)).toHaveLength(4);
    expect(results.at(-1)!.content).toMatch(/Ikke kjørt: maks 8/);
    expect(usage.toolCalls).toBe(8);
    expect(usage.toolCallsRefused).toBe(4);
    spy.mockRestore();
  });

  it("stopper ved grensen for hele søket", async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce(toolTurn(4))
      .mockResolvedValueOnce(toolTurn(4, 4))
      .mockResolvedValueOnce(final);
    const spy = vi.spyOn(hub, "callQualified");
    await runToolLoop({
      hub,
      system: "s",
      userMessage: "u",
      schema: { type: "object" },
      parse: (v) => v,
      usage: emptyUsage(),
      maxToolCalls: 6,
      opts: { client: { beta: { messages: { create } } } as unknown as Anthropic },
    });
    expect(spy).toHaveBeenCalledTimes(6);
    const second = create.mock.calls[2]![0].messages.at(-1).content as { is_error?: boolean; content: string }[];
    expect(second.filter((r) => r.is_error)).toHaveLength(2);
    expect(second.at(-1)!.content).toMatch(/grensen på 6 verktøykall/);
    spy.mockRestore();
  });
});

describe("F8: rå AI-feiltekst vises ikke", () => {
  it("brukeren får en fast tekst, ikke feilmeldingen fra API-et", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        const url = String(u);
        if (url.includes("data.brreg.no")) return Response.json({ _embedded: { enheter: [] }, page: { totalElements: 0 } });
        if (url.includes("rdap.norid.no")) return new Response("", { status: 404 });
        return Response.json({ services: [] });
      }),
    );
    vi.stubEnv("PATENTSTYRET_API_KEY", "");
    setDnsAvailableForTests(false);
    const hub = await McpHub.create();
    const create = vi.fn().mockRejectedValue(new Error("request_id=req_123 internal detail https://api.example/secret"));
    const events: SearchEvent[] = [];
    const summary = await runSearch(validateRequest({ query: "Feilbris" }), (e) => events.push(e), {
      hub,
      aiAvailable: true,
      client: { beta: { messages: { create } } } as unknown as Anthropic,
    });
    await hub.close();
    setDnsAvailableForTests(undefined);
    const err = events.find((e) => e.type === "error" && e.message.includes("utvidede")) as { message: string };
    expect(err.message).toBe("Den utvidede vurderingen kunne ikke fullføres. Viser regelbasert vurdering.");
    // Teksten brukeren ser, nevner ikke AI.
    expect(events.filter((e) => e.type === "error" || e.type === "status").map((e) => JSON.stringify(e)).join(" ")).not.toMatch(/\bAI\b/);
    expect(JSON.stringify(events)).not.toMatch(/req_123|secret/);
    expect(summary.aiError).toBe("Error");
  });
});
