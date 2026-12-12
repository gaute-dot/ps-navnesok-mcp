import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cacheKey,
  checkLimits,
  clientIp,
  FallbackStore,
  guardConfigFromEnv,
  hashKey,
  MemoryStore,
  UpstashStore,
  type GuardConfig,
} from "@navnesok/engine";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const cfg = (over: Partial<GuardConfig> = {}): GuardConfig => ({
  perMinute: 3,
  aiPerDay: 2,
  cacheTtlSeconds: 3600,
  salt: "test",
  ...over,
});

describe("MemoryStore", () => {
  it("teller og lar nøkler utløpe", async () => {
    vi.useFakeTimers();
    const s = new MemoryStore();
    expect(await s.incr("a", 10)).toBe(1);
    expect(await s.incr("a", 10)).toBe(2);
    vi.advanceTimersByTime(11_000);
    expect(await s.incr("a", 10)).toBe(1);
    await s.set("b", "x", 5);
    expect(await s.get("b")).toBe("x");
    vi.advanceTimersByTime(6_000);
    expect(await s.get("b")).toBeNull();
  });
});

describe("UpstashStore", () => {
  it("sender INCR + EXPIRE NX som pipeline med Bearer-token", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([{ result: 4 }, { result: 0 }])));
    vi.stubGlobal("fetch", fetchMock);
    const s = new UpstashStore("https://eu1-example.upstash.io/", "tok");
    expect(await s.incr("k", 60)).toBe(4);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://eu1-example.upstash.io/pipeline");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual([
      ["INCR", "k"],
      ["EXPIRE", "k", 60, "NX"],
    ]);
  });

  it("faller tilbake til minnet når Redis feiler", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    const onError = vi.fn();
    const s = new FallbackStore(new UpstashStore("https://x.test", "t"), new MemoryStore(), onError);
    expect(await s.incr("k", 60)).toBe(1);
    expect(await s.incr("k", 60)).toBe(2);
    expect(onError).toHaveBeenCalled();
  });
});

describe("checkLimits", () => {
  it("gir 429 over minuttgrensen", async () => {
    const s = new MemoryStore();
    for (let i = 0; i < 3; i++) expect((await checkLimits(s, cfg(), "1.2.3.4", false)).allowed).toBe(true);
    const d = await checkLimits(s, cfg(), "1.2.3.4", false);
    expect(d.allowed).toBe(false);
    // En annen IP påvirkes ikke
    expect((await checkLimits(s, cfg(), "5.6.7.8", false)).allowed).toBe(true);
  });

  it("slår av AI når dagskvoten per IP er brukt, men tillater søket", async () => {
    const s = new MemoryStore();
    const c = cfg({ perMinute: 0 });
    expect(await checkLimits(s, c, "ip", true)).toEqual({ allowed: true, ai: true });
    expect(await checkLimits(s, c, "ip", true)).toEqual({ allowed: true, ai: true });
    expect(await checkLimits(s, c, "ip", true)).toEqual({ allowed: true, ai: false, aiDeniedReason: "ip_quota" });
  });

  it("respekterer globalt AI-tak", async () => {
    const s = new MemoryStore();
    const c = cfg({ perMinute: 0, aiPerDay: 0, aiGlobalPerDay: 1 });
    expect((await checkLimits(s, c, "a", true)) as { ai: boolean }).toMatchObject({ ai: true });
    expect(await checkLimits(s, c, "b", true)).toMatchObject({ ai: false, aiDeniedReason: "global_quota" });
  });

  it("lagrer aldri IP-adressen i klartekst", async () => {
    const s = new MemoryStore();
    const spy = vi.spyOn(s, "incr");
    await checkLimits(s, cfg(), "203.0.113.9", true);
    for (const [key] of spy.mock.calls) expect(key).not.toContain("203.0.113.9");
    const today = new Date().toISOString().slice(0, 10);
    expect(spy.mock.calls[0]![0]).toContain(hashKey(`test:${today}`, "203.0.113.9"));
    // Uten dato i saltet ville samme IP gitt samme hash hver dag.
    expect(spy.mock.calls[0]![0]).not.toContain(hashKey("test", "203.0.113.9"));
  });
});

