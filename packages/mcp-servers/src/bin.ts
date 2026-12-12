#!/usr/bin/env -S npx tsx
/**
 * Starter én av MCP-serverne over stdio, f.eks. for Claude Desktop eller Claude Code:
 *
 *   npx tsx packages/mcp-servers/src/bin.ts brreg
 *   npx tsx packages/mcp-servers/src/bin.ts all      # alle verktøy i én server
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createCombinedServer, SERVER_FACTORIES } from "./index";

const which = (process.argv[2] ?? "all") as keyof typeof SERVER_FACTORIES | "all";

async function main() {
  let server: McpServer;
  if (which === "all") {
    server = createCombinedServer();
  } else if (which in SERVER_FACTORIES) {
    server = SERVER_FACTORIES[which]();
  } else {
    console.error(`Ukjent server «${which}». Velg en av: all, ${Object.keys(SERVER_FACTORIES).join(", ")}`);
    process.exit(1);
  }
  await server.connect(new StdioServerTransport());
  console.error(`navnesok-mcp (${which}) kjører på stdio`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
