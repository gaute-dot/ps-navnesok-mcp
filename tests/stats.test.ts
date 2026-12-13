import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateCostUsd, MemoryStore, UpstashStore } from "@navnesok/engine";
import { osloDate, readStats, recordStats, statFields } from "@/lib/stats";

const usage = { turns: 3, toolCalls: 4, inputTokens: 100_000, outputTokens: 10_000, cacheReadTokens: 50_000, cacheCreationTokens: 0 };

describe("bruksstatistikk", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("teller hendelsen og tokens per modell, uten søkeord", () => {
    const f = statFields({ event: "search", outcome: "ok", aiUsed: true, queryLength: 9, usage }, "claude-opus-5-5");
    expect(f).toEqual({
      "search.ok": 1,
      "search.ext": 1,
      "runs|claude-opus-5-5": 1,
      "in|claude-opus-5-5": 100_000,
      "out|claude-opus-5-5": 10_000,
      "cr|claude-opus-5-5": 50_000,
    });
    expect(statFields({ event: "search", outcome: "cached" }, "claude-opus-5-5")).toEqual({ "search.cached": 1 });
  });

  it("regner kostnad bare for kjente Claude-modeller", () => {
    // 0,1 M inn × 4 + 0,01 M ut × 20 + 0,05 M fra cache × 0,2 = 0,4 + 0,2 + 0,01
    expect(estimateCostUsd("claude-opus-5-5", { input: 100_000, output: 10_000, cacheRead: 50_000, cacheWrite: 0 })).toBeCloseTo(0.61);
    expect(estimateCostUsd("local:llama3", { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 })).toBeUndefined();
  });

  it("bruker norsk dato", () => {
    expect(osloDate(new Date("2026-12-12T23:30:00Z"))).toBe("2026-12-13");
  });

  it("summerer per dag og per modell", async () => {
    const store = new MemoryStore();
    const now = new Date("2026-12-13T10:00:00Z");
    const yesterday = new Date("2026-12-12T10:00:00Z");
    await recordStats(store, { event: "search", outcome: "ok", aiUsed: true, usage }, "claude-opus-5-5", now);
    await recordStats(store, { event: "search", outcome: "cached" }, "claude-opus-5-5", now);
    await recordStats(store, { event: "search", outcome: "ok", aiDenied: "ip_quota" }, "claude-opus-5-5", now);
    await recordStats(store, { event: "classes", outcome: "ok", aiUsed: true, usage }, "local:llama3", now);
    await recordStats(store, { event: "report", outcome: "ok" }, undefined, yesterday);
    await recordStats(store, { event: "search", outcome: "rate_limited" }, undefined, yesterday);

    const s = await readStats(store, 7, now);
    expect(s.days).toHaveLength(7);
    const today = s.days.at(-1)!;
    expect(today).toMatchObject({ date: "2026-12-13", searches: 3, cached: 1, extended: 1, quotaDenied: 1, classes: 1, classesExtended: 1 });
    expect(today.costUsd).toBeCloseTo(0.61);
    expect(s.days.at(-2)).toMatchObject({ date: "2026-12-12", reports: 1, rateLimited: 1, searches: 0 });
    expect(s.models.map((m) => [m.model, m.runs, m.costUsd === undefined])).toEqual([
      ["claude-opus-5-5", 1, false],
      ["local:llama3", 1, true],
    ]);
  });

  it("Upstash: HINCRBY + EXPIRE, og HGETALL tolkes fra flat liste", async () => {
    const calls: unknown[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as unknown[][];
      calls.push(body);
      if (body[0]![0] === "HGETALL") return new Response(JSON.stringify([{ result: ["search.ok", "3", "in|m", "10"] }, { result: [] }]));
      return new Response(JSON.stringify(body.map(() => ({ result: 1 }))));
    });
    const s = new UpstashStore("https://x.test", "t");
    await s.hincr("stats:v1:2026-12-13", { "search.ok": 1, "in|m": 0 }, 100);
    expect(calls[0]).toEqual([
      ["HINCRBY", "stats:v1:2026-12-13", "search.ok", 1],
      ["EXPIRE", "stats:v1:2026-12-13", 100],
    ]);
    expect(await s.hgetall(["a", "b"])).toEqual([{ "search.ok": 3, "in|m": 10 }, {}]);
  });
});

describe("admin: statistikk", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("finnes ikke uten adminpassord og krever innlogging", async () => {
    const { GET } = await import("@/app/api/admin/stats/route");
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect((await GET(new Request("http://x/api/admin/stats"))).status).toBe(404);
    vi.stubEnv("ADMIN_PASSWORD", "riktig-hemmelig-passord");
    expect((await GET(new Request("http://x/api/admin/stats"))).status).toBe(401);
  });
});

describe("rutene teller", () => {
  it("et klasseforslag og en ugyldig forespørsel blir telt", async () => {
    const { POST } = await import("@/app/api/classes/route");
    const { getStore } = await import("@/lib/store");
    const before = (await readStats(getStore(), 1)).days[0]!;
    const req = (body: string) =>
      new Request("http://x/api/classes", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": "203.0.113.77" }, body });
    expect((await POST(req(JSON.stringify({ description: "kafé som selger kaffe og kaker", ai: false })))).status).toBe(200);
    expect((await POST(req(JSON.stringify({ description: "x" })))).status).toBe(400);
    await new Promise((r) => setTimeout(r, 10));
    const after = (await readStats(getStore(), 1)).days[0]!;
    expect(after.classes - before.classes).toBe(1);
    expect(after.invalid - before.invalid).toBe(1);
  });
});
