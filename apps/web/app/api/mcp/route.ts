import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  cacheableEvents,
  cacheKey,
  checkRate,
  clientIp,
  createRemoteMcpServer,
  guardConfigFromEnv,
  runSearch,
  summaryToLog,
  type SearchEvent,
  type SearchRunner,
  withMcpAccept,
} from "@navnesok/engine";
import { BodyTooLargeError, readJsonLimited } from "@/lib/body";
import { aiRun, getSettingsCached, resolveModels } from "@/lib/settings";
import { getStore } from "@/lib/store";
import { track } from "@/lib/stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Et regelbasert søk tar noen sekunder; domenesjekkene kan ta lenger tid.
export const maxDuration = 60;

/** Største tillatte forespørsel (byte). Et verktøykall er noen få hundre byte. */
const MAX_BODY = 32 * 1024;

/**
 * Kjører et regelbasert søk med nettstedets cache og minuttgrense. Grensen gjelder bare
 * søkene, ikke MCP-protokollens egne meldinger (initialize, tools/list).
 */
function searchRunner(ip: string): SearchRunner {
  return async (req) => {
    const store = getStore();
    const cfg = guardConfigFromEnv();
    const en = req.lang === "en";
    const rate = await checkRate(store, cfg, ip).catch(() => ({ allowed: true as const }));
    if (!rate.allowed) {
      track(store, { event: "search", via: "mcp", outcome: "rate_limited", store: store.kind });
      return {
        ok: false,
        error: en ? "Too many searches. Try again in a minute." : "For mange søk. Prøv igjen om et minutt.",
        retryAfterSeconds: rate.retryAfterSeconds,
      };
    }
    // Samme nøkkel som nettsidens søk uten AI, så de deler cache.
    const model = aiRun(resolveModels(await getSettingsCached(store)).search).label;
    const key = cacheKey(req, false, model);
    if (cfg.cacheTtlSeconds > 0) {
      const hit = await store.get(key).catch(() => null);
      if (hit) {
        track(store, { event: "search", via: "mcp", outcome: "cached", queryLength: req.query.length, aiRequested: false, store: store.kind });
        const events = (JSON.parse(hit) as SearchEvent[]).map((e) => (e.type === "done" ? { ...e, cached: true } : e));
        return { ok: true, events };
      }
    }
    const events: SearchEvent[] = [];
    try {
      const summary = await runSearch(req, (e) => events.push(e), { aiAvailable: false });
      await track(store, { event: "search", via: "mcp", outcome: "ok", queryLength: req.query.length, store: store.kind, ...summaryToLog(summary) });
      if (summary.cacheable && cfg.cacheTtlSeconds > 0) {
        await store.set(key, JSON.stringify(cacheableEvents(events)), cfg.cacheTtlSeconds).catch(() => undefined);
      }
      return { ok: true, events };
    } catch (e) {
      await track(store, { event: "search", via: "mcp", outcome: "error", error: e instanceof Error ? e.name : "unknown", store: store.kind });
      return { ok: false, error: en ? "The search failed. Try again later." : "Søket feilet. Prøv igjen senere." };
    }
  };
}

/**
 * POST /api/mcp: MCP over Streamable HTTP, uten sesjoner. AI-assistenter (Claude, ChatGPT, Mistral og andre)
 * kan legge til adressen som en tilkobling. Verktøyene: search_name og suggest_classes.
 */
async function handle(request: Request): Promise<Response> {
  let body: unknown;
  if (request.method === "POST") {
    try {
      body = await readJsonLimited(request, MAX_BODY);
    } catch (e) {
      const status = e instanceof BodyTooLargeError ? 413 : 400;
      return Response.json({ jsonrpc: "2.0", error: { code: -32700, message: "Invalid request" }, id: null }, { status });
    }
  }
  const siteUrl = process.env.SITE_URL ?? new URL(request.url).origin;
  const server = createRemoteMcpServer({ search: searchRunner(clientIp(request.headers)), siteUrl });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    // Kroppen er allerede lest (parsedBody), så forespørselen kan lages på nytt uten den.
    const headers = withMcpAccept(request.headers);
    const req = headers === request.headers ? request : new Request(request.url, { method: request.method, headers });
    return await transport.handleRequest(req, { parsedBody: body });
  } finally {
    // Svaret er ferdig skrevet (JSON, ikke strøm), så serveren kan lukkes.
    void server.close();
  }
}

export const POST = handle;

/** Uten sesjoner finnes det ingen strøm å åpne eller avslutte. */
export function GET(): Response {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
export const DELETE = GET;
