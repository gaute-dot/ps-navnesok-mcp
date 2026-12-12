import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TtlCache } from "@navnesok/core";
import { DEFAULT_MAX_HITS, PAGE_SIZE, registerTotal, searchCompanies, searchTrademarks } from "@navnesok/mcp-servers";
import { compactForModel } from "@navnesok/engine";

/** Et minimalt ST.97-saksobjekt med søknadsnummer, merketekst og klasse. */
function tmCase(n: number, cls = 30) {
  return {
    trademarkApplication: {
      trademarkBag: {
        trademark: [
          {
            trademarkTypeChoice1: { applicationNumber: { applicationNumberText: `2026${String(n).padStart(5, "0")}` } },
            markRepresentation: { markReproduction: { wordMarkSpecification: { markVerbalElementText: `MERKE ${n}` } } },
            goodsServicesBag: { goodsServices: [{ classDescriptionBag: { classDescription: [{ classNumber: cls }] } }] },
          },
        ],
      },
    },
  };
}
const page = (from: number, count: number, cls?: number) => Array.from({ length: count }, (_, i) => tmCase(from + i, cls));
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const body = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body)) as { pageNumber: number; pageSize: number };

let fetchMock: ReturnType<typeof vi.fn>;
let n = 0;
/** Hvert test får et eget søkeord, så modulens cache ikke deles mellom testene. */
const q = () => `probe${++n}${Date.now()}`;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("TtlCache.wrap", () => {
  it("lagrer ikke svar som shouldCache avviser", async () => {
    const cache = new TtlCache<{ ok: boolean }>(60_000);
    const fn = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
    expect(await cache.wrap("k", fn, (v) => v.ok)).toEqual({ ok: false });
    expect(await cache.wrap("k", fn, (v) => v.ok)).toEqual({ ok: true });
    expect(await cache.wrap("k", fn, (v) => v.ok)).toEqual({ ok: true });
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe("F1: feil caches ikke", () => {
  it("Enhetsregisteret: en feil prøves på nytt ved neste søk", async () => {
    const name = q();
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    expect((await searchCompanies(name)).ok).toBe(false);
    fetchMock.mockResolvedValueOnce(json({ _embedded: { enheter: [] }, page: { totalElements: 0 } }));
    expect((await searchCompanies(name)).ok).toBe(true);
    // Det vellykkede svaret caches.
    expect((await searchCompanies(name)).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("Patentstyret: en feil prøves på nytt ved neste søk", async () => {
    const text = q();
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect((await searchTrademarks(text, { apiKey: "k" })).ok).toBe(false);
    fetchMock.mockResolvedValueOnce(json(page(1, 3)));
    const r = await searchTrademarks(text, { apiKey: "k" });
    expect(r.ok).toBe(true);
    expect(r.hits).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("Enhetsregisteret sier fra når det finnes flere foretak enn hentet", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ _embedded: { enheter: [{ organisasjonsnummer: "999999999", navn: "X AS" }] }, page: { totalElements: 57 } }),
    );
    const r = await searchCompanies(q());
    expect(r.truncated).toBe(true);
    expect(r.note).toMatch(/1 av 57/);
  });
});

describe("F2: Patentstyret blar gjennom sidene", () => {
  it("henter flere sider til en side ikke er full", async () => {
    fetchMock
      .mockResolvedValueOnce(json(page(0, PAGE_SIZE)))
      .mockResolvedValueOnce(json(page(PAGE_SIZE, PAGE_SIZE)))
      .mockResolvedValueOnce(json(page(2 * PAGE_SIZE, 7)));
    const r = await searchTrademarks(q(), { apiKey: "k", maxHits: 300 });
    expect(r.ok).toBe(true);
    expect(r.hits).toHaveLength(2 * PAGE_SIZE + 7);
    expect(r.truncated).toBeUndefined();
    expect(fetchMock.mock.calls.map((c) => body(c).pageNumber)).toEqual([0, 1, 2]);
    expect(body(fetchMock.mock.calls[0]!).pageSize).toBe(PAGE_SIZE);
  });

  it("stopper ved grensen og sier fra at registeret har flere", async () => {
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) => {
      const { pageNumber } = JSON.parse(String(init.body)) as { pageNumber: number };
      return json(page(pageNumber * PAGE_SIZE, PAGE_SIZE));
    });
    const r = await searchTrademarks(q(), { apiKey: "k" });
    expect(r.hits).toHaveLength(DEFAULT_MAX_HITS);
    expect(r.truncated).toBe(true);
    expect(r.note).toMatch(/første 150/);
    expect(fetchMock).toHaveBeenCalledTimes(DEFAULT_MAX_HITS / PAGE_SIZE);
  });

  it("stopper hvis API-et gir samme side igjen (ignorerer sidenummeret)", async () => {
    fetchMock.mockImplementation(async () => json(page(0, PAGE_SIZE)));
    const r = await searchTrademarks(q(), { apiKey: "k" });
    expect(r.hits).toHaveLength(PAGE_SIZE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("bruker registerets totale antall når svaret oppgir det", async () => {
    fetchMock.mockResolvedValueOnce(json({ totalCount: 900, items: page(0, 10) }));
    const r = await searchTrademarks(q(), { apiKey: "k", maxHits: 10 });
    expect(r.total).toBe(900);
    expect(r.truncated).toBe(true);
  });

  it("viser hentede treff når en senere side feiler, uten å cache", async () => {
    const text = q();
    fetchMock.mockResolvedValueOnce(json(page(0, PAGE_SIZE))).mockResolvedValueOnce(new Response("", { status: 502 }));
    const r = await searchTrademarks(text, { apiKey: "k" });
    expect(r.ok).toBe(true);
    expect(r.hits).toHaveLength(PAGE_SIZE);
    expect(r.truncated).toBe(true);
    expect(r.note).toMatch(/Ikke alle sider/);
    fetchMock.mockResolvedValueOnce(json(page(0, 5)));
    expect((await searchTrademarks(text, { apiKey: "k" })).hits).toHaveLength(5);
  });

  it("filtrerer på klasse etter at alle sidene er hentet", async () => {
    fetchMock
      .mockResolvedValueOnce(json(page(0, PAGE_SIZE, 9)))
      .mockResolvedValueOnce(json(page(PAGE_SIZE, 3, 30)));
    const r = await searchTrademarks(q(), { apiKey: "k", niceClasses: [30] });
    expect(r.hits).toHaveLength(3);
    expect(r.hits.every((h) => h.classes.includes(30))).toBe(true);
  });

  it("registerTotal leser bare tall på toppnivå", () => {
    expect(registerTotal({ total: 12, items: [] })).toBe(12);
    expect(registerTotal({ numberOfHits: "40" })).toBe(40);
    expect(registerTotal([{ total: 3 }])).toBeUndefined();
    expect(registerTotal({ items: [] })).toBeUndefined();
  });
});

describe("AI-en får de mest like treffene", () => {
  it("sorterer etter likhet før de 40 velges, og sender truncated videre", () => {
    const hits = Array.from({ length: 60 }, (_, i) => ({
      source: "patentstyret" as const,
      id: `t${i}`,
      name: i === 55 ? "FJELLBRIS" : `ANNET NAVN ${i}`,
      active: true,
      classes: [30],
    }));
    const out = compactForModel("Fjellbris", { source: "patentstyret", query: "Fjellbris", ok: true, truncated: true, hits }) as {
      truncated?: boolean;
      shown?: string;
      hits: { name: string }[];
    };
    expect(out.hits).toHaveLength(40);
    expect(out.hits[0]!.name).toBe("FJELLBRIS");
    expect(out.truncated).toBe(true);
    expect(out.shown).toMatch(/40 mest like av 60/);
  });
});
