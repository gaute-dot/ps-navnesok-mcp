import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SourceId } from "@navnesok/core";
import { createBrregServer, registerBrregTools } from "./servers/brreg";
import { createDomainsServer, registerDomainsTools } from "./servers/domains";
import { createNoridServer, registerNoridTools } from "./servers/norid";
import { createNiceServer, registerNiceTools } from "./servers/nice";
import { createPatentstyretServer, registerPatentstyretTools } from "./servers/patentstyret";

export { createBrregServer, registerBrregTools, searchCompanies, getCompany, mapEnhet } from "./servers/brreg";
export {
  createPatentstyretServer,
  registerPatentstyretTools,
  searchTrademarks,
  mapTrademark,
  extractCases,
  registerTotal,
  PAGE_SIZE,
  DEFAULT_MAX_HITS,
} from "./servers/patentstyret";
export { createNoridServer, registerNoridTools, checkNoDomains, noDomainsForName } from "./servers/norid";
export { createDomainsServer, registerDomainsTools, checkDomains } from "./servers/domains";
export {
  createNiceServer,
  registerNiceTools,
  searchTerms,
  rankClasses,
  classDetail,
  findTerm,
  wordsMatch,
  NICE_TERM_COUNT,
  type NiceTerm,
  type NiceClassDetail,
  type RankedClass,
} from "./servers/nice";
export {
  checkDistinctiveness,
  type AbsoluteAssessment,
  type DistinctivenessFinding,
  type DistinctivenessIssue,
} from "./servers/distinctiveness";
export { resetBootstrap, setDnsAvailableForTests } from "./servers/rdap";

/** De innebygde MCP-serverne: én per kilde, pluss Nice-klassifikasjonen. */
export type ServerId = SourceId | "nice";

export const SERVER_FACTORIES: Record<ServerId, () => McpServer> = {
  patentstyret: createPatentstyretServer,
  brreg: createBrregServer,
  norid: createNoridServer,
  domains: createDomainsServer,
  nice: createNiceServer,
};

/** Én server med alle verktøyene, praktisk for Claude Desktop / Claude Code. */
export function createCombinedServer(): McpServer {
  const server = new McpServer({ name: "navnesok", version: "0.1.0" });
  registerPatentstyretTools(server);
  registerBrregTools(server);
  registerNoridTools(server);
  registerDomainsTools(server);
  registerNiceTools(server);
  return server;
}
