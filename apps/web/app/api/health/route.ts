import { adminConfigured } from "@/lib/admin";
import { timingSafeEqual } from "node:crypto";
import { FallbackStore, PROVIDERS, checkRate, clientIp, getHub, guardConfigFromEnv, storeEnvInfo } from "@navnesok/engine";
import { aiRun, getSettingsCached, resolveModels } from "@/lib/settings";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * Viser om tjenesten kjører og hva som er satt opp, uten å avsløre nøkler.
 * Med ?deep=1 sjekkes også at MCP-serverne svarer og at lagringen virker.
 * Svarer 200 når søk kan kjøres, 503 ellers.
 *
 * Den dype sjekken kobler til MCP-serverne og skriver til lagringen. Den har derfor samme
 * minuttgrense som søk, og krever HEALTH_CHECK_TOKEN (header x-health-token eller ?token=) når
 * variabelen er satt.
 */
function tokenOk(request: Request, url: URL): boolean {
  const expected = process.env.HEALTH_CHECK_TOKEN;
  if (!expected) return true;
  const given = request.headers.get("x-health-token") ?? url.searchParams.get("token") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const deep = url.searchParams.get("deep") === "1";
  const store = getStore();
  if (deep) {
    if (!tokenOk(request, url)) {
      return Response.json({ error: "Den dype sjekken krever HEALTH_CHECK_TOKEN." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    const rate = await checkRate(store, guardConfigFromEnv(), clientIp(request.headers)).catch(() => ({ allowed: true as const }));
    if (!rate.allowed) {
      return Response.json(
        { error: "For mange forespørsler." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" } },
      );
    }
  }
  const env = storeEnvInfo();
  const refs = resolveModels(await getSettingsCached(store));
  const search = aiRun(refs.search);
  const classes = aiRun(refs.classes);
  const body: Record<string, unknown> = {
    status: "ok",
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev",
    region: process.env.VERCEL_REGION ?? null,
    config: {
      // AI er på når leverandøren som vurderer søk, er satt opp.
      ai: search.aiAvailable,
      patentstyretKey: Boolean(process.env.PATENTSTYRET_API_KEY),
      store: store.kind,
      // Uten eget salt er hashede IP-adresser lettere å gjette (se README).
      rateLimitSalt: Boolean(process.env.RATE_LIMIT_SALT),
      admin: adminConfigured(),
      models: { search: search.label, classes: classes.label },
      // Leverandørene som har nøkkel eller adresse. Bare navn, aldri verdier.
      providers: PROVIDERS.filter((p) => aiRun({ provider: p.id, model: "x" }).aiAvailable).map((p) => p.id),
      // Bare variabelnavn, aldri verdier: gjør det mulig å se hvorfor Redis ikke brukes.
      storeVars: env.found,
      ...(env.using ? { storeUsing: env.using.url } : {}),
      ...(env.warning ? { storeWarning: env.warning } : {}),
    },
  };

  let healthy = true;
  if (deep) {
    const checks: Record<string, unknown> = {};
    try {
      const hub = await getHub();
      checks.mcpTools = hub.listTools().length;
    } catch (e) {
      healthy = false;
      checks.mcp = `feil (${e instanceof Error ? e.name : "ukjent"})`;
    }
    // Redis testes direkte: FallbackStore skjuler Redis-feil ved å bruke minnet i stedet.
    const target = store instanceof FallbackStore ? store.primary : store;
    try {
      const key = `health:${Date.now()}`;
      await target.set(key, "1", 30);
      const ok = (await target.get(key)) === "1";
      checks.store = ok ? (target.kind === "redis" ? "ok" : "ok (bare minne, ikke delt)") : "feil";
    } catch (e) {
      // Bare feiltypen, ikke meldingen (den kan inneholde adressen).
      checks.store = `feil: Redis svarte ikke (${e instanceof Error ? e.name : "ukjent"})`;
      healthy = false;
    }
    body.checks = checks;
  }

  if (!healthy) body.status = "degraded";
  return Response.json(body, { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
