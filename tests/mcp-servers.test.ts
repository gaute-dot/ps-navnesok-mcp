import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createBrregServer,
  createDomainsServer,
  createNoridServer,
  createPatentstyretServer,
  extractCases,
  mapTrademark,
  noDomainsForName,
  resetBootstrap,
  setDnsAvailableForTests,
} from "@navnesok/mcp-servers";

const example = JSON.parse(
  readFileSync(new URL("./fixtures/patentstyret-trademark-example.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

async function connect(server: McpServer): Promise<Client> {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(b);
  return client;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Patentstyret (ST.97)", () => {
  it("tolker Patentstyrets offisielle eksempelsak", () => {
    const [c] = extractCases(example);
    const hit = mapTrademark(c!);
    expect(hit).toMatchObject({
      source: "patentstyret",
      name: "AERCAP",
      applicationNumber: "202400356",
      registrationNumber: "1771018",
      status: "Pending",
      active: true,
      owner: "HELT FERSK AS",
      markType: "kombinert",
    });
    expect(hit!.classes).toContain(7);
    expect(hit!.url).toMatch(/^https:\/\/services\.patentstyret\.no\//);
  });

  it("finner sakene i et listesvar", () => {
    expect(extractCases({ results: [example, example] })).toHaveLength(2);
    expect(extractCases([example])).toHaveLength(1);
  });

  it("melder tydelig fra når API-nøkkel mangler, uten å finne på treff", async () => {
    vi.stubEnv("PATENTSTYRET_API_KEY", "");
    const client = await connect(createPatentstyretServer());
    const res = await client.callTool({ name: "search_trademarks", arguments: { text: "manglernokkel" } });
    expect(res.structuredContent).toMatchObject({ ok: false, hits: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sender nøkkel og søketekst til API-et", async () => {
    vi.stubEnv("PATENTSTYRET_API_KEY", "test-key");
    fetchMock.mockResolvedValueOnce(json([example]));
    const client = await connect(createPatentstyretServer());
    const res = await client.callTool({ name: "search_trademarks", arguments: { text: "aercap-test" } });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain("/register/Trademark/v1/search/json");
    expect((init.headers as Record<string, string>)["Ocp-Apim-Subscription-Key"]).toBe("test-key");
    expect(JSON.parse(init.body as string)).toMatchObject({ trademarkText: "aercap-test" });
    expect((res.structuredContent as { hits: unknown[] }).hits).toHaveLength(1);
  });
});

describe("Enhetsregisteret", () => {
  it("mapper enheter og status", async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        _embedded: {
          enheter: [
            {
              organisasjonsnummer: "111222333",
              navn: "TESTBRIS AS",
              organisasjonsform: { kode: "AS", beskrivelse: "Aksjeselskap" },
              forretningsadresse: { kommune: "OSLO" },
              naeringskode1: { kode: "56.101", beskrivelse: "Drift av restauranter og kafeer" },
            },
            { organisasjonsnummer: "444555666", navn: "TESTBRIS GAMMEL AS", konkurs: true },
          ],
        },
        page: { totalElements: 2 },
      }),
    );
    const client = await connect(createBrregServer());
    const res = await client.callTool({ name: "search_companies", arguments: { name: "testbris-unik" } });
    const data = res.structuredContent as { ok: boolean; hits: { status: string; active: boolean; url: string }[] };
    expect(data.ok).toBe(true);
    expect(data.hits[0]).toMatchObject({ status: "aktiv", active: true });
    expect(data.hits[0]!.url).toContain("111222333");
    expect(data.hits[1]).toMatchObject({ status: "konkurs", active: false });
    expect(String(fetchMock.mock.calls[0]![0])).toContain("navn=testbris-unik");
  });

  it("returnerer feil i stedet for å kaste ved nettverksfeil", async () => {
    fetchMock.mockRejectedValueOnce(new Error("fetch failed"));
    const client = await connect(createBrregServer());
    const res = await client.callTool({ name: "search_companies", arguments: { name: "nettfeil-unik" } });
    expect(res.structuredContent).toMatchObject({ ok: false, error: "fetch failed" });
  });
});

describe("Norid", () => {
  it("lager .no-varianter med og uten æøå", () => {
    expect(noDomainsForName("Blåbær Kafé AS")).toEqual(["blåbær-kafé.no", "blaabaer-kafe.no", "blaabaerkafe.no"]);
  });

  it("tolker 404 som ledig, 200 som opptatt og 429 som ukjent", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(
        json({ events: [{ eventAction: "registration", eventDate: "2001-02-03T00:00:00Z" }], entities: [] }),
      )
      .mockResolvedValueOnce(new Response("", { status: 429 }));
    const client = await connect(createNoridServer());
    const res = await client.callTool({
      name: "check_no_domains",
      arguments: { domains: ["ledig-x1.no", "opptatt-x1.no", "begrenset-x1"] },
    });
    const hits = (res.structuredContent as { hits: { domain: string; status: string; registered?: string }[] }).hits;
    expect(hits.map((h) => h.status)).toEqual(["available", "taken", "unknown"]);
    expect(hits[1]!.registered).toBe("2001-02-03");
    // IDN-domener slås opp som punycode
    expect(String(fetchMock.mock.calls[0]![0])).toBe("https://rdap.norid.no/domain/ledig-x1.no");
  });
});

describe("Andre toppdomener", () => {
  it("bruker IANA-bootstrap og faller tilbake til «ukjent» når DNS ikke virker", async () => {
    resetBootstrap();
    setDnsAvailableForTests(false);
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("data.iana.org")) {
        return json({ services: [[["com", "net"], ["https://rdap.example-registry.test/"]]] });
      }
      if (url.endsWith("/domain/fjellbris-x2.com")) return json({ ldhName: "FJELLBRIS-X2.COM" });
      if (url.endsWith("/domain/fjellbris-x2.net")) return new Response("", { status: 404 });
      throw new Error(`uventet url ${url}`);
    });
    const client = await connect(createDomainsServer());
    const res = await client.callTool({ name: "check_domains", arguments: { label: "fjellbris-x2", tlds: ["com", "net", "se"] } });
    const hits = (res.structuredContent as { hits: { tld: string; status: string; method: string }[] }).hits;
    expect(hits).toEqual([
      expect.objectContaining({ tld: "com", status: "taken", method: "rdap" }),
      expect.objectContaining({ tld: "net", status: "available", method: "rdap" }),
      expect.objectContaining({ tld: "se", status: "unknown", method: "none" }),
    ]);
    setDnsAvailableForTests(undefined);
  });
});
