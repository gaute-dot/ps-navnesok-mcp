import { BodyTooLargeError, readJsonLimited } from "@/lib/body";
import { requireAdmin } from "@/lib/admin";
import { copyGoogleFont, FontCopyError } from "@/lib/fonts";
import { getSettings, saveSettings } from "@/lib/settings";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** POST /api/admin/font  Body: { family }. Kopierer fonten fra Google Fonts og tar den i bruk. */
export async function POST(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  let family = "";
  try {
    const body = (await readJsonLimited(request, 1024)) as { family?: unknown };
    family = typeof body.family === "string" ? body.family : "";
  } catch (e) {
    return Response.json({ error: "Ugyldig forespørsel." }, { status: e instanceof BodyTooLargeError ? 413 : 400 });
  }
  const store = getStore();
  try {
    const font = await copyGoogleFont(family, store);
    const saved = await saveSettings(store, { ...(await getSettings(store)), font });
    console.info(JSON.stringify({ event: "admin_settings", changed: "font", files: new Set(font.faces.map((f) => f.index)).size }));
    return Response.json({ settings: saved, store: store.kind });
  } catch (e) {
    const message = e instanceof FontCopyError ? e.message : "Fonten kunne ikke hentes. Prøv igjen.";
    console.warn(JSON.stringify({ event: "admin_font", outcome: "failed", error: e instanceof Error ? e.name : "unknown" }));
    return Response.json({ error: message }, { status: e instanceof FontCopyError ? 400 : 502 });
  }
}

/** DELETE /api/admin/font. Går tilbake til Roboto. */
export async function DELETE(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const store = getStore();
  const { font: _removed, ...rest } = await getSettings(store);
  const saved = await saveSettings(store, rest);
  return Response.json({ settings: saved, store: store.kind });
}
