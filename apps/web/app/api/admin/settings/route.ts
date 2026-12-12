import { contrastProblems } from "@navnesok/core/theme";
import { BodyTooLargeError, readJsonLimited } from "@/lib/body";
import { requireAdmin } from "@/lib/admin";
import { cleanColors, getSettings, saveSettings } from "@/lib/settings";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

/** GET /api/admin/settings: lagrede innstillinger og hvilken lagring som brukes. */
export async function GET(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const store = getStore();
  const settings = await getSettings(store);
  return Response.json({ settings, store: store.kind, problems: contrastProblems(settings.colors) }, { headers: noStore });
}

/** PUT /api/admin/settings  Body: { colors: { "ps-moss-green": "#00342e", … } }. Erstatter fargene. */
export async function PUT(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  let body: { colors?: unknown };
  try {
    body = (await readJsonLimited(request, 16 * 1024)) as { colors?: unknown };
  } catch (e) {
    return Response.json({ error: "Ugyldig forespørsel." }, { status: e instanceof BodyTooLargeError ? 413 : 400 });
  }
  const store = getStore();
  const current = await getSettings(store);
  const colors = cleanColors(body.colors);
  const saved = await saveSettings(store, { ...current, colors });
  console.info(JSON.stringify({ event: "admin_settings", changed: "colors", count: Object.keys(colors).length }));
  return Response.json({ settings: saved, store: store.kind, problems: contrastProblems(colors) }, { headers: noStore });
}
