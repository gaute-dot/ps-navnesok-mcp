import { describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { ScoredHit } from "@navnesok/core";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createRemoteMcpServer, fullReviewUrl, MAX_CONFLICTS, MCP_ACCEPT, summarizeSearch, withMcpAccept, type SearchEvent, type SearchRunner } from "@navnesok/engine";

const sim = (kind: string, score: number, reason: string) => ({ kind, score, reason }) as ScoredHit["similarity"];

function tm(id: string, name: string, risk: ScoredHit["risk"], score = 0.9): ScoredHit {
  return {
    source: "patentstyret",
    id,
    name,
    active: true,
    status: "Registered",
    classes: [30],
    owner: "Eier AS",
    similarity: sim("identical", score, "Identisk navn"),
    risk,
    matchedQuery: name,
    classRelation: "same",
  } as ScoredHit;
}

const events: SearchEvent[] = [
  { type: "status", phase: "baseline", message: "Søker" },
  { type: "absolute", via: "rules", assessment: { risk: "low", summary: "Godt særpreg.", findings: [], classes: [30] } },
  { type: "source", source: "patentstyret", query: "Fjellbris", via: "baseline", ok: true, hits: [tm("tm:1", "FJELLBRIS", "high"), tm("tm:2", "FJELLBRISEN", "medium", 0.7)] },
  {
    type: "source",
    source: "brreg",
    query: "Fjellbris",
    via: "baseline",
    ok: true,
    hits: [
      {
        source: "brreg",
        id: "brreg:1",
        name: "FJELLBRIS AS",
        orgnr: "123456789",
        active: true,
        status: "aktiv",
        subunit: false,
        url: "https://virksomhet.brreg.no/nb/oppslag/enheter/123456789",
        industry: "Drift av restauranter",
        similarity: sim("identical", 1, "Identisk navn"),
        risk: "high",
        matchedQuery: "Fjellbris",
      } as ScoredHit,
      { source: "brreg", id: "brreg:2", name: "ANNET AS", orgnr: "1", active: true, status: "aktiv", subunit: false, url: "x", similarity: sim("none", 0.1, "Ulikt"), risk: "none", matchedQuery: "Fjellbris" } as ScoredHit,
    ],
  },
  {
    type: "source",
    source: "norid",
    query: "Fjellbris",
    via: "baseline",
    ok: true,
    hits: [
      { source: "norid", id: "d:1", domain: "fjellbris.no", tld: "no", status: "taken", method: "rdap", similarity: sim("identical", 1, ""), risk: "none", matchedQuery: "Fjellbris" } as ScoredHit,
      { source: "domains", id: "d:2", domain: "fjellbris.com", tld: "com", status: "available", method: "rdap", similarity: sim("identical", 1, ""), risk: "none", matchedQuery: "Fjellbris" } as ScoredHit,
      { source: "domains", id: "d:3", domain: "fjellbris.io", tld: "io", status: "unknown", method: "none", similarity: sim("identical", 1, ""), risk: "none", matchedQuery: "Fjellbris" } as ScoredHit,
    ],
  },
  { type: "source", source: "domains", query: "Fjellbris", via: "baseline", ok: false, error: "nede", hits: [] },
  { type: "done", overallRisk: "high", relativeRisk: "high", absoluteRisk: "low", aiUsed: false, durationMs: 10 },
];

const req = { query: "Fjellbris", niceClasses: [30, 43], description: "kafé", ai: false };

describe("oppsummeringen for MCP", () => {
  it("tar med risiko, konflikter med høyest risiko først, domener og lenke", () => {
    const s = summarizeSearch(events, req, "https://navnesok.example/");
    expect(s.overallRisk).toBe("high");
    expect(s.conflicts.map((c) => c.name)).toEqual(["FJELLBRIS AS", "FJELLBRIS", "FJELLBRISEN"]);
    expect(s.conflicts[1]).toMatchObject({ register: "trademark", status: "Registrert", owner: "Eier AS", classes: [30] });
    expect(s.conflicts[0]).toMatchObject({ register: "company", orgnr: "123456789", match: "Identisk navn" });
    expect(s.counts).toEqual({ trademarks: 2, companies: 2 });
    expect(s.domains).toEqual({ available: ["fjellbris.com"], taken: ["fjellbris.no"], unknown: ["fjellbris.io"] });
    expect(s.unavailable).toEqual(["domains"]);
    expect(s.distinctiveness?.risk).toBe("low");
    expect(s.fullReview).toBe("https://navnesok.example/?q=Fjellbris&beskrivelse=kaf%C3%A9&klasser=30%2C43");
    expect(s.note).toMatch(/ikke et juridisk råd/);
  });

  it("tar ikke med treff uten risiko", () => {
    expect(summarizeSearch(events, req, "https://x").conflicts.some((c) => c.name === "ANNET AS")).toBe(false);
  });

  it("begrenser antall konflikter og sier hvor mange som mangler", () => {
    const many: SearchEvent[] = [
      { type: "source", source: "patentstyret", query: "X", via: "baseline", ok: true, hits: Array.from({ length: 14 }, (_, i) => tm(`tm:${i}`, `X${i}`, "low")) },
    ];
    const s = summarizeSearch(many, { query: "X" }, "https://x");
    expect(s.conflicts).toHaveLength(MAX_CONFLICTS);
    expect(s.moreConflicts).toBe(14 - MAX_CONFLICTS);
  });

  it("lenker til den engelske siden på engelsk, og gir engelske tekster", () => {
    expect(fullReviewUrl("https://x", { query: "Fresh Brew", lang: "en" })).toBe("https://x/en?q=Fresh+Brew");
    const s = summarizeSearch(events, { ...req, lang: "en" }, "https://x");
    expect(s.conflicts[0]?.match).toBe("Identical name");
    expect(s.note).toMatch(/not legal advice/);
  });
});

