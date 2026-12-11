import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { domainLabels, isValidLabel, type DomainHit, type SourceResult } from "@navnesok/core";
import { rdapLookup } from "./rdap";
import { toolResult } from "./util";

/**
 * Norid har ikke et søke-API, men RDAP-tjenesten (rdap.norid.no) svarer på
 * om et bestemt .no-domene er registrert. Tjenesten har streng rate limit,
 * så serveren slår opp få domener per kall og cacher svarene.
 */
const NORID_RDAP = process.env.NORID_RDAP_URL ?? "https://rdap.norid.no/";
const MAX_PER_CALL = 6;

/** Domener Norid regner som underdomener for kategorier, ikke vanlige registreringer. */
const NOTE_RULES =
  "Et .no-domene kan registreres av foretak med norsk organisasjonsnummer (maks 100 per org.nr.), " +
  "og av privatpersoner under priv.no.";

function toNoDomain(input: string): string | null {
  const raw = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (raw.endsWith(".no")) {
    const label = raw.slice(0, -3);
    return isValidLabel(label) ? raw : null;
  }
  const { ascii, idn } = domainLabels(raw);
  const label = idn ?? ascii;
  return isValidLabel(label) ? `${label}.no` : null;
}

/** Lager .no-domener å sjekke for et navn: med æøå og ASCII-varianten. */
export function noDomainsForName(name: string): string[] {
  const { ascii, idn } = domainLabels(name);
  const out = new Set<string>();
  if (idn && isValidLabel(idn)) out.add(`${idn}.no`);
  if (ascii && isValidLabel(ascii)) out.add(`${ascii}.no`);
  // Uten bindestrek også, f.eks. «fjell-bris» → «fjellbris».
  if (ascii.includes("-")) {
    const joined = ascii.replace(/-/g, "");
    if (isValidLabel(joined)) out.add(`${joined}.no`);
  }
  return [...out];
}

export async function checkNoDomains(inputs: string[]): Promise<SourceResult<DomainHit>> {
  const domains = [...new Set(inputs.map(toNoDomain).filter((d): d is string => !!d))].slice(0, MAX_PER_CALL);
  if (!domains.length) {
    return { source: "norid", query: inputs.join(", "), ok: false, error: "Ingen gyldige .no-domenenavn", hits: [] };
  }
  // Sekvensielt for å skåne Norids rate limit.
  const hits: DomainHit[] = [];
  for (const d of domains) hits.push(await rdapLookup(NORID_RDAP, d, "norid"));
  const allUnknown = hits.every((h) => h.status === "unknown");
  return {
    source: "norid",
    query: inputs.join(", "),
    ok: !allUnknown,
    error: allUnknown ? hits[0]?.note : undefined,
    total: hits.length,
    hits,
  };
}

export function createNoridServer(): McpServer {
  const server = new McpServer({ name: "navnesok-norid", version: "0.1.0" });
  registerNoridTools(server);
  return server;
}

export function registerNoridTools(server: McpServer): void {
  server.registerTool(
    "check_no_domains",
    {
      title: "Sjekk .no-domener",
      description:
        "Sjekker hos Norid (RDAP) om .no-domener er ledige eller registrert. Tar imot ferdige domenenavn (fjellbris.no) " +
        "eller navn som gjøres om til domener (æøå beholdes, og ASCII-varianten sjekkes også). " +
        `Maks ${MAX_PER_CALL} domener per kall på grunn av Norids rate limit. ${NOTE_RULES}`,
      inputSchema: {
        domains: z.array(z.string().min(1)).min(1).max(MAX_PER_CALL).describe("Domener eller navn, f.eks. [\"fjellbris\", \"fjell-bris.no\"]"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ domains }) => toolResult(await checkNoDomains(domains)),
  );

  server.registerTool(
    "check_name_as_no_domain",
    {
      title: "Sjekk navn som .no-domene",
      description:
        "Gjør om et firmanavn eller merkenavn til aktuelle .no-domener (med og uten æøå/bindestrek) og sjekker om de er ledige.",
      inputSchema: { name: z.string().min(1).describe("Navnet, f.eks. «Fjellbris Kafé AS»") },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ name }) => toolResult(await checkNoDomains(noDomainsForName(name))),
  );

}
