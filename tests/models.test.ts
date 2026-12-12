import { afterEach, describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { cacheKey, classCacheKey, CLAUDE_MODELS, emptyUsage, McpHub, supportsServerFallback } from "@navnesok/engine";
import { runToolLoop } from "../packages/engine/src/toolLoop";
import { cleanAi, parseSettings, resolveModels } from "@/lib/settings";

const final = { model: "m", stop_reason: "end_turn", content: [{ type: "text", text: '{"ok":true}' }] };

async function requestFor(model: string) {
  const hub = await McpHub.create({ builtin: [] });
  const create = vi.fn().mockResolvedValue(final);
  await runToolLoop({
    hub,
    system: "s",
    userMessage: "u",
    schema: { type: "object" },
    parse: (v) => v,
    usage: emptyUsage(),
    opts: { model, client: { beta: { messages: { create } } } as unknown as Anthropic },
  });
  return create.mock.calls[0]![0] as Record<string, unknown>;
}

describe("modellvalg", () => {
  it("bruker modellen som er valgt", async () => {
    expect((await requestFor("claude-sonnet-5-5")).model).toBe("claude-sonnet-5-5");
  });
  it("sender serverside-fallback bare til modeller som støtter det", async () => {
    const opus = await requestFor("claude-opus-5-5");
    expect(opus.fallbacks).toBe("default");
    expect(opus.betas).toEqual(["server-side-fallback-2026-07-01"]);
    const haiku = await requestFor("claude-haiku-5-5");
    expect(haiku.fallbacks).toBeUndefined();
    expect(haiku.betas).toBeUndefined();
    expect(supportsServerFallback("claude-haiku-9")).toBe(false);
    expect(supportsServerFallback("claude-opus-9")).toBe(true);
  });
  it("har Opus 5.5 som standard og bare kjente modeller i listen", () => {
    expect(CLAUDE_MODELS.map((m) => m.id)).toEqual(["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"]);
  });
});

describe("cachenøkler med modell", () => {
  const req = { query: "Fjellbris" };
  it("skiller AI-svar fra ulike modeller", () => {
    expect(cacheKey(req, true, "claude-opus-5-5")).not.toBe(cacheKey(req, true, "claude-haiku-5-5"));
    expect(classCacheKey("kafé med kaffe", true, "a")).not.toBe(classCacheKey("kafé med kaffe", true, "b"));
  });
  it("lar regelbaserte svar være like uansett modell", () => {
    expect(cacheKey(req, false, "claude-opus-5-5")).toBe(cacheKey(req, false, "claude-haiku-5-5"));
    expect(cacheKey(req, false, "x")).toBe(cacheKey(req, false));
  });
});

describe("modellinnstillinger", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("godtar bare kjente Claude-modeller", () => {
    expect(cleanAi({ searchModel: "claude-sonnet-5-5", classModel: "gpt-9" })).toEqual({ searchModel: "claude-sonnet-5-5" });
    expect(cleanAi({ searchModel: "ukjent" })).toBeUndefined();
    expect(parseSettings(JSON.stringify({ colors: {}, ai: { classModel: "claude-haiku-5-5" } })).ai).toEqual({
      classModel: "claude-haiku-5-5",
    });
  });
  it("bruker adminvalg, så NAVNESOK_MODEL, så standard", () => {
    const env = { NAVNESOK_MODEL: "claude-sonnet-5-5" } as NodeJS.ProcessEnv;
    const claude = (model: string) => ({ provider: "anthropic", model });
    expect(resolveModels({ colors: {} }, {} as NodeJS.ProcessEnv)).toEqual({ search: claude("claude-opus-5-5"), classes: claude("claude-opus-5-5") });
    expect(resolveModels({ colors: {} }, env)).toEqual({ search: claude("claude-sonnet-5-5"), classes: claude("claude-sonnet-5-5") });
    expect(resolveModels({ colors: {}, ai: { classModel: "claude-haiku-5-5" } }, env)).toEqual({
      search: claude("claude-sonnet-5-5"),
      classes: claude("claude-haiku-5-5"),
    });
    expect(resolveModels({ colors: {}, ai: { searchProvider: "local", searchModel: "llama3.3:70b" } }, env).search).toEqual({
      provider: "local",
      model: "llama3.3:70b",
    });
  });
});

describe("admin: modellvalg", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("lagrer modellvalget uten å endre fargene", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "riktig-hemmelig-passord");
    const { POST } = await import("@/app/api/admin/login/route");
    const headers = { origin: "http://x", host: "x", "x-real-ip": "198.51.100.200", "content-type": "application/json" };
    const login = await POST(new Request("http://x/api/admin/login", { method: "POST", headers, body: JSON.stringify({ password: "riktig-hemmelig-passord" }) }));
    const cookie = login.headers.get("set-cookie")!.split(";")[0]!;
    const { PUT } = await import("@/app/api/admin/settings/route");
    const put = (body: unknown) => PUT(new Request("http://x/api/admin/settings", { method: "PUT", headers: { ...headers, cookie }, body: JSON.stringify(body) }));

    await put({ colors: { "ps-bg": "#ffffff" } });
    const res = await put({ ai: { searchModel: "claude-sonnet-5-5", classModel: "finnes-ikke" } });
    const body = await res.json();
    expect(body.settings.colors).toEqual({ "ps-bg": "#ffffff" });
    expect(body.settings.ai).toEqual({ searchModel: "claude-sonnet-5-5" });
    expect(body.ai.inUse.search.label).toBe("claude-sonnet-5-5");
    expect(body.ai.models.length).toBe(4);

    const cleared = await (await put({ ai: {}, colors: {} })).json();
    expect(cleared.settings.ai).toBeUndefined();
  });
});
