import {
  cacheableEvents,
  cacheKey,
  checkRate,
  clientIp,
  guardConfigFromEnv,
  runSearch,
  summaryToLog,
  takeAiQuota,
  validateRequest,
  type SearchEvent,
  type SearchRequest,
} from "@navnesok/engine";
import { BodyTooLargeError, readJsonLimited } from "@/lib/body";
import { aiRun, getSettingsCached, resolveModels } from "@/lib/settings";
import { getStore } from "@/lib/store";
import { track } from "@/lib/stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Et AI-søk tar typisk 10–60 sekunder. Grensen må være tillatt av Vercel-planen.
export const maxDuration = 120;

/** Største tillatte forespørsel (byte). En gyldig forespørsel er noen få hundre byte. */
const MAX_BODY = 16 * 1024;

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
    req = validateRequest(await readJsonLimited(request, MAX_BODY));
  } catch (e) {
    if (e instanceof BodyTooLargeError) {
      track(store, { event: "search", outcome: "invalid", error: "too_large" });
      return Response.json({ error: "Forespørselen er for stor." }, { status: 413 });
    }
    track(store, { event: "search", outcome: "invalid" });
    return Response.json({ error: e instanceof Error ? e.message : "Ugyldig forespørsel" }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  const run = aiRun(resolveModels(await getSettingsCached(store)).search);
  const model = run.label;

  // 1. Minuttgrense (gjelder også svar fra cachen)
  const rate = await checkRate(store, cfg, ip).catch(() => ({ allowed: true as const }));
  if (!rate.allowed) {
    track(store, { event: "search", outcome: "rate_limited", store: store.kind });
    return Response.json(
      { error: "For mange søk på kort tid. Vent litt og prøv igjen." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const cached = async (r: SearchRequest, notices: SearchEvent[] = []): Promise<Response | null> => {
    if (cfg.cacheTtlSeconds <= 0) return null;
    const hit = await store.get(cacheKey(r, r.ai !== false, model)).catch(() => null);
    if (!hit) return null;
    const events = (JSON.parse(hit) as SearchEvent[]).map((e) => (e.type === "done" ? { ...e, cached: true } : e));
    track(store, { event: "search", outcome: "cached", queryLength: r.query.length, aiRequested: r.ai !== false, store: store.kind });
    return new Response(ndjson([...notices, ...events]), {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Navnesok-Cache": "hit" },
    });
  };

  // 2. Cache først: et svar fra cachen kjører verken registersøk eller AI, og bruker ikke av AI-kvoten.
  const fromCache = await cached(req);
  if (fromCache) return fromCache;

  // 3. AI-kvoten trekkes bare når AI-en faktisk skal kjøre.
  let aiDenied: "ip_quota" | "global_quota" | undefined;
  const notices: SearchEvent[] = [];
  if (req.ai !== false && run.aiAvailable) {
    const quota = await takeAiQuota(store, cfg, ip).catch(() => ({ ai: true as const }));
    if (!quota.ai) {
      aiDenied = quota.aiDeniedReason;
      notices.push({
        type: "error",
        recoverable: true,
        message:
          aiDenied === "global_quota"
            ? "Dagens kvote for utvidede vurderinger er brukt opp. Viser regelbasert vurdering."
            : "Du har brukt opp dagens utvidede vurderinger. Viser regelbasert vurdering.",
      });
      req = { ...req, ai: false };
      // Et regelbasert svar på samme søk kan ligge i cachen.
      const ruleCached = await cached(req, notices);
      if (ruleCached) return ruleCached;
    }
  }
  const key = cacheKey(req, req.ai !== false, model);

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
        const summary = await runSearch(req, emit, { signal: abort.signal, model: run.model, provider: run.provider, aiAvailable: run.aiAvailable });
        await track(store, {
          event: "search",
          outcome: "ok",
          queryLength: req.query.length,
          aiDenied,
          store: store.kind,
          ...summaryToLog(summary),
        }, model);
        if (summary.cacheable && cfg.cacheTtlSeconds > 0 && !abort.signal.aborted) {
          await store.set(key, JSON.stringify(cacheableEvents(recorded)), cfg.cacheTtlSeconds).catch(() => undefined);
        }
      } catch (e) {
        await track(store, { event: "search", outcome: "error", error: e instanceof Error ? e.name : "unknown", store: store.kind });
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
