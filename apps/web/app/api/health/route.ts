import { aiConfigured, getHub } from "@navnesok/engine";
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
  const body: Record<string, unknown> = {
    status: "ok",
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev",
    region: process.env.VERCEL_REGION ?? null,
    config: {
      ai: aiConfigured(),
      patentstyretKey: Boolean(process.env.PATENTSTYRET_API_KEY),
      store: store.kind,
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
    try {
      const key = `health:${Date.now()}`;
      await store.set(key, "1", 30);
      checks.store = (await store.get(key)) === "1" ? "ok" : "feil";
    } catch {
      checks.store = "feil";
    }
    body.checks = checks;
  }

  if (!healthy) body.status = "degraded";
  return Response.json(body, { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
