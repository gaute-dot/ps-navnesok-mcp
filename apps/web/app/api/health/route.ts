import { FallbackStore, aiConfigured, getHub, storeEnvInfo } from "@navnesok/engine";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * Viser om tjenesten kjører og hva som er satt opp, uten å avsløre nøkler.
 * Med ?deep=1 sjekkes også at MCP-serverne svarer og at lagringen virker.
 * Svarer 200 når søk kan kjøres, 503 ellers.
 */
export async function GET(request: Request): Promise<Response> {
  const deep = new URL(request.url).searchParams.get("deep") === "1";
  const store = getStore();
  const env = storeEnvInfo();
  const body: Record<string, unknown> = {
    status: "ok",
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev",
    region: process.env.VERCEL_REGION ?? null,
    config: {
      ai: aiConfigured(),
      patentstyretKey: Boolean(process.env.PATENTSTYRET_API_KEY),
      store: store.kind,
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
      checks.mcp = e instanceof Error ? e.message : "feil";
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
