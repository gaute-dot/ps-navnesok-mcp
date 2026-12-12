import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractJson,
  isModelName,
  modelLabel,
  providerConfig,
  ProviderHttpError,
  type McpHub,
} from "@navnesok/engine";
import { runToolLoop, type ToolLoopParams } from "../packages/engine/src/toolLoop";
import { emptyUsage } from "../packages/engine/src/agent";
import { aiRun, cleanAi } from "@/lib/settings";

const env = (vars: Record<string, string>) => vars as NodeJS.ProcessEnv;

describe("leverandører", () => {
  it("er satt opp bare med nøkkel, og aldri når AI er slått av", () => {
    expect(providerConfig("openai", env({}))).toBeUndefined();
    expect(providerConfig("openai", env({ OPENAI_API_KEY: "k" }))).toEqual({
      id: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "k",
    });
    expect(providerConfig("openai", env({ OPENAI_API_KEY: "k", NAVNESOK_DISABLE_AI: "1" }))).toBeUndefined();
    expect(providerConfig("anthropic", env({ ANTHROPIC_API_KEY: "k" }))?.id).toBe("anthropic");
  });
  it("godtar bare http(s)-adresser uten brukernavn for lokale modeller", () => {
    expect(providerConfig("local", env({ LOCAL_AI_BASE_URL: "http://localhost:11434/v1/" }))).toEqual({
      id: "local",
      baseUrl: "http://localhost:11434/v1",
      apiKey: undefined,
    });
    expect(providerConfig("local", env({ LOCAL_AI_BASE_URL: "file:///etc/passwd" }))).toBeUndefined();
    expect(providerConfig("local", env({ LOCAL_AI_BASE_URL: "http://a:b@host/v1" }))).toBeUndefined();
    expect(providerConfig("local", env({}))).toBeUndefined();
  });
  it("kjenner igjen gyldige modellnavn", () => {
    for (const ok of ["gpt-5.1", "llama3.3:70b", "qwen/qwen3-32b", "mistral-large-latest"]) expect(isModelName(ok)).toBe(true);
    for (const bad of ["", " gpt", "a b", "../x", "x".repeat(101), 5]) expect(isModelName(bad)).toBe(false);
    expect(modelLabel({ provider: "anthropic", model: "claude-opus-5-5" })).toBe("claude-opus-5-5");
    expect(modelLabel({ provider: "groq", model: "llama" })).toBe("groq:llama");
  });
  it("lagrer leverandør og modell sammen, og forkaster ugyldige valg", () => {
    expect(cleanAi({ searchProvider: "local", searchModel: "llama3.3:70b", classProvider: "openai", classModel: "a b" })).toEqual({
      searchProvider: "local",
      searchModel: "llama3.3:70b",
    });
    expect(cleanAi({ searchProvider: "anthropic", searchModel: "gpt-5" })).toBeUndefined();
    expect(cleanAi({ searchProvider: "ukjent", searchModel: "x" })).toBeUndefined();
    expect(cleanAi({ classProvider: "anthropic", classModel: "claude-haiku-5-5" })).toEqual({ classModel: "claude-haiku-5-5" });
  });
  it("slår av AI når valgt leverandør ikke er satt opp", () => {
    expect(aiRun({ provider: "groq", model: "llama" }, env({})).aiAvailable).toBe(false);
    const run = aiRun({ provider: "groq", model: "llama" }, env({ GROQ_API_KEY: "k" }));
    expect(run).toMatchObject({ aiAvailable: true, model: "llama", label: "groq:llama" });
  });
});

describe("JSON fra modellsvar", () => {
  it("tåler tankeblokker, kodeblokker og tekst rundt", () => {
    expect(extractJson('<think>{"nei":1}</think>Her er svaret:\n```json\n{"ja": 2}\n```')).toEqual({ ja: 2 });
    expect(extractJson("ingen json")).toBeUndefined();
    expect(extractJson("{ødelagt")).toBeUndefined();
  });
});

