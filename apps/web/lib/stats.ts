import { after } from "next/server";
import { estimateCostUsd, logSearch, type KvStore, type SearchLogEntry } from "@navnesok/engine";

/**
 * Bruksstatistikk til adminsiden: bare tellere per dag, aldri søkeord, beskrivelser eller
 * IP-adresser. Én Redis-hash per dag (norsk tid), slettet automatisk etter 91 dager.
 */
const PREFIX = "stats:v1:";
export const STATS_DAYS = 90;
const TTL = (STATS_DAYS + 1) * 24 * 3600;

/** Dagen i norsk tid som ÅÅÅÅ-MM-DD. */
export function osloDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(d);
}

/** Tellerne én hendelse gir. Modellnavnet skilles fra resten med «|», som aldri står i et modellnavn. */
export function statFields(entry: SearchLogEntry, model?: string): Record<string, number> {
  const f: Record<string, number> = { [`${entry.event}.${entry.outcome}`]: 1 };
  if (entry.aiUsed) f[`${entry.event}.ext`] = 1;
  if (entry.aiError) f[`${entry.event}.ext_error`] = 1;
  if (entry.aiDenied) f[`${entry.event}.ext_denied`] = 1;
  const u = entry.usage;
  if (model && u && (u.inputTokens || u.outputTokens)) {
    f[`runs|${model}`] = 1;
    f[`in|${model}`] = u.inputTokens;
    f[`out|${model}`] = u.outputTokens;
    if (u.cacheReadTokens) f[`cr|${model}`] = u.cacheReadTokens;
    if (u.cacheCreationTokens) f[`cw|${model}`] = u.cacheCreationTokens;
  }
  return f;
}

/** Skriver tellerne. En feil i statistikken skal aldri påvirke søket. */
export async function recordStats(store: KvStore, entry: SearchLogEntry, model?: string, now = new Date()): Promise<void> {
  await store.hincr(PREFIX + osloDate(now), statFields(entry, model), TTL).catch(() => undefined);
}

/**
 * Logger hendelsen og teller den. Tellingen kjøres etter at svaret er sendt (after), så den ikke
 * gjør svaret tregere; utenfor en forespørsel (tester) kjøres den med en gang.
 */
export function track(store: KvStore, entry: SearchLogEntry, model?: string): Promise<void> {
  logSearch(entry);
  const work = () => recordStats(store, entry, model);
  try {
    after(work);
    return Promise.resolve();
  } catch {
    // Utenfor forespørselen, f.eks. inne i en strøm som fortsatt sendes: kjør nå. Den som vil
    // være sikker på at tellingen er lagret, kan vente på løftet.
    return work();
  }
}

export interface DayStats {
  date: string;
  searches: number;
  cached: number;
  extended: number;
  extendedFailed: number;
  quotaDenied: number;
  rateLimited: number;
  invalid: number;
  errors: number;
  classes: number;
  classesExtended: number;
  reports: number;
  costUsd: number;
}

export interface ModelStats {
  model: string;
  runs: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** undefined når modellen ikke har kjent pris (andre leverandører enn Anthropic). */
  costUsd?: number;
}

const sum = (h: Record<string, number>, ...keys: string[]) => keys.reduce((n, k) => n + (h[k] ?? 0), 0);

/** Leser de siste `days` dagene (eldste først) og regner ut totaler per modell. */
export async function readStats(store: KvStore, days: number, now = new Date()) {
  const n = Math.max(1, Math.min(STATS_DAYS, Math.floor(days)));
  const dates = Array.from({ length: n }, (_, i) => osloDate(new Date(now.getTime() - (n - 1 - i) * 24 * 3600 * 1000)));
  const hashes = await store.hgetall(dates.map((d) => PREFIX + d));
  const models = new Map<string, ModelStats>();

  const perDay: DayStats[] = dates.map((date, i) => {
    const h = hashes[i] ?? {};
    let costUsd = 0;
    for (const [field, value] of Object.entries(h)) {
      const [kind, model] = field.split("|");
      if (!model) continue;
      const m = models.get(model) ?? { model, runs: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
      if (kind === "runs") m.runs += value;
      if (kind === "in") m.input += value;
      if (kind === "out") m.output += value;
      if (kind === "cr") m.cacheRead += value;
      if (kind === "cw") m.cacheWrite += value;
      models.set(model, m);
    }
    for (const model of new Set(Object.keys(h).filter((k) => k.includes("|")).map((k) => k.split("|")[1]!))) {
      costUsd +=
        estimateCostUsd(model, {
          input: h[`in|${model}`] ?? 0,
          output: h[`out|${model}`] ?? 0,
          cacheRead: h[`cr|${model}`] ?? 0,
          cacheWrite: h[`cw|${model}`] ?? 0,
        }) ?? 0;
    }
    return {
      date,
      searches: sum(h, "search.ok", "search.cached", "search.error"),
      cached: sum(h, "search.cached"),
      extended: sum(h, "search.ext"),
      extendedFailed: sum(h, "search.ext_error"),
      quotaDenied: sum(h, "search.ext_denied"),
      rateLimited: sum(h, "search.rate_limited", "classes.rate_limited", "report.rate_limited"),
      invalid: sum(h, "search.invalid", "classes.invalid", "report.invalid"),
      errors: sum(h, "search.error", "classes.error", "report.error"),
      classes: sum(h, "classes.ok", "classes.cached", "classes.error"),
      classesExtended: sum(h, "classes.ext"),
      reports: sum(h, "report.ok"),
      costUsd,
    };
  });

  const byModel = [...models.values()]
    .map((m) => ({
      ...m,
      costUsd: estimateCostUsd(m.model, { input: m.input, output: m.output, cacheRead: m.cacheRead, cacheWrite: m.cacheWrite }),
    }))
    .sort((a, b) => b.runs - a.runs);
  return { days: perDay, models: byModel };
}
