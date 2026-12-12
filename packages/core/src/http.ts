/** Felles HTTP-hjelpere for MCP-serverne: tidsavbrudd, enkel cache og User-Agent. */

export const USER_AGENT = "navnesok-mcp/0.1 (+https://github.com/gaute-dot/ps-navnesok-mcp)";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export interface FetchOptions extends RequestInit {
  timeoutMs?: number;
}

export async function fetchWithTimeout(url: string, opts: FetchOptions = {}): Promise<Response> {
  const { timeoutMs = 8000, headers, ...rest } = opts;
  return fetch(url, {
    ...rest,
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(headers as Record<string, string>) },
    signal: rest.signal ?? AbortSignal.timeout(timeoutMs),
  });
}

/** Liten TTL-cache i minnet, slik at gjentatte søk ikke belaster registrene. */
export class TtlCache<V> {
  private store = new Map<string, { value: V; expires: number }>();
  constructor(
    private ttlMs: number,
    private maxEntries = 500,
  ) {}

  get(key: string): V | undefined {
    const e = this.store.get(key);
    if (!e) return undefined;
    if (e.expires < Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return e.value;
  }

  set(key: string, value: V): void {
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expires: Date.now() + this.ttlMs });
  }

  /**
   * Henter fra cachen, eller kjører `fn` og lagrer svaret. `shouldCache` avgjør om svaret lagres:
   * feil og ufullstendige svar skal ikke caches, ellers ser alle søk etter samme navn feilen til TTL-en går ut.
   */
  async wrap(key: string, fn: () => Promise<V>, shouldCache: (v: V) => boolean = () => true): Promise<V> {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const v = await fn();
    if (shouldCache(v)) this.set(key, v);
    return v;
  }
}

/** Kjører oppgaver med begrenset samtidighet (skåner RDAP-servere med rate limit). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  });
  await Promise.all(workers);
  return out;
}

export function errorMessage(e: unknown): string {
  if (e instanceof HttpError) return `HTTP ${e.status}: ${e.message}`;
  if (e instanceof Error) {
    if (e.name === "TimeoutError" || e.name === "AbortError") return "Tidsavbrudd mot kilden";
    return e.message;
  }
  return String(e);
}
