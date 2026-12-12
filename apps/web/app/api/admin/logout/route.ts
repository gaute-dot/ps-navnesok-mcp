import { clearedCookie, isHttps, originAllowed } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/admin/logout. Sletter økt-informasjonskapselen. */
export async function POST(request: Request): Promise<Response> {
  if (!originAllowed(request)) return Response.json({ error: "Ugyldig opprinnelse." }, { status: 403 });
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearedCookie(isHttps(request)) } });
}
