import { createHash } from "node:crypto";
import type { SearchEvent, SearchRequest } from "../types";
import type { KvStore } from "./store";

/**
 * Rate limiting og cache for /api/search.
 *
 * Rate limiting skjer i tre lag:
 * 1. Hard grense per IP per minutt (beskytter mot skript). Over grensen: 429.
 * 2. Daglig AI-kvote per IP. Over kvoten kjører søket videre uten AI.
 * 3. Valgfritt globalt tak på antall AI-søk per døgn (beskytter AI-budsjettet).
 *
 * IP-adresser lagres aldri i klartekst: nøkkelen er en saltet SHA-256-hash. Saltet kombineres
 * med datoen, så samme IP gir en ny hash hver dag (tellerne lever uansett høyst et døgn).
 */
export interface GuardConfig {
  perMinute: number;
  aiPerDay: number;
  aiGlobalPerDay?: number;
  cacheTtlSeconds: number;
  salt: string;
}

export function guardConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GuardConfig {
  const num = (v: string | undefined, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : d;
  };
  return {
    perMinute: num(env.RATE_LIMIT_PER_MINUTE, 10),
    aiPerDay: num(env.AI_SEARCHES_PER_IP_PER_DAY, 40),
    aiGlobalPerDay: env.AI_SEARCHES_GLOBAL_PER_DAY ? num(env.AI_SEARCHES_GLOBAL_PER_DAY, 0) : undefined,
    cacheTtlSeconds: num(env.SEARCH_CACHE_TTL_SECONDS, 3600),
    // Uten eget salt brukes en fast verdi: hashen er da fortsatt ikke klartekst, men lettere å gjette.
    salt: env.RATE_LIMIT_SALT ?? "navnesok",
  };
}

export function hashKey(salt: string, value: string): string {
  return createHash("sha256").update(`${salt}:${value}`).digest("hex").slice(0, 32);
}

/**
 * Klientens IP bak Vercel eller en proxy. Vercel setter x-vercel-forwarded-for og x-real-ip selv.
 * Kjører appen uten proxy foran, kan klienten forfalske X-Forwarded-For.
 */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

const day = () => new Date().toISOString().slice(0, 10);

/** Hash av IP-adressen med salt og dato: kan ikke kobles mellom dager. */
function ipKey(cfg: GuardConfig, ip: string, date = day()): string {
  return hashKey(`${cfg.salt}:${date}`, ip);
}
const minute = () => Math.floor(Date.now() / 60_000);

export type GuardDecision =
  | { allowed: false; retryAfterSeconds: number }
  | { allowed: true; ai: boolean; aiDeniedReason?: "ip_quota" | "global_quota" };

/** Hard grense per IP per minutt (gjelder alle forespørsler, også de som besvares fra cachen). */
export async function checkRate(
  store: KvStore,
  cfg: GuardConfig,
  ip: string,
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  if (cfg.perMinute > 0) {
    const n = await store.incr(`rl:m:${ipKey(cfg, ip)}:${minute()}`, 70);
    if (n > cfg.perMinute) return { allowed: false, retryAfterSeconds: 60 - (Math.floor(Date.now() / 1000) % 60) };
  }
  return { allowed: true };
}

/**
 * Trekker ett AI-kall fra kvotene (per IP og globalt). Kalles først når AI-en faktisk skal kjøres,
 * slik at svar fra cachen ikke bruker av kvoten.
 * `bucket` skiller kvotene for ulike funksjoner (for eksempel «cls:» for klasseforslag).
 */
export async function takeAiQuota(
  store: KvStore,
  cfg: GuardConfig,
  ip: string,
  bucket = "",
): Promise<{ ai: true } | { ai: false; aiDeniedReason: "ip_quota" | "global_quota" }> {
  const today = day();
  if (cfg.aiPerDay > 0) {
    const n = await store.incr(`rl:ai:${bucket}${ipKey(cfg, ip, today)}:${today}`, 26 * 3600);
    if (n > cfg.aiPerDay) return { ai: false, aiDeniedReason: "ip_quota" };
  }
  if (cfg.aiGlobalPerDay !== undefined) {
    const n = await store.incr(`rl:ai:global:${bucket}${today}`, 26 * 3600);
    if (n > cfg.aiGlobalPerDay) return { ai: false, aiDeniedReason: "global_quota" };
  }
  return { ai: true };
}

/** Minuttgrensen og AI-kvoten i ett kall (for kall som ikke har cache). */
export async function checkLimits(
  store: KvStore,
  cfg: GuardConfig,
  ip: string,
  wantsAi: boolean,
  bucket = "",
): Promise<GuardDecision> {
  const rate = await checkRate(store, cfg, ip);
  if (!rate.allowed) return rate;
  if (!wantsAi) return { allowed: true, ai: false };
  const q = await takeAiQuota(store, cfg, ip, bucket);
  return q.ai ? { allowed: true, ai: true } : { allowed: true, ai: false, aiDeniedReason: q.aiDeniedReason };
}

/** Cachenøkkel for et søk: normalisert forespørsel, hashet. */
export function cacheKey(req: SearchRequest, aiEnabled: boolean, model?: string): string {
  const norm = {
    q: req.query.trim().toLowerCase().replace(/\s+/g, " "),
    d: req.description?.trim().toLowerCase() ?? "",
    c: [...(req.niceClasses ?? [])].sort((a, b) => a - b),
    s: [...(req.sources ?? [])].sort(),
    t: [...(req.tlds ?? [])].map((t) => t.toLowerCase()).sort(),
    ai: aiEnabled,
    // Engelske svar caches for seg. Norske nøkler er uendret, så eksisterende cache gjelder fortsatt.
    ...(req.lang === "en" ? { l: "en" } : {}),
    // Modellen er med når AI brukes, så et modellbytte ikke spiller av svar fra den forrige.
    ...(aiEnabled && model ? { m: model } : {}),
  };
  // v3: ny tone i AI-tekstene. Ny versjon gjør at gamle svar i cachen ikke brukes.
  return `cache:v3:${createHash("sha256").update(JSON.stringify(norm)).digest("hex")}`;
}

/** Cachenøkkel for et klasseforslag. */
export function classCacheKey(description: string, aiEnabled: boolean, model?: string, lang?: "nb" | "en"): string {
  const norm = {
    d: description.trim().toLowerCase().replace(/\s+/g, " "),
    ai: aiEnabled,
    ...(lang === "en" ? { l: "en" } : {}),
    ...(aiEnabled && model ? { m: model } : {}),
  };
  return `cls:v1:${createHash("sha256").update(JSON.stringify(norm)).digest("hex")}`;
}

/** Hendelser som lagres i cachen (status- og verktøyhendelser er ikke nødvendige ved avspilling). */
export function cacheableEvents(events: SearchEvent[]): SearchEvent[] {
  return events.filter((e) => e.type === "source" || e.type === "absolute" || e.type === "analysis" || e.type === "meanings" || e.type === "done");
}
