import { getSettingsCached, themeCss } from "@/lib/settings";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/theme.css: farger og font fra adminsiden, lagt over standarddesignet.
 * Bufres i ett minutt, så en endring vises for alle innen et par minutter.
 */
export async function GET(): Promise<Response> {
  let css = "/* standarddesign */\n";
  try {
    css = themeCss(await getSettingsCached(getStore()));
  } catch {
    // Uten lagring brukes standarddesignet.
  }
  return new Response(css, {
    headers: {
      "Content-Type": "text/css; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