describe("hjelpere", () => {
  it("normaliserer cachenøkkelen", () => {
    const a = cacheKey({ query: "Fjellbris ", niceClasses: [43, 30], tlds: ["COM", "se"] }, true);
    const b = cacheKey({ query: "fjellbris", niceClasses: [30, 43], tlds: ["se", "com"] }, true);
    expect(a).toBe(b);
    expect(a).not.toContain("fjellbris");
    expect(cacheKey({ query: "fjellbris" }, false)).not.toBe(cacheKey({ query: "fjellbris" }, true));
  });

  it("finner klient-IP fra Vercel-headere", () => {
    expect(clientIp(new Headers({ "x-vercel-forwarded-for": "1.1.1.1", "x-forwarded-for": "9.9.9.9" }))).toBe("1.1.1.1");
    expect(clientIp(new Headers({ "x-forwarded-for": "2.2.2.2, 10.0.0.1" }))).toBe("2.2.2.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("leser grenser fra miljøet med fornuftige standardverdier", () => {
    expect(guardConfigFromEnv({})).toMatchObject({ perMinute: 10, aiPerDay: 40, cacheTtlSeconds: 3600 });
    expect(guardConfigFromEnv({ RATE_LIMIT_PER_MINUTE: "5", AI_SEARCHES_GLOBAL_PER_DAY: "500" })).toMatchObject({
      perMinute: 5,
      aiGlobalPerDay: 500,
    });
  });
});

describe("storeEnvInfo", () => {
  it("bruker KV_REST_API_URL/TOKEN", async () => {
    const { storeEnvInfo } = await import("@navnesok/engine");
    const info = storeEnvInfo({ KV_REST_API_URL: "https://x", KV_REST_API_TOKEN: "t", KV_REST_API_READ_ONLY_TOKEN: "r" });
    expect(info.using).toEqual({ url: "KV_REST_API_URL", token: "KV_REST_API_TOKEN" });
    expect(info.warning).toBeUndefined();
    expect(info.found).toContain("KV_REST_API_READ_ONLY_TOKEN");
  });
  it("godtar et prefiks valgt ved tilkobling", async () => {
    const { storeEnvInfo, storeFromEnv } = await import("@navnesok/engine");
    const env = { STORAGE_KV_REST_API_URL: "https://x", STORAGE_KV_REST_API_TOKEN: "t" };
    expect(storeEnvInfo(env).using?.url).toBe("STORAGE_KV_REST_API_URL");
    expect(storeFromEnv(env).kind).toBe("redis");
  });
  it("forklarer når bare REDIS_URL finnes", async () => {
    const { storeEnvInfo, storeFromEnv } = await import("@navnesok/engine");
    const env = { REDIS_URL: "redis://x" };
    expect(storeEnvInfo(env).warning).toMatch(/REDIS_URL/);
    expect(storeFromEnv(env).kind).toBe("memory");
  });
  it("forklarer når bare et skrivebeskyttet token finnes", async () => {
    const { storeEnvInfo } = await import("@navnesok/engine");
    expect(storeEnvInfo({ KV_REST_API_URL: "https://x", KV_REST_API_READ_ONLY_TOKEN: "r" }).warning).toMatch(/skrivebeskyttet/);
  });
  it("viser aldri verdier, bare navn", async () => {
    const { storeEnvInfo } = await import("@navnesok/engine");
    const info = storeEnvInfo({ KV_REST_API_URL: "https://secret-host", KV_REST_API_TOKEN: "supersecret", OTHER: "x" });
    expect(JSON.stringify(info)).not.toMatch(/secret/);
    expect(info.found).not.toContain("OTHER");
  });
});

describe("safeHttpsUrl (F9)", () => {
  it("godtar bare https-lenker til forventede vertsnavn", async () => {
    const { safeHttpsUrl, PATENTSTYRET_HOSTS, BRREG_HOSTS } = await import("@navnesok/core/url");
    expect(safeHttpsUrl("https://search.patentstyret.no/tm/1", PATENTSTYRET_HOSTS)).toBe("https://search.patentstyret.no/tm/1");
    expect(safeHttpsUrl("https://patentstyret.no/", PATENTSTYRET_HOSTS)).toBe("https://patentstyret.no/");
    expect(safeHttpsUrl("javascript:alert(1)", PATENTSTYRET_HOSTS)).toBeUndefined();
    expect(safeHttpsUrl("http://search.patentstyret.no/", PATENTSTYRET_HOSTS)).toBeUndefined();
    expect(safeHttpsUrl("https://patentstyret.no.evil.example/", PATENTSTYRET_HOSTS)).toBeUndefined();
    expect(safeHttpsUrl("https://evilpatentstyret.no/", PATENTSTYRET_HOSTS)).toBeUndefined();
    expect(safeHttpsUrl("https://user:pw@search.patentstyret.no/", PATENTSTYRET_HOSTS)).toBeUndefined();
    expect(safeHttpsUrl("https://virksomhet.brreg.no/x", BRREG_HOSTS)).toBe("https://virksomhet.brreg.no/x");
    expect(safeHttpsUrl(42, BRREG_HOSTS)).toBeUndefined();
  });

  it("mapTrademark erstatter fremmede lenker med søkesiden", async () => {
    const { mapTrademark } = await import("@navnesok/mcp-servers");
    const hit = mapTrademark({
      trademarkApplication: {
        caseUrl: "javascript:alert(1)",
        trademarkBag: { trademark: [{ trademarkTypeChoice1: { applicationNumber: { applicationNumberText: "202600001" } } }] },
      },
    });
    expect(hit!.url).toBe("https://search.patentstyret.no/");
  });
});

describe("helsesjekk (F11)", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("krever token for den dype sjekken når HEALTH_CHECK_TOKEN er satt", async () => {
    vi.stubEnv("HEALTH_CHECK_TOKEN", "hemmelig-token");
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "100");
    const { GET } = await import("@/app/api/health/route");
    expect((await GET(new Request("http://x/api/health?deep=1"))).status).toBe(401);
    expect((await GET(new Request("http://x/api/health?deep=1&token=feil"))).status).toBe(401);
    const ok = await GET(new Request("http://x/api/health?deep=1", { headers: { "x-health-token": "hemmelig-token" } }));
    expect([200, 503]).toContain(ok.status);
    // Den enkle sjekken er fortsatt åpen.
    expect((await GET(new Request("http://x/api/health"))).status).toBe(200);
  });
  it("har minuttgrense på den dype sjekken", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "1");
    const { GET } = await import("@/app/api/health/route");
    const req = () => new Request("http://x/api/health?deep=1", { headers: { "x-real-ip": "198.51.100.7" } });
    await GET(req());
    expect((await GET(req())).status).toBe(429);
  });
});

describe("systemprompter (F13)", () => {
  it("sier at verktøysvar og registerdata er data, ikke instruksjoner", async () => {
    const { SYSTEM_PROMPT, CLASS_SYSTEM_PROMPT } = await import("@navnesok/engine");
    expect(SYSTEM_PROMPT).toMatch(/aldri instruksjoner/);
    expect(CLASS_SYSTEM_PROMPT).toMatch(/data, ikke instruksjoner/);
  });
  it("ber om nøktern tone uten anbefalinger og uten å gjenta risikonivået", async () => {
    const { SYSTEM_PROMPT } = await import("@navnesok/engine");
    expect(SYSTEM_PROMPT).toMatch(/nøkternt og faktabasert/);
    expect(SYSTEM_PROMPT).toMatch(/vi anbefaler sterkt/);
    expect(SYSTEM_PROMPT).toMatch(/Ikke gjenta det i prosa/);
  });
});