describe("OpenAI-kompatibel tool-use-løkke", () => {
  afterEach(() => vi.unstubAllGlobals());

  const calls: { name: string; input: Record<string, unknown> }[] = [];
  const hub = {
    listTools: () => [{ qualifiedName: "nice__search", serverId: "nice", description: "Søk", inputSchema: { type: "object", properties: {} } }],
    callQualified: async (name: string, input: Record<string, unknown>) => {
      calls.push({ name, input });
      return { ok: true, text: "klasse 30" };
    },
  } as unknown as McpHub;

  const params = (extra: Partial<ToolLoopParams<{ ok: boolean }>> = {}): ToolLoopParams<{ ok: boolean }> => ({
    hub,
    system: "sys",
    userMessage: "hei",
    schema: { type: "object" },
    parse: (v) => {
      if (!v || typeof v !== "object" || typeof (v as { ok?: unknown }).ok !== "boolean") throw new Error("mangler ok");
      return v as { ok: boolean };
    },
    usage: emptyUsage(),
    opts: { model: "llama", provider: { id: "local", baseUrl: "http://ai.test/v1", apiKey: "hemmelig" } },
    ...extra,
  });

  const reply = (message: Record<string, unknown>, finish = "stop") =>
    new Response(JSON.stringify({ model: "llama-served", choices: [{ message, finish_reason: finish }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));

  it("kjører verktøy, sender svaret tilbake og tolker det endelige JSON-svaret", async () => {
    calls.length = 0;
    const bodies: Record<string, unknown>[] = [];
    const headers: Headers[] = [];
    const answers = [
      reply({ content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "nice__search", arguments: '{"q":"kaffe"}' } }] }, "tool_calls"),
      reply({ content: '<think>hmm</think>{"ok": true}' }),
    ];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      expect(url).toBe("http://ai.test/v1/chat/completions");
      bodies.push(JSON.parse(String(init.body)));
      headers.push(new Headers(init.headers));
      return answers.shift()!;
    });
    const p = params();
    const out = await runToolLoop(p);
    expect(out).toEqual({ value: { ok: true }, model: "llama-served" });
    expect(calls).toEqual([{ name: "nice__search", input: { q: "kaffe" } }]);
    expect(headers[0]!.get("authorization")).toBe("Bearer hemmelig");
    const second = bodies[1]!.messages as { role: string; content: string; tool_call_id?: string }[];
    expect(second.at(-1)).toEqual({ role: "tool", tool_call_id: "c1", content: "klasse 30" });
    expect(p.usage).toMatchObject({ turns: 2, inputTokens: 20, outputTokens: 10, toolCalls: 1 });
  });

  it("gir modellen ett nytt forsøk når svaret ikke følger skjemaet", async () => {
    const answers = [reply({ content: "Beklager, her er det:" }), reply({ content: '{"ok": false}' })];
    let last: { messages: { role: string; content: string }[] } | undefined;
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      last = JSON.parse(String(init.body));
      return answers.shift()!;
    });
    expect((await runToolLoop(params())).value).toEqual({ ok: false });
    expect(last!.messages.at(-1)!.content).toContain("ikke et JSON-objekt");
  });

  it("gir opp etter ett mislykket nytt forsøk", async () => {
    vi.stubGlobal("fetch", async () => reply({ content: "nei" }));
    await expect(runToolLoop(params())).rejects.toThrow("forventet format");
  });

  it("kaster ProviderHttpError uten svarteksten", async () => {
    vi.stubGlobal("fetch", async () => new Response("konto 1234 er sperret", { status: 401 }));
    const err = await runToolLoop(params()).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderHttpError);
    expect(err.status).toBe(401);
    expect(String(err.message)).not.toContain("1234");
  });

  it("holder grensen for verktøykall per runde og gir svar uten verktøy i siste runde", async () => {
    calls.length = 0;
    const many = Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, type: "function", function: { name: "nice__search", arguments: "{}" } }));
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      bodies.push(body);
      return body.tools ? reply({ content: null, tool_calls: many }, "tool_calls") : reply({ content: '{"ok":true}' });
    });
    const p = params({ maxToolCallsPerTurn: 2, defaultMaxTurns: 2 });
    expect((await runToolLoop(p)).value).toEqual({ ok: true });
    expect(calls.length).toBe(2);
    expect(p.usage.toolCallsRefused).toBe(3);
    expect(bodies[1]!.tools).toBeUndefined();
  });

  it("behandler avkortet svar som feil", async () => {
    vi.stubGlobal("fetch", async () => reply({ content: '{"ok":' }, "length"));
    await expect(runToolLoop(params())).rejects.toThrow("avkortet");
  });
});

describe("admin: modelliste", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("finnes ikke uten adminpassord og krever innlogging", async () => {
    const { GET } = await import("@/app/api/admin/models/route");
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect((await GET(new Request("http://x/api/admin/models?provider=openai"))).status).toBe(404);
    vi.stubEnv("ADMIN_PASSWORD", "riktig-hemmelig-passord");
    expect((await GET(new Request("http://x/api/admin/models?provider=openai"))).status).toBe(401);
  });
});
