import { requireAdmin } from "@/lib/admin";
import { readStats, STATS_DAYS } from "@/lib/stats";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/stats?days=30: tellere per dag og tokens per modell. Bare for admin. */
export async function GET(request: Request): Promise<Response> {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const raw = Number(new URL(request.url).searchParams.get("days") ?? 30);
  const days = Number.isFinite(raw) ? Math.max(1, Math.min(STATS_DAYS, Math.floor(raw))) : 30;
  const store = getStore();
  const stats = await readStats(store, days);
  return Response.json({ ...stats, store: store.kind, maxDays: STATS_DAYS }, { headers: { "Cache-Control": "no-store" } });
}
