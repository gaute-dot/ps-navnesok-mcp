import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { SERVER_FACTORIES, type ServerId } from "@navnesok/mcp-servers";

/** Et verktøy slik motoren ser det: navnerommet er serveren det kommer fra. */
export interface HubTool {
  /** Navn som brukes mot Claude, f.eks. `brreg__search_companies`. */
  qualifiedName: string;
  serverId: string;
  name: string;
  description: string;
  inputSchema: Tool["inputSchema"];
}

export interface RemoteServerConfig {
  id: string;
  url: string;
  headers?: Record<string, string>;
}

export interface ToolCallOutcome {
  ok: boolean;
  data: unknown;
  text: string;
}

const SEP = "__";
/** Største lengde på et verktøynavn i Claude-API-et. */
const MAX_TOOL_NAME = 64;

/**
 * Kobler motoren til MCP-serverne. De innebygde serverne kjører i samme
 * prosess (InMemoryTransport), men går gjennom den samme MCP-protokollen som
 * eksterne servere, slik at de kan byttes ut eller flyttes ut uten kodeendring.
 */
export class McpHub {
  private clients = new Map<string, Client>();
  private tools: HubTool[] = [];

  static async create(opts: { builtin?: ServerId[]; remote?: RemoteServerConfig[] } = {}): Promise<McpHub> {
    const hub = new McpHub();
    const builtin = opts.builtin ?? (Object.keys(SERVER_FACTORIES) as ServerId[]);
    await Promise.all(builtin.map((id) => hub.connectBuiltin(id)));
    for (const r of opts.remote ?? []) {
      try {
        await hub.connectRemote(r);
      } catch (e) {
        console.warn(`[navnesok] Kunne ikke koble til ekstern MCP-server ${r.id}:`, e);
      }
    }
    return hub;
  }

  private async connectBuiltin(id: ServerId): Promise<void> {
    const server = SERVER_FACTORIES[id]();
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: "navnesok-engine", version: "0.1.0" });
    await client.connect(clientSide);
    await this.register(id, client);
  }

  private async connectRemote(cfg: RemoteServerConfig): Promise<void> {
    const transport = new StreamableHTTPClientTransport(new URL(cfg.url), {
      requestInit: { headers: cfg.headers },
    });
    const client = new Client({ name: "navnesok-engine", version: "0.1.0" });
    await client.connect(transport);
    await this.register(cfg.id, client);
  }

  private async register(serverId: string, client: Client): Promise<void> {
    this.clients.set(serverId, client);
    const { tools } = await client.listTools();
    for (const t of tools) {
      this.tools.push({
        qualifiedName: this.uniqueName(`${serverId}${SEP}${t.name}`),
        serverId,
        name: t.name,
        description: t.description ?? t.title ?? t.name,
        inputSchema: t.inputSchema,
      });
    }
  }

  /**
   * Verktøynavn sendt til modellen kan være høyst 64 tegn. Lange navn kortes ned; hvis to
   * verktøy da får samme navn, får det siste et løpenummer, så ingen kall går til feil verktøy.
   */
  private uniqueName(full: string): string {
    const taken = new Set(this.tools.map((t) => t.qualifiedName));
    let name = full.slice(0, MAX_TOOL_NAME);
    for (let i = 2; taken.has(name); i++) {
      const suffix = `_${i}`;
      name = full.slice(0, MAX_TOOL_NAME - suffix.length) + suffix;
    }
    if (name !== full) console.warn(`[navnesok] Verktøynavnet «${full}» er for langt eller i bruk og heter nå «${name}».`);
    return name;
  }

  listTools(): HubTool[] {
    // Fast rekkefølge, slik at verktøylisten (og dermed prompt-cachen) er stabil.
    return [...this.tools].sort((a, b) => a.qualifiedName.localeCompare(b.qualifiedName));
  }

  hasServer(id: string): boolean {
    return this.clients.has(id);
  }

  async call(serverId: string, name: string, args: Record<string, unknown>): Promise<ToolCallOutcome> {
    const client = this.clients.get(serverId);
    if (!client) return { ok: false, data: null, text: `Ukjent MCP-server: ${serverId}` };
    try {
      const res = await client.callTool({ name, arguments: args });
      const content = Array.isArray(res.content) ? res.content : [];
      const text = content
        .filter((c): c is { type: "text"; text: string } => (c as { type?: string }).type === "text")
        .map((c) => c.text)
        .join("\n");
      let data: unknown = res.structuredContent;
      if (data === undefined) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }
      return { ok: !res.isError, data, text };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, data: null, text: msg };
    }
  }

  async callQualified(qualifiedName: string, args: Record<string, unknown>): Promise<ToolCallOutcome & { tool?: HubTool }> {
    const tool = this.tools.find((t) => t.qualifiedName === qualifiedName);
    if (!tool) return { ok: false, data: null, text: `Ukjent verktøy: ${qualifiedName}` };
    return { ...(await this.call(tool.serverId, tool.name, args)), tool };
  }

  async close(): Promise<void> {
    await Promise.all([...this.clients.values()].map((c) => c.close().catch(() => undefined)));
    this.clients.clear();
    this.tools = [];
  }
}

/** Leser eksterne MCP-servere fra miljøet. Patentstyrets egen MCP-server kobles på når nøkkel finnes. */
export function remoteServersFromEnv(env: NodeJS.ProcessEnv = process.env): RemoteServerConfig[] {
  const out: RemoteServerConfig[] = [];
  if (env.PATENTSTYRET_MCP_URL && env.PATENTSTYRET_API_KEY) {
    out.push({
      id: "patentstyret_official",
      url: env.PATENTSTYRET_MCP_URL,
      headers: { "Ocp-Apim-Subscription-Key": env.PATENTSTYRET_API_KEY },
    });
  }
  if (env.NAVNESOK_REMOTE_MCP) {
    try {
      const extra = JSON.parse(env.NAVNESOK_REMOTE_MCP) as RemoteServerConfig[];
      out.push(...extra.filter((r) => r.id && r.url));
    } catch {
      console.warn("[navnesok] NAVNESOK_REMOTE_MCP er ikke gyldig JSON og ignoreres");
    }
  }
  return out;
}
