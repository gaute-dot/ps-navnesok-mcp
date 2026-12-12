import { contrastProblems } from "@navnesok/core/theme";
import { CLAUDE_MODELS, DEFAULT_MODEL, PROVIDERS, providerAvailable } from "@navnesok/engine";
import { BodyTooLargeError, readJsonLimited } from "@/lib/body";
import { requireAdmin } from "@/lib/admin";
import { aiRun, cleanAi, cleanColors, getSettings, resolveModels, saveSettings, type SiteSettings } from "@/lib/settings";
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
      configured: providerAvailable("anthropic"),
      models: CLAUDE_MODELS,
      defaultModel: process.env.NAVNESOK_MODEL || DEFAULT_MODEL,
      // Bare navnene på miljøvariablene og om de er satt, aldri verdiene.
      providers: PROVIDERS.map((p) => ({
        id: p.id,
        label: p.label,
        note: p.note,
        keyEnv: p.keyEnv,
        baseUrlEnv: p.baseUrlEnv,
        configured: providerAvailable(p.id),
      })),
      inUse: inUse(settings),
    },
  };
}

function inUse(settings: SiteSettings) {
  const refs = resolveModels(settings);
  const describe = (ref: (typeof refs)["search"]) => ({ ...ref, label: aiRun(ref).label, available: aiRun(ref).aiAvailable });
  return { search: describe(refs.search), classes: describe(refs.classes) };
}

/**
 * PUT /api/admin/settings
 * Body: { colors?: { "ps-moss-green": "#00342e", … }, ai?: { searchProvider?, searchModel?, classProvider?, classModel? } }.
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
