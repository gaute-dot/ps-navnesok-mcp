import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  errorMessage,
  fetchWithTimeout,
  HttpError,
  TtlCache,
  type CompanyHit,
  type SourceResult,
} from "@navnesok/core";
import { toolResult } from "./util";

const BASE = process.env.BRREG_API_URL ?? "https://data.brreg.no/enhetsregisteret/api";
const cache = new TtlCache<SourceResult<CompanyHit>>(10 * 60_000);

interface BrregEnhet {
  organisasjonsnummer: string;
  navn: string;
  organisasjonsform?: { kode?: string; beskrivelse?: string };
  forretningsadresse?: { kommune?: string; poststed?: string };
  beliggenhetsadresse?: { kommune?: string; poststed?: string };
  naeringskode1?: { kode?: string; beskrivelse?: string };
  registreringsdatoEnhetsregisteret?: string;
  oppstartsdato?: string;
  konkurs?: boolean;
  underAvvikling?: boolean;
  underTvangsavviklingEllerTvangsopplosning?: boolean;
  slettedato?: string;
  nedleggelsesdato?: string;
}

interface BrregPage {
  _embedded?: { enheter?: BrregEnhet[]; underenheter?: BrregEnhet[] };
  page?: { totalElements?: number };
}

export function mapEnhet(e: BrregEnhet, subunit: boolean): CompanyHit {
  const status: CompanyHit["status"] = e.slettedato || e.nedleggelsesdato
    ? "slettet"
    : e.konkurs
      ? "konkurs"
      : e.underAvvikling || e.underTvangsavviklingEllerTvangsopplosning
        ? "under avvikling"
        : "aktiv";
  const addr = e.forretningsadresse ?? e.beliggenhetsadresse;
  return {
    source: "brreg",
    id: `brreg:${e.organisasjonsnummer}`,
    name: e.navn,
    orgnr: e.organisasjonsnummer,
    orgForm: e.organisasjonsform?.beskrivelse ?? e.organisasjonsform?.kode,
    orgFormCode: e.organisasjonsform?.kode,
    municipality: addr?.kommune ?? addr?.poststed,
    industry: e.naeringskode1?.beskrivelse,
    industryCode: e.naeringskode1?.kode,
    registered: e.registreringsdatoEnhetsregisteret ?? e.oppstartsdato,
    active: status === "aktiv",
    status,
    subunit,
    url: `https://virksomhet.brreg.no/nb/oppslag/${subunit ? "underenheter" : "enheter"}/${e.organisasjonsnummer}`,
  };
}

async function fetchPage(kind: "enheter" | "underenheter", name: string, size: number): Promise<BrregPage> {
  const url = `${BASE}/${kind}?navn=${encodeURIComponent(name)}&size=${size}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new HttpError(res.status, `Enhetsregisteret svarte ${res.status}`);
  return (await res.json()) as BrregPage;
}

/** Søker i Enhetsregisteret etter enheter (og eventuelt underenheter) med navn som ligner. */
export async function searchCompanies(
  name: string,
  opts: { size?: number; includeSubunits?: boolean } = {},
): Promise<SourceResult<CompanyHit>> {
  const size = Math.min(Math.max(opts.size ?? 20, 1), 100);
  const key = `${name.toLowerCase()}|${size}|${opts.includeSubunits ? 1 : 0}`;
  return cache.wrap(key, async () => {
    try {
      const [main, sub] = await Promise.all([
        fetchPage("enheter", name, size),
        opts.includeSubunits ? fetchPage("underenheter", name, Math.min(size, 20)) : Promise.resolve<BrregPage>({}),
      ]);
      const hits = [
        ...(main._embedded?.enheter ?? []).map((e) => mapEnhet(e, false)),
        ...(sub._embedded?.underenheter ?? []).map((e) => mapEnhet(e, true)),
      ];
      const total = (main.page?.totalElements ?? 0) + (sub.page?.totalElements ?? 0);
      const truncated = total > hits.length;
      return {
        source: "brreg" as const,
        query: name,
        ok: true,
        total,
        ...(truncated
          ? { truncated: true, note: `Viser ${hits.length} av ${total} foretak fra Enhetsregisteret, de mest relevante først.` }
          : {}),
        hits,
      };
    } catch (e) {
      return { source: "brreg" as const, query: name, ok: false, error: errorMessage(e), hits: [] };
    }
  }, (r) => r.ok);
}

export async function getCompany(orgnr: string): Promise<CompanyHit | null> {
  const clean = orgnr.replace(/\s/g, "");
  const res = await fetchWithTimeout(`${BASE}/enheter/${clean}`);
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw new HttpError(res.status, `Enhetsregisteret svarte ${res.status}`);
  return mapEnhet((await res.json()) as BrregEnhet, false);
}

export function createBrregServer(): McpServer {
  const server = new McpServer({ name: "navnesok-brreg", version: "0.1.0" });
  registerBrregTools(server);
  return server;
}

export function registerBrregTools(server: McpServer): void {
  server.registerTool(
    "search_companies",
    {
      title: "Søk i Enhetsregisteret",
      description:
        "Søker etter norske foretak og organisasjoner i Enhetsregisteret (Brønnøysundregistrene) med navn som inneholder søketeksten. " +
        "Returnerer organisasjonsnummer, navn, organisasjonsform, kommune, næringskode og status (aktiv/konkurs/under avvikling/slettet). " +
        "Søket er et fritekstsøk på navn, ikke fonetisk; søk derfor også på stavevarianter selv.",
      inputSchema: {
        name: z.string().min(2).describe("Navnet eller ordet det skal søkes etter, f.eks. «Fjellbris»"),
        size: z.number().int().min(1).max(100).optional().describe("Maks antall treff (standard 20)"),
        includeSubunits: z.boolean().optional().describe("Ta også med underenheter (avdelinger/filialer)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ name, size, includeSubunits }) => toolResult(await searchCompanies(name, { size, includeSubunits })),
  );

  server.registerTool(
    "get_company",
    {
      title: "Hent foretak",
      description: "Henter én enhet fra Enhetsregisteret ut fra organisasjonsnummeret (9 siffer).",
      inputSchema: { orgnr: z.string().regex(/^\d{3}\s?\d{3}\s?\d{3}$/).describe("Organisasjonsnummer, 9 siffer") },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ orgnr }) => {
      try {
        const hit = await getCompany(orgnr);
        return toolResult({ found: hit !== null, company: hit });
      } catch (e) {
        return toolResult({ found: false, error: errorMessage(e) }, true);
      }
    },
  );

}
