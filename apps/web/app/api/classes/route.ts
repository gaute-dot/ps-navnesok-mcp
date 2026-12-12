import {
  checkLimits,
  classCacheKey,
  clientIp,
  guardConfigFromEnv,
  logSearch,
  suggestClasses,
  validateClassRequest,
  type ClassRequest,
  type ClassSuggestionResult,
} from "@navnesok/engine";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/classes
 * Body: { description, ai? }
 * Svar: ClassSuggestionResult (JSON) med foreslåtte Nice-klasser og offisielle betegnelser.
 */
export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  const store = getStore();
  const cfg = guardConfigFromEnv();

  let req: ClassRequest;
  try {
    req = validateClassRequest(await request.json());
  } catch (e) {
    logSearch({ event: "classes", outcome: "invalid" });
    return Response.json({ error: e instanceof Error ? e.message : "Ugyldig forespørsel" }, { status: 400 });
  }

  let decision;
  try {
    decision = await checkLimits(store, cfg, clientIp(request.headers), req.ai !== false, "cls:");
  } catch {
    decision = { allowed: true as const, ai: req.ai !== false };
  }
  if (!decision.allowed) {
    logSearch({ event: "classes", outcome: "rate_limited", store: store.kind });
    return Response.json(
      { error: "For mange forespørsler på kort tid. Vent litt og prøv igjen." },
      { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } },
    );
  }
  const ai = req.ai !== false && decision.ai;
  const notice =
    req.ai !== false && !decision.ai ? "Dagens kvote for AI-forslag er brukt opp. Forslagene er regelbaserte." : undefined;

  const key = classCacheKey(req.description, ai);
  if (cfg.cacheTtlSeconds > 0) {
    const hit = await store.get(key).catch(() => null);
    if (hit) {
      logSearch({ event: "classes", outcome: "cached", store: store.kind, durationMs: Date.now() - started });
      return Response.json({ ...(JSON.parse(hit) as ClassSuggestionResult), notice, cached: true }, {
        headers: { "Cache-Control": "no-store", "X-Navnesok-Cache": "hit" },
      });
    }
  }

  try {
    const result = await suggestClasses({ ...req, ai }, { signal: request.signal });
    logSearch({
      event: "classes",
      outcome: "ok",
      durationMs: Date.now() - started,
      aiRequested: req.ai !== false,
      aiUsed: result.method === "ai",
      aiError: result.aiError,
      method: result.method,
      classCount: result.suggestions.length,
      usage: result.usage,
      store: store.kind,
    });
    const { usage: _usage, ...publicResult } = result;
    if (!result.aiError && cfg.cacheTtlSeconds > 0) {
      await store.set(key, JSON.stringify(publicResult), cfg.cacheTtlSeconds).catch(() => undefined);
    }
    return Response.json(
      { ...publicResult, notice: notice ?? (result.aiError ? "AI-forslag var ikke tilgjengelig. Forslagene er regelbaserte." : undefined) },
      { headers: { "Cache-Control": "no-store", "X-Navnesok-Cache": "miss" } },
    );
  } catch (e) {
    logSearch({ event: "classes", outcome: "error", error: e instanceof Error ? e.name : "unknown", store: store.kind });
    return Response.json({ error: "Klasseforslaget feilet. Prøv igjen." }, { status: 500 });
  }
}
