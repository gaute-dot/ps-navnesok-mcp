import { ReportValidationError, buildReport, checkLimits, clientIp, guardConfigFromEnv, validateReport } from "@navnesok/engine";
import { BodyTooLargeError, readTextLimited } from "@/lib/body";
import { getStore } from "@/lib/store";
import { track } from "@/lib/stats";
import { API_TEXT, requestLang } from "@/lib/lang";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Største tillatte forespørsel (byte). Et søk med mange treff er godt under dette. */
const MAX_BODY = 2 * 1024 * 1024;

/**
 * POST /api/report
 * Body: resultatet av et søk slik nettleseren har det (se reportSchema).
 * Svar: PDF-rapport (application/pdf). Søket kjøres ikke på nytt.
 */
export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  const store = getStore();
  const lang = requestLang(request);
  const T = API_TEXT[lang];

  let raw: string;
  try {
    raw = await readTextLimited(request, MAX_BODY);
  } catch (e) {
    if (e instanceof BodyTooLargeError) return Response.json({ error: T.reportTooLarge }, { status: 413 });
    throw e;
  }

  let data;
  try {
    data = validateReport(JSON.parse(raw));
  } catch (e) {
    const field = e instanceof ReportValidationError ? e.path : "json";
    track(store, { event: "report", outcome: "invalid", error: field });
    return Response.json({ error: T.reportInvalid(field) }, { status: 400 });
  }

  let decision;
  try {
    decision = await checkLimits(store, guardConfigFromEnv(), clientIp(request.headers), false, "pdf:");
  } catch {
    decision = { allowed: true as const, ai: false };
  }
  if (!decision.allowed) {
    track(store, { event: "report", outcome: "rate_limited", store: store.kind });
    return Response.json(
      { error: T.tooMany },
      { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } },
    );
  }

  try {
    const pdf = await buildReport(data, new Date(), lang);
    track(store, { event: "report", outcome: "ok", durationMs: Date.now() - started, store: store.kind });
    const file = `navnesok-${data.query.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "rapport"}${lang === "en" ? "-en" : ""}.pdf`;
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    track(store, { event: "report", outcome: "error", error: e instanceof Error ? e.name : "unknown", store: store.kind });
    return Response.json({ error: T.reportFailed }, { status: 500 });
  }
}
