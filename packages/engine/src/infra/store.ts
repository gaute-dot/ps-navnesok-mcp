/**
 * Enkel nøkkel/verdi-lagring for rate limiting og cache.
 *
 * - I produksjon på Vercel: Upstash Redis via REST (Vercel Marketplace setter
 *   KV_REST_API_URL/KV_REST_API_TOKEN eller UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN).
 *   Delt mellom alle funksjonsinstanser.
 * - Ellers: i minnet, per instans. Godt nok lokalt og på én server.
 */
export interface KvStore {
  readonly kind: "redis" | "memory";
  /** Øker telleren og setter utløpstid første gang. Returnerer ny verdi. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** Øker flere tellere i samme hash (bruksstatistikk). Utløpstiden fornyes ved hver økning. */
  hincr(key: string, fields: Record<string, number>, ttlSeconds: number): Promise<void>;
  /** Leser flere hasher i én forespørsel. En hash som ikke finnes, gir et tomt objekt. */
  hgetall(keys: string[]): Promise<Record<string, number>[]>;
}

export class MemoryStore implements KvStore {
  readonly kind = "memory" as const;
  /** Hurtigbuffer (get/set). Eldste oppføring kastes når den er full. */
  private data = new Map<string, { value: string; expires: number }>();
  /**
   * Tellere for grensene (incr) holdes for seg, så mange bufrede søk aldri kan presse ut en
   * teller og nullstille grensen. Utløpte tellere ryddes når kartet blir stort.
   */
  private counters = new Map<string, { value: number; expires: number }>();
  constructor(
    private maxEntries = 5000,
    private maxCounters = 50_000,
  ) {}

  private live<T extends { expires: number }>(map: Map<string, T>, key: string): T | undefined {
    const e = map.get(key);
    if (e && e.expires <= Date.now()) {
      map.delete(key);
      return undefined;
    }
    return e;
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    const e = this.live(this.counters, key);
    if (e) return ++e.value;
    if (this.counters.size >= this.maxCounters) {
      const now = Date.now();
      for (const [k, v] of this.counters) if (v.expires <= now) this.counters.delete(k);
      // Fortsatt fullt: kast den eldste. Skjer bare ved svært mange ulike IP-er i samme vindu.
      if (this.counters.size >= this.maxCounters) {
        const oldest = this.counters.keys().next().value;
        if (oldest !== undefined) this.counters.delete(oldest);
      }
    }
    this.counters.set(key, { value: 1, expires: Date.now() + ttlSeconds * 1000 });
    return 1;
  }

  async get(key: string): Promise<string | null> {
    return this.live(this.data, key)?.value ?? null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (!this.data.has(key) && this.data.size >= this.maxEntries) {
      const oldest = this.data.keys().next().value;
      if (oldest !== undefined) this.data.delete(oldest);
    }
    this.data.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  }

  /** Statistikk holdes for seg, som tellerne. Én hash per dag, så den blir aldri stor. */
  private hashes = new Map<string, { value: Record<string, number>; expires: number }>();

  async hincr(key: string, fields: Record<string, number>, ttlSeconds: number): Promise<void> {
    const e = this.live(this.hashes, key) ?? { value: {}, expires: 0 };
    for (const [f, n] of Object.entries(fields)) e.value[f] = (e.value[f] ?? 0) + n;
    e.expires = Date.now() + ttlSeconds * 1000;
    this.hashes.set(key, e);
  }

  async hgetall(keys: string[]): Promise<Record<string, number>[]> {
    return keys.map((k) => ({ ...(this.live(this.hashes, k)?.value ?? {}) }));
  }
}

/** Upstash Redis over REST (ingen ekstra avhengigheter, fungerer i serverløse funksjoner). */
export class UpstashStore implements KvStore {
  readonly kind = "redis" as const;
  constructor(
    private url: string,
    private token: string,
    private timeoutMs = 2000,
  ) {}

