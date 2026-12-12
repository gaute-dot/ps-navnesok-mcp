import { readFontFile } from "@/lib/fonts";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/font/<id>/<index>: en fontfil kopiert fra Google Fonts. Filene endres aldri, så de bufres lenge. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string; index: string }> }): Promise<Response> {
  const { id, index } = await ctx.params;
  const bytes = await readFontFile(getStore(), id, index).catch(() => null);
  if (!bytes) return new Response("Ikke funnet", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "font/woff2", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
