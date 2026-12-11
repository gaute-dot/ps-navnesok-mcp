import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SourceId } from "@navnesok/core";
import { createBrregServer, registerBrregTools } from "./servers/brreg";
import { createDomainsServer, registerDomainsTools } from "./servers/domains";
import { createNoridServer, registerNoridTools } from "./servers/norid";
import { createPatentstyretServer, registerPatentstyretTools } from "./servers/patentstyret";

export { createBrregServer, registerBrregTools, searchCompanies, getCompany, mapEnhet } from "./servers/brreg";
export {
  createPatentstyretServer,
  registerPatentstyretTools,
  searchTrademarks,
  mapTrademark,
  extractCases,
} from "./servers/patentstyret";
export { createNoridServer, registerNoridTools, checkNoDomains, noDomainsForName } from "./servers/norid";
export { createDomainsServer, registerDomainsTools, checkDomains } from "./servers/domains";
export { resetBootstrap, setDnsAvailableForTests } from "./servers/rdap";

/** Alle innebygde MCP-servere, nøklet på kilden de dekker. */
export const SERVER_FACTORIES: Record<SourceId, () => McpServer> = {
  patentstyret: createPatentstyretServer,
  brreg: createBrregServer,
  norid: createNoridServer,
  domains: createDomainsServer,
};

/** Én server med alle verktøyene, praktisk for Claude Desktop / Claude Code. */
export function createCombinedServer(): McpServer {
  const server = new McpServer({ name: "navnesok", version: "0.1.0" });
  registerPatentstyretTools(server);
  registerBrregTools(server);
  registerNoridTools(server);
  registerDomainsTools(server);
  return server;
}
