import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { clientIp, hashKey } from "@navnesok/engine";
import { getStore } from "./store";

/** Navnet på økt-informasjonskapselen. */
export const ADMIN_COOKIE = "navnesok_admin";
/** En innlogging varer i åtte timer. */
export const SESSION_SECONDS = 8 * 3600;
/** Høyst så mange innloggingsforsøk per IP per kvarter. */
const MAX_LOGIN_ATTEMPTS = 10;

/** Adminsiden er bare på når ADMIN_PASSWORD er satt (minst 12 tegn). */
export function adminConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.ADMIN_PASSWORD?.length ?? 0) >= 12;
}

/**
 * Nøkkelen øktene signeres med. Den er avledet av passordet, så alle økter blir ugyldige
 * når passordet byttes.
 */
function sessionKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  return createHash("sha256").update(`navnesok-admin-session:${env.ADMIN_PASSWORD ?? ""}`).digest();
}

const sha = (s: string) => createHash("sha256").update(s).digest();

/** Sammenligner passordet uten at tiden avslører hvor mye som stemte. */
export function passwordMatches(candidate: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!adminConfigured(env)) return false;
  return timingSafeEqual(sha(candidate), sha(env.ADMIN_PASSWORD!));
}

/** Lager en signert økt: «utløpstid.signatur». */
export function createSession(now = Date.now(), env: NodeJS.ProcessEnv = process.env): string {
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  const sig = createHmac("sha256", sessionKey(env)).update(String(expires)).digest("base64url");
  return `${expires}.${sig}`;
}

export function sessionValid(token: string | undefined, now = Date.now(), env: NodeJS.ProcessEnv = process.env): boolean {
  if (!token || !adminConfigured(env)) return false;
  const [expires, sig] = token.split(".");
  if (!expires || !sig || !/^\d+$/.test(expires) || Number(expires) * 1000 < now) return false;
  const expected = createHmac("sha256", sessionKey(env)).update(expires).digest();
  const given = Buffer.from(sig, "base64url");
  // Bare nøyaktig den kodingen som ble laget. Siste tegn har to ubrukte biter, så flere skrivemåter gir de samme bytene.
  if (given.toString("base64url") !== sig) return false;
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function cookie(request: Request, name: string): string | undefined {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure ? "; Secure" : ""}`;
}

export function clearedCookie(secure: boolean): string {
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}

export const isHttps = (request: Request) => new URL(request.url).protocol === "https:";

/**
 * Endringer må komme fra adminsiden selv. Nettleseren sender Origin på POST/PUT/DELETE;
 * en annen opprinnelse avvises (vern mot CSRF i tillegg til SameSite=Strict).
 */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.method === "GET";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Gir et feilsvar hvis forespørselen ikke kommer fra en innlogget admin, ellers null. */
export function requireAdmin(request: Request): Response | null {
  if (!adminConfigured()) return Response.json({ error: "Adminsiden er ikke slått på." }, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Ugyldig opprinnelse." }, { status: 403 });
  if (!sessionValid(cookie(request, ADMIN_COOKIE))) return Response.json({ error: "Ikke innlogget." }, { status: 401 });
  return null;
}

export function isLoggedIn(request: Request): boolean {
  return adminConfigured() && sessionValid(cookie(request, ADMIN_COOKIE));
}

export function originAllowed(request: Request): boolean {
  return sameOrigin(request);
}

/**
 * Teller innloggingsforsøk per IP (også vellykkede). Gir false når grensen er nådd.
 * Med Redis gjelder grensen på tvers av serverinstanser; uten Redis per instans.
 */
export async function loginAttemptAllowed(request: Request): Promise<boolean> {
  const key = `rl:admin:${hashKey(process.env.RATE_LIMIT_SALT ?? "navnesok", clientIp(request.headers))}`;
  const n = await getStore()
    .incr(key, 15 * 60)
    .catch(() => 0);
  return n <= MAX_LOGIN_ATTEMPTS;
}
