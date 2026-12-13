import {
  checkRate,
  classCacheKey,
  clientIp,
  guardConfigFromEnv,
  suggestClasses,
  takeAiQuota,
  validateClassRequest,
  type ClassRequest,
  type ClassSuggestionResult,
} from "@navnesok/engine";
import { BodyTooLargeError, readJsonLimited } from "@/lib/body";
import { aiRun, getSettingsCached, resolveModels } from "@/lib/settings";
import { getStore } from "@/lib/store";
import { track } from "@/lib/stats";
import { API_TEXT, requestLang } from "@/lib/lang";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Største tillatte forespørsel (byte). En gyldig forespørsel er noen få hundre byte. */
const MAX_BODY = 8 * 1024;

/**
 * POST /api/classes
 * Body: { description, ai? }
 * Svar: ClassSuggestionResult (JSON) med foreslåtte Nice-klasser og offisielle betegnelser.
 */
export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  const lang = requestLang(request);
  const T = API_TEXT[lang];
  const store = getStore();
  const cfg = guardConfigFromEnv();

  let req: ClassRequest;
  try {
    const raw = (await readJsonLimited(request, MAX_BODY)) as Record<string, unknown> | null;
    req = validateClassRequest(lang === "en" ? { ...raw, lang } : raw);
  } catch (e) {
    if (e instanceof BodyTooLargeError) {
      track(store, { event: "classes", outcome: "invalid", error: "too_large" });
      return Response.json({ error: T.tooLarge }, { status: 413 });
    }
    track(store, { event: "classes", outcome: "invalid" });
    return Response.json({ error: e instanceof Error ? e.message : T.invalid }, { status: 400 });
  }

  const ip = clientIp(request.headers);
  const run = aiRun(resolveModels(await getSettingsCached(store)).classes);
  const model = run.label;
  const rate = await checkRate(store, cfg, ip).catch(() => ({ allowed: true as const }));
  if (!rate.allowed) {
    track(store, { event: "classes", outcome: "rate_limited", store: store.kind });
    return Response.json(
      { error: T.tooMany },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const cached = async (ai: boolean, notice?: string): Promise<Response | null> => {
    if (cfg.cacheTtlSeconds <= 0) return null;
    const hit = await store.get(classCacheKey(req.description, ai, model, lang)).catch(() => null);
    if (!hit) return null;
    track(store, { event: "classes", outcome: "cached", store: store.kind, durationMs: Date.now() - started });
    return Response.json({ ...(JSON.parse(hit) as ClassSuggestionResult), notice, cached: true }, {
      headers: { "Cache-Control": "no-store", "X-Navnesok-Cache": "hit" },
    });
  };

  // Cache først, så svar fra cachen ikke bruker av AI-kvoten.
  // Den engelske siden bruker alltid den utvidede vurderingen til klasseforslag: ordlisten for
  // regelbaserte forslag er norsk og kjenner ikke engelske beskrivelser.
  let ai = req.ai !== false || lang === "en";
  const fromCache = await cached(ai);
  if (fromCache) return fromCache;

  let notice: string | undefined;
  let quotaDenied = false;
  if (ai && run.aiAvailable) {
    const quota = await takeAiQuota(store, cfg, ip, "cls:").catch(() => ({ ai: true as const }));
    if (!quota.ai) {
      ai = false;
      notice = T.classQuota;
      quotaDenied = true;
      const ruleCached = await cached(false, notice);
      if (ruleCached) return ruleCached;
    }
  }
  const key = classCacheKey(req.description, ai, model, lang);

  try {
    const result = await suggestClasses({ ...req, ai }, { signal: request.signal, model: run.model, provider: run.provider, aiAvailable: run.aiAvailable });
    track(store, {
      event: "classes",
      outcome: "ok",
      durationMs: Date.now() - started,
      aiRequested: req.ai !== false,
      aiUsed: result.method === "ai",
      aiError: result.aiError,
      aiDenied: quotaDenied ? "quota" : undefined,
      method: result.method,
      classCount: result.suggestions.length,
      usage: result.usage,
      store: store.kind,
    }, model);
    const { usage: _usage, ...publicResult } = result;
    if (!result.aiError && cfg.cacheTtlSeconds > 0) {
      await store.set(key, JSON.stringify(publicResult), cfg.cacheTtlSeconds).catch(() => undefined);
    }
    return Response.json(
      {
        ...publicResult,
        notice: notice ?? (result.aiError || (lang === "en" && result.method === "rules") ? T.classAiFailed : undefined),
      },
      { headers: { "Cache-Control": "no-store", "X-Navnesok-Cache": "miss" } },
    );
  } catch (e) {
    track(store, { event: "classes", outcome: "error", error: e instanceof Error ? e.name : "unknown", store: store.kind });
    return Response.json({ error: T.classFailed }, { status: 500 });
  }
}
