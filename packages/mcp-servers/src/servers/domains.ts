import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  DEFAULT_TLDS,
  domainLabels,
  errorMessage,
  isValidLabel,
  mapLimit,
  type DomainHit,
  type SourceResult,
} from "@navnesok/core";
import { dnsLookup, rdapLookup, rdapServerFor } from "./rdap";
import { toolResult } from "./util";

/**
 * Sjekker domener på tvers av toppdomener med RDAP. Hvilken RDAP-server som
 * gjelder for hvert toppdomene, hentes fra IANAs offisielle bootstrap-liste.
 * For toppdomener uten RDAP brukes DNS som reserve.
 */
export async function checkDomains(label: string, tlds: string[] = DEFAULT_TLDS): Promise<SourceResult<DomainHit>> {
  const { ascii } = domainLabels(label.replace(/\.[a-z]+$/i, ""));
  if (!isValidLabel(ascii)) {
    return { source: "domains", query: label, ok: false, error: "Ugyldig domenenavn", hits: [] };
  }
  const wanted = [...new Set(tlds.map((t) => t.replace(/^\./, "").toLowerCase()))].filter((t) => t !== "no");
  try {
    const hits = await mapLimit(wanted, 4, async (tld) => {
      const domain = `${ascii}.${tld}`;
      const server = await rdapServerFor(tld).catch(() => undefined);
      if (server) {
        const viaRdap = await rdapLookup(server, domain, "domains");
        if (viaRdap.status !== "unknown") return viaRdap;
        const viaDns = await dnsLookup(domain);
        return viaDns.status !== "unknown" ? viaDns : viaRdap;
      }
      return dnsLookup(domain);
    });
    return { source: "domains", query: ascii, ok: true, total: hits.length, hits };
  } catch (e) {
    return { source: "domains", query: ascii, ok: false, error: errorMessage(e), hits: [] };
  }
}

export function createDomainsServer(): McpServer {
  const server = new McpServer({ name: "navnesok-domains", version: "0.1.0" });
  registerDomainsTools(server);
  return server;
}

export function registerDomainsTools(server: McpServer): void {
  server.registerTool(
    "check_domains",
    {
      title: "Sjekk domener i andre toppdomener",
      description:
        "Sjekker om et domenenavn er ledig i flere toppdomener (.com, .net, .org, .eu, .se, .dk, .io, .ai m.fl.) via RDAP " +
        "(IANAs offisielle liste over registerservere), med DNS som reserve der toppdomenet ikke har RDAP. " +
        "Bruk check_no_domains (Norid) for .no.",
      inputSchema: {
        label: z.string().min(1).describe("Domenenavnet uten toppdomene, f.eks. «fjellbris»"),
        tlds: z
          .array(z.string().regex(/^\.?[a-z]{2,24}$/i))
          .max(30)
          .optional()
          .describe(`Toppdomener som skal sjekkes (standard: ${DEFAULT_TLDS.join(", ")})`),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ label, tlds }) => toolResult(await checkDomains(label, tlds)),
  );

}