async function connect(search: SearchRunner) {
  const server = createRemoteMcpServer({ search, siteUrl: "https://navnesok.example" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: "test", version: "1" });
  await client.connect(b);
  return client;
}

describe("MCP-serveren", () => {
  it("har verktøyene search_name og suggest_classes, og instruksjoner om lenken", async () => {
    const client = await connect(async () => ({ ok: true, events }));
    expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual(["search_name", "suggest_classes"]);
    expect(client.getInstructions()).toMatch(/fullReview/);
  });

  it("søker uten nettstedets AI og med klassene sortert", async () => {
    const search = vi.fn<SearchRunner>(async () => ({ ok: true, events }));
    const client = await connect(search);
    const r = await client.callTool({ name: "search_name", arguments: { name: " Fjellbris ", classes: [43, 30, 30] } });
    expect(search).toHaveBeenCalledWith(expect.objectContaining({ query: "Fjellbris", niceClasses: [30, 43], ai: false }));
    const body = JSON.parse((r.content as { text: string }[])[0]!.text);
    expect(body.fullReview).toContain("klasser=30%2C43");
    expect(r.isError).toBeFalsy();
  });

  it("gir en feil med ventetid når grensen er nådd", async () => {
    const client = await connect(async () => ({ ok: false, error: "For mange søk.", retryAfterSeconds: 30 }));
    const r = await client.callTool({ name: "search_name", arguments: { name: "Fjellbris" } });
    expect(r.isError).toBe(true);
    expect(JSON.parse((r.content as { text: string }[])[0]!.text)).toEqual({ error: "For mange søk.", retryAfterSeconds: 30 });
  });

  it("foreslår klasser ut fra en beskrivelse", async () => {
    const client = await connect(async () => ({ ok: true, events: [] }));
    const r = await client.callTool({ name: "suggest_classes", arguments: { description: "vi selger vegansk iskrem fra en matbil" } });
    const body = JSON.parse((r.content as { text: string }[])[0]!.text);
    expect(body.suggestions.map((s: { class: number }) => s.class)).toContain(30);
  });

  it("avviser for korte navn", async () => {
    const client = await connect(async () => ({ ok: true, events }));
    const r = await client.callTool({ name: "search_name", arguments: { name: "X" } });
    expect(r.isError).toBe(true);
  });
});

describe("withMcpAccept", () => {
  it("fills in a missing or incomplete Accept header", () => {
    expect(withMcpAccept(new Headers()).get("accept")).toBe(MCP_ACCEPT);
    expect(withMcpAccept(new Headers({ accept: "*/*" })).get("accept")).toBe(MCP_ACCEPT);
    expect(withMcpAccept(new Headers({ accept: "application/json" })).get("accept")).toBe(MCP_ACCEPT);
  });

  it("leaves a complete header and other headers alone", () => {
    const ok = new Headers({ accept: "application/json, text/event-stream", "x-forwarded-for": "1.2.3.4" });
    expect(withMcpAccept(ok)).toBe(ok);
    const fixed = withMcpAccept(new Headers({ "content-type": "application/json" }));
    expect(fixed.get("content-type")).toBe("application/json");
  });

  it("lets initialize through without an Accept header", async () => {
    const body = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } };
    const call = async (headers: Headers) => {
      const server = createRemoteMcpServer({ search: vi.fn() as unknown as SearchRunner, siteUrl: "https://navnesok.example" });
      const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      await server.connect(transport);
      const req = new Request("https://navnesok.example/api/mcp", { method: "POST", headers });
      const res = await transport.handleRequest(req, { parsedBody: body });
      await server.close();
      return res;
    };
    const plain = new Headers({ "content-type": "application/json" });
    expect((await call(plain)).status).toBe(406);
    const res = await call(withMcpAccept(plain));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { result?: { serverInfo?: { name?: string } } }).result?.serverInfo?.name).toBe("navnesok");
  });
});