  private async pipeline(commands: (string | number)[][]): Promise<unknown[]> {
    const res = await fetch(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Redis svarte ${res.status}`);
    const body = (await res.json()) as { result?: unknown; error?: string }[];
    const failed = body.find((r) => r.error);
    if (failed) throw new Error(`Redis-feil: ${failed.error}`);
    return body.map((r) => r.result);
  }

  async incr(key: string, ttlSeconds: number): Promise<number> {
    // EXPIRE … NX setter bare utløpstid når nøkkelen ikke har en fra før.
    const [count] = await this.pipeline([
      ["INCR", key],
      ["EXPIRE", key, ttlSeconds, "NX"],
    ]);
    return Number(count);
  }

  async get(key: string): Promise<string | null> {
    const [v] = await this.pipeline([["GET", key]]);
    return typeof v === "string" ? v : null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.pipeline([["SET", key, value, "EX", ttlSeconds]]);
  }

  async hincr(key: string, fields: Record<string, number>, ttlSeconds: number): Promise<void> {
    const entries = Object.entries(fields).filter(([, n]) => n !== 0);
    if (!entries.length) return;
    await this.pipeline([...entries.map(([f, n]) => ["HINCRBY", key, f, n]), ["EXPIRE", key, ttlSeconds]]);
  }

  async hgetall(keys: string[]): Promise<Record<string, number>[]> {
    if (!keys.length) return [];
    const results = await this.pipeline(keys.map((k) => ["HGETALL", k]));
    // Upstash svarer med en flat liste: [felt, verdi, felt, verdi, …].
    return results.map((r) => {
      const out: Record<string, number> = {};
      if (Array.isArray(r)) for (let i = 0; i + 1 < r.length; i += 2) out[String(r[i])] = Number(r[i + 1]) || 0;
      return out;
    });
  }
}

/**
 * Lagring som faller tilbake til minnet hvis Redis feiler, slik at en
 * Redis-feil aldri tar ned selve søket.
 */
export class FallbackStore implements KvStore {
  get kind() {
    return this.primary.kind;
  }
  constructor(
    readonly primary: KvStore,
    private fallback: KvStore = new MemoryStore(),
    private onError: (e: unknown) => void = () => undefined,
  ) {}

  private async run<T>(fn: (s: KvStore) => Promise<T>): Promise<T> {
    try {
      return await fn(this.primary);
    } catch (e) {
      this.onError(e);
      return fn(this.fallback);
    }
  }

  incr(key: string, ttl: number) {
    return this.run((s) => s.incr(key, ttl));
  }
  get(key: string) {
    return this.run((s) => s.get(key));
  }
  set(key: string, value: string, ttl: number) {
    return this.run((s) => s.set(key, value, ttl));
  }
  hincr(key: string, fields: Record<string, number>, ttl: number) {
    return this.run((s) => s.hincr(key, fields, ttl));
  }
  hgetall(keys: string[]) {
    return this.run((s) => s.hgetall(keys));
  }
}

/** Navn på miljøvariabler som har med lagring å gjøre (aldri verdiene). */
const STORE_VAR = /(KV_|REDIS|UPSTASH)/i;

export interface StoreEnvInfo {
  /** Variablene som brukes for Redis-tilkoblingen, eller undefined hvis ingen passende par finnes. */
  using?: { url: string; token: string };
  /** Alle lagringsrelaterte variabelnavn deployeringen ser (bare navn). */
  found: string[];
  /** Forklaring når Redis ikke brukes, eller noe ser feil ut. */
  warning?: string;
}

/**
 * Finner Upstash-variablene. Vercel setter KV_REST_API_URL/KV_REST_API_TOKEN eller
 * UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN, eventuelt med et prefiks valgt ved
 * tilkobling (f.eks. STORAGE_KV_REST_API_URL). Skrivebeskyttede tokener brukes ikke.
 */
export function storeEnvInfo(env: NodeJS.ProcessEnv = process.env): StoreEnvInfo {
  const found = Object.keys(env)
    .filter((k) => STORE_VAR.test(k) && env[k])
    .sort();
  const pairs: [string, string][] = [
    ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
    ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
    // Med prefiks: <PREFIKS>_KV_REST_API_URL og <PREFIKS>_KV_REST_API_TOKEN, osv.
    ...found
      .filter((k) => /.+_(KV_REST_API_URL|UPSTASH_REDIS_REST_URL)$/.test(k))
      .map((k): [string, string] => [k, k.replace(/_URL$/, "_TOKEN")]),
  ];
  const pair = pairs.find(([u, t]) => env[u] && env[t]);
  if (pair) return { using: { url: pair[0], token: pair[1] }, found };

  let warning = "Ingen Upstash Redis-variabler funnet. Rate limits, AI-kvoter og cache gjelder per serverinstans.";
  if (found.some((k) => /READ_ONLY_TOKEN$/.test(k)) && !found.some((k) => /(KV_REST_API|REDIS_REST)_TOKEN$/.test(k))) {
    warning = "Bare et skrivebeskyttet Redis-token er funnet. Det trengs et token med skrivetilgang (…_REST_API_TOKEN).";
  } else if (found.some((k) => /_URL$/.test(k) && !/REST/.test(k)) && !found.some((k) => /REST.*_URL$/.test(k))) {
    warning =
      "Bare en Redis-protokoll-URL (f.eks. REDIS_URL) er funnet. Navnesøket bruker Upstash sitt REST-API og trenger KV_REST_API_URL og KV_REST_API_TOKEN.";
  }
  return { found, warning };
}

export function storeFromEnv(env: NodeJS.ProcessEnv = process.env, onError?: (e: unknown) => void): KvStore {
  const { using } = storeEnvInfo(env);
  if (using) return new FallbackStore(new UpstashStore(env[using.url]!, env[using.token]!), new MemoryStore(), onError);
  return new MemoryStore();
}
