import { contrastProblems } from "@navnesok/core/theme";
import { aiConfigured, CLAUDE_MODELS, DEFAULT_MODEL } from "@navnesok/engine";
import { BodyTooLargeError, readJsonLimited } from "@/lib/body";
import { requireAdmin } from "@/lib/admin";
import { cleanAi, cleanColors, getSettings, resolveModels, saveSettings, type SiteSettings } from "@/lib/settings";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** GET /api/admin/settings: lagrede innstillinger og hvilken lagring som brukes. */
export async function GET(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const store = getStore();
  return Response.json(view(await getSettings(store), store.kind), { headers: noStore });
}

/** Det adminsiden trenger: innstillingene, modellene som kan velges og hvilke som er i bruk. */
function view(settings: SiteSettings, store: "redis" | "memory") {
  return {
    settings,
    store,
    problems: contrastProblems(settings.colors),
    ai: {
      configured: aiConfigured(),
      models: CLAUDE_MODELS,
      defaultModel: process.env.NAVNESOK_MODEL || DEFAULT_MODEL,
      inUse: resolveModels(settings),
    },
  };
}

/**
 * PUT /api/admin/settings
 * Body: { colors?: { "ps-moss-green": "#00342e", … }, ai?: { searchModel?, classModel? } }.
 * Bare delene som er med, endres. colors erstatter alle fargene; ai erstatter modellvalgene.
 */
export async function PUT(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  let body: { colors?: unknown; ai?: unknown };
  try {
    body = (await readJsonLimited(request, 16 * 1024)) as { colors?: unknown; ai?: unknown };
  } catch (e) {
    return Response.json({ error: "Ugyldig forespørsel." }, { status: e instanceof BodyTooLargeError ? 413 : 400 });
  }
  if (!body || typeof body !== "object") return Response.json({ error: "Ugyldig forespørsel." }, { status: 400 });
  const store = getStore();
  const next: SiteSettings = { ...(await getSettings(store)) };
  const changed: string[] = [];
  if ("colors" in body) {
    next.colors = cleanColors(body.colors);
    changed.push("colors");
  }
  if ("ai" in body) {
    const ai = cleanAi(body.ai);
    if (ai) next.ai = ai;
    else delete next.ai;
    changed.push("ai");
  }
  const saved = await saveSettings(store, next);
  console.info(JSON.stringify({ event: "admin_settings", changed: changed.join(",") || "none" }));
  return Response.json(view(saved, store.kind), { headers: noStore });
}
