import {
  cacheableEvents,
  cacheKey,
  checkLimits,
  clientIp,
  guardConfigFromEnv,
  logSearch,
  runSearch,
  summaryToLog,
  validateRequest,
  type SearchEvent,
  type SearchRequest,
} from "@navnesok/engine";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Et AI-søk tar typisk 10–60 sekunder. Grensen må være tillatt av Vercel-planen.
export const maxDuration = 120;

const ndjson = (events: SearchEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

/**
 * POST /api/search
 * Body: { query, description?, niceClasses?, sources?, tlds?, ai? }
 * Svar: NDJSON-strøm med én SearchEvent per linje.
 */
export async function POST(request: Request): Promise<Response> {
  const store = getStore();
  const cfg = guardConfigFromEnv();

  let req: SearchRequest;
  try {
    req = validateRequest(await request.json());
  } catch (e) {
    logSearch({ event: "search", outcome: "invalid" });
    return Response.json({ error: e instanceof Error ? e.message : "Ugyldig forespørsel" }, { status: 400 });
  }

  // 1. Rate limiting
  let decision;
  try {
    decision = await checkLimits(store, cfg, clientIp(request.headers), req.ai !== false);
  } catch {
    decision = { allowed: true as const, ai: req.ai !== false };
  }
  if (!decision.allowed) {
    logSearch({ event: "search", outcome: "rate_limited", store: store.kind });
    return Response.json(
      { error: "For mange søk på kort tid. Vent litt og prøv igjen." },
      { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } },
    );
  }
  const notices: SearchEvent[] = [];
  if (req.ai !== false && !decision.ai) {
    notices.push({
      type: "error",
      recoverable: true,
      message:
        decision.aiDeniedReason === "global_quota"
          ? "Dagens kvote for AI-vurderinger er brukt opp. Viser regelbasert vurdering."
          : "Du har brukt opp dagens AI-vurderinger. Viser regelbasert vurdering.",
    });
    req = { ...req, ai: false };
  }

  // 2. Cache: samme søk spilles av fra cachen i stedet for å kjøre registersøk og AI på nytt.
  const key = cacheKey(req, req.ai !== false);
  if (cfg.cacheTtlSeconds > 0) {
    const hit = await store.get(key).catch(() => null);
    if (hit) {
      const events = (JSON.parse(hit) as SearchEvent[]).map((e) => (e.type === "done" ? { ...e, cached: true } : e));
      logSearch({ event: "search", outcome: "cached", queryLength: req.query.length, store: store.kind });
      return new Response(ndjson([...notices, ...events]), {
        headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Navnesok-Cache": "hit" },
      });
    }
  }

  // 3. Kjør søket og strøm hendelsene
  const encoder = new TextEncoder();
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());
  const recorded: SearchEvent[] = [];

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: SearchEvent) => {
        recorded.push(event);
        if (abort.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          // Klienten har lukket forbindelsen.
        }
      };
      notices.forEach(emit);
      try {
        const summary = await runSearch(req, emit, { signal: abort.signal });
        logSearch({
          event: "search",
          outcome: "ok",
          queryLength: req.query.length,
          aiDenied: decision.allowed && "aiDeniedReason" in decision ? decision.aiDeniedReason : undefined,
          store: store.kind,
          ...summaryToLog(summary),
        });
        if (summary.cacheable && cfg.cacheTtlSeconds > 0 && !abort.signal.aborted) {
          await store.set(key, JSON.stringify(cacheableEvents(recorded)), cfg.cacheTtlSeconds).catch(() => undefined);
        }
      } catch (e) {
        logSearch({ event: "search", outcome: "error", error: e instanceof Error ? e.name : "unknown", store: store.kind });
        emit({ type: "error", message: "Søket feilet uventet. Prøv igjen.", recoverable: false });
      } finally {
        try {
          controller.close();
        } catch {
          // allerede lukket
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
      "X-Navnesok-Cache": "miss",
    },
  });
}
