import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/** Pakker et resultat som MCP-verktøysvar: JSON som tekst og som strukturert innhold. */
export function toolResult(data: object, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data as Record<string, unknown>,
    ...(isError ? { isError: true } : {}),
  };
}
