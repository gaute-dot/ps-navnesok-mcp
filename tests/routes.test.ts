import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryStore, McpHub } from "@navnesok/engine";
import { BodyTooLargeError, readTextLimited } from "@/lib/body";

afterEach(() => vi.unstubAllEnvs());

let ipCounter = 0;
/** Ny IP per test, så minuttgrensen fra én test ikke påvirker en annen. */
const freshIp = () => `203.0.113.${++ipCounter}`;

const post = (path: string, body: string, headers: Record<string, string> = {}) =>
  new Request(`http://x${path}`, { method: "POST", body, headers: { "content-type": "application/json", ...headers } });

/** En forespørsel uten content-length, der kroppen kommer i biter (som en strøm fra klienten). */
function streamed(path: string, chunks: string[], ip: string) {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch));
      c.close();
    },
  });
  return new Request(`http://x${path}`, { method: "POST", body, duplex: "half", headers: { "x-real-ip": ip } } as RequestInit);
}

describe("readTextLimited (Q5)", () => {
  it("leser en liten forespørsel", async () => {
    expect(await readTextLimited(post("/", '{"a":1}'), 100)).toBe('{"a":1}');
  });
  it("avviser på content-length før noe leses", async () => {
    const req = post("/", "x", { "content-length": "5000" });
    await expect(readTextLimited(req, 100)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
  it("slutter å lese når en strøm uten content-length passerer grensen", async () => {
    const req = streamed("/", ["a".repeat(60), "b".repeat(60), "c".repeat(60)], "x");
    await expect(readTextLimited(req, 100)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
  it("dekoder UTF-8 som er delt mellom biter", async () => {
    const bytes = new TextEncoder().encode("blåbær");
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, 3));
        c.enqueue(bytes.slice(3));
        c.close();
      },
    });
    const req = new Request("http://x/", { method: "POST", body, duplex: "half" } as RequestInit);
    expect(await readTextLimited(req, 100)).toBe("blåbær");
  });
});

describe("POST /api/search (Q4)", () => {
  it("gir 400 for ugyldig navn", async () => {
    const { POST } = await import("@/app/api/search/route");
    const res = await POST(post("/api/search", JSON.stringify({ query: "x" }), { "x-real-ip": freshIp() }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeTruthy();
  });
  it("gir 400 for ugyldig JSON", async () => {
    const { POST } = await import("@/app/api/search/route");
    expect((await POST(post("/api/search", "{ikke json", { "x-real-ip": freshIp() }))).status).toBe(400);
  });
  it("gir 413 for for store forespørsler", async () => {
    const { POST } = await import("@/app/api/search/route");
    const big = JSON.stringify({ query: "Fjellbris", description: "a".repeat(20_000) });
    expect((await POST(post("/api/search", big, { "x-real-ip": freshIp() }))).status).toBe(413);
    expect((await POST(streamed("/api/search", [big], freshIp()))).status).toBe(413);
  });
  it("gir 429 med Retry-After når minuttgrensen er nådd", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "1");
    const { POST } = await import("@/app/api/search/route");
    const ip = freshIp();
    // To gyldige søk uten kilder og uten AI (ingen nettverkskall). Grensen telles før søket kjøres.
    const body = JSON.stringify({ query: "Fjellbris", sources: [], tlds: [], ai: false });
    const first = await POST(post("/api/search", body, { "x-real-ip": ip }));
    await first.text();
    const second = await POST(post("/api/search", body, { "x-real-ip": ip }));
    expect(second.status).toBe(429);
    expect(Number(second.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("POST /api/classes (Q4)", () => {
  it("gir 400 for for kort beskrivelse", async () => {
    const { POST } = await import("@/app/api/classes/route");
    expect((await POST(post("/api/classes", JSON.stringify({ description: "kaffe" }), { "x-real-ip": freshIp() }))).status).toBe(400);
  });
  it("gir 413 for for store forespørsler", async () => {
    const { POST } = await import("@/app/api/classes/route");
    const big = JSON.stringify({ description: "a".repeat(10_000) });
    expect((await POST(post("/api/classes", big, { "x-real-ip": freshIp() }))).status).toBe(413);
  });
});

describe("POST /api/report (Q4)", () => {
  it("gir 400 og navnet på feltet for ugyldige data", async () => {
    const { POST } = await import("@/app/api/report/route");
    const res = await POST(post("/api/report", JSON.stringify({ query: "x" }), { "x-real-ip": freshIp() }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/«query»/);
  });
  it("gir 413 for for store forespørsler", async () => {
    const { POST } = await import("@/app/api/report/route");
    const req = post("/api/report", "{}", { "x-real-ip": freshIp(), "content-length": String(3 * 1024 * 1024) });
    expect((await POST(req)).status).toBe(413);
  });
  it("gir en PDF som vedlegg for gyldige data", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "100");
    const { POST } = await import("@/app/api/report/route");
    const res = await POST(post("/api/report", JSON.stringify({ query: "Fjellbris", hits: [] }), { "x-real-ip": freshIp() }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toMatch(/attachment/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});

describe("MemoryStore (Q5)", () => {
  it("mister ikke tellere når hurtigbufferen er full", async () => {
    const store = new MemoryStore(3);
    expect(await store.incr("rl:test", 60)).toBe(1);
    for (let i = 0; i < 10; i++) await store.set(`cache:${i}`, "v", 60);
    expect(await store.incr("rl:test", 60)).toBe(2);
    // Hurtigbufferen holder seg innenfor grensen.
    expect(await store.get("cache:0")).toBeNull();
    expect(await store.get("cache:9")).toBe("v");
  });
  it("rydder utløpte tellere når det er fullt", async () => {
    vi.useFakeTimers();
    try {
      const store = new MemoryStore(10, 2);
      await store.incr("a", 1);
      await store.incr("b", 1);
      vi.advanceTimersByTime(2000);
      await store.incr("c", 60);
      await store.incr("d", 60);
      expect(await store.incr("c", 60)).toBe(2);
      expect(await store.incr("d", 60)).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("McpHub verktøynavn (Q5)", () => {
  it("gir lange navn som blir like etter forkorting hvert sitt navn", async () => {
    const hub = await McpHub.create({ builtin: [] });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const long = "s".repeat(70);
    const fake = { listTools: async () => ({ tools: [{ name: `${long}a`, inputSchema: {} }, { name: `${long}b`, inputSchema: {} }] }) };
    await (hub as unknown as { register(id: string, c: unknown): Promise<void> }).register("srv", fake);
    const names = hub.listTools().map((t) => t.qualifiedName);
    expect(new Set(names).size).toBe(2);
    for (const n of names) expect(n.length).toBeLessThanOrEqual(64);
    expect(names).toContain(`srv__${long}`.slice(0, 62) + "_2");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
