import { readJsonLimited } from "@/lib/body";
import {
  adminConfigured,
  createSession,
  isHttps,
  loginAttemptAllowed,
  originAllowed,
  passwordMatches,
  sessionCookie,
} from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/admin/login  Body: { password }. Setter økt-informasjonskapselen ved riktig passord. */
export async function POST(request: Request): Promise<Response> {
  if (!adminConfigured()) return Response.json({ error: "Adminsiden er ikke slått på." }, { status: 404 });
  if (!originAllowed(request)) return Response.json({ error: "Ugyldig opprinnelse." }, { status: 403 });
  if (!(await loginAttemptAllowed(request))) {
    return Response.json({ error: "For mange forsøk. Vent et kvarter." }, { status: 429, headers: { "Retry-After": "900" } });
  }
  let password = "";
  try {
    const body = (await readJsonLimited(request, 1024)) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return Response.json({ error: "Ugyldig forespørsel." }, { status: 400 });
  }
  if (!passwordMatches(password)) {
    console.warn(JSON.stringify({ event: "admin_login", outcome: "failed" }));
    return Response.json({ error: "Feil passord." }, { status: 401 });
  }
  console.info(JSON.stringify({ event: "admin_login", outcome: "ok" }));
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(createSession(), isHttps(request)) } });
}
