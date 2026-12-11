import { promises as dns } from "node:dns";
import {
  errorMessage,
  fetchWithTimeout,
  toPunycode,
  TtlCache,
  type DomainHit,
} from "@navnesok/core";

/** Felles RDAP-logikk for Norid (.no) og andre toppdomener. */

interface RdapDomain {
  ldhName?: string;
  status?: string[];
  events?: { eventAction?: string; eventDate?: string }[];
  entities?: { roles?: string[]; vcardArray?: unknown[]; handle?: string }[];
}

const resultCache = new TtlCache<DomainHit>(15 * 60_000, 2000);

function registrarName(d: RdapDomain): string | undefined {
  const reg = d.entities?.find((e) => e.roles?.includes("registrar"));
  if (!reg) return undefined;
  // vCard: ["vcard", [["fn", {}, "text", "Navn"], ...]]
  const props = Array.isArray(reg.vcardArray?.[1]) ? (reg.vcardArray![1] as unknown[][]) : [];
  const fn = props.find((p) => p[0] === "fn");
  return (fn?.[3] as string | undefined) ?? reg.handle;
}

/**
 * Slår opp et domene mot en RDAP-server. 404 betyr at domenet ikke er registrert
 * (ledig), 200 at det er registrert. Andre svar gir «ukjent».
 */
export async function rdapLookup(
  baseUrl: string,
  domain: string,
  source: DomainHit["source"],
): Promise<DomainHit> {
  const ascii = toPunycode(domain);
  const tld = ascii.split(".").pop()!;
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const cacheKey = `${source}|${ascii}`;
  const cached = resultCache.get(cacheKey);
  if (cached) return cached;

  const hit: DomainHit = { source, id: `${source}:${domain}`, domain, tld, status: "unknown", method: "rdap" };
  try {
    const res = await fetchWithTimeout(`${base}domain/${ascii}`, {
      headers: { Accept: "application/rdap+json, application/json" },
      timeoutMs: 6000,
    });
    if (res.status === 404) {
      hit.status = "available";
    } else if (res.ok) {
      const body = (await res.json()) as RdapDomain;
      hit.status = "taken";
      hit.registrar = registrarName(body);
      hit.registered = body.events?.find((e) => e.eventAction === "registration")?.eventDate?.slice(0, 10);
    } else if (res.status === 429) {
      hit.note = "Registeret begrenser antall oppslag (rate limit). Prøv igjen om litt.";
      return hit; // ikke cache rate limit
    } else {
      hit.note = `RDAP svarte ${res.status}`;
    }
  } catch (e) {
    hit.note = errorMessage(e);
    return hit;
  }
  resultCache.set(cacheKey, hit);
  return hit;
}

/**
 * Reserve for toppdomener uten RDAP (f.eks. .se, .dk, .de, .io): sjekker om
 * domenet har navnetjenere i DNS. NXDOMAIN tyder på at det er ledig, men er
 * ikke en garanti (domenet kan være registrert uten DNS).
 */
function resolveNs(name: string): Promise<string[]> {
  return Promise.race([
    dns.resolveNs(name),
    new Promise<never>((_, rej) =>
      setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "ETIMEOUT" })), 4000),
    ),
  ]);
}

/**
 * Sjekker én gang at DNS faktisk fungerer (et kjent domene må kunne slås opp).
 * I lukkede miljøer svarer DNS «finnes ikke» på alt, og da ville alle domener
 * feilaktig sett ledige ut.
 */
let dnsWorks: Promise<boolean> | undefined;
function dnsAvailable(): Promise<boolean> {
  dnsWorks ??= resolveNs(process.env.DNS_CANARY_DOMAIN ?? "iana.org").then(
    (ns) => ns.length > 0,
    () => false,
  );
  return dnsWorks;
}

export async function dnsLookup(domain: string): Promise<DomainHit> {
  const ascii = toPunycode(domain);
  const tld = ascii.split(".").pop()!;
  const hit: DomainHit = { source: "domains", id: `domains:${domain}`, domain, tld, status: "unknown", method: "dns" };
  if (!(await dnsAvailable())) {
    hit.method = "none";
    hit.note = "Kunne ikke avgjøre: toppdomenet har ikke RDAP, og DNS er ikke tilgjengelig fra serveren.";
    return hit;
  }
  try {
    const ns = await resolveNs(ascii);
    if (ns.length) hit.status = "taken";
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND" || code === "ENODATA") {
      hit.status = "available";
      hit.note = "Ingen DNS-oppføring. Trolig ledig, men bekreft hos en registrar.";
    } else {
      hit.note = `DNS-oppslag feilet (${code ?? "ukjent feil"})`;
    }
  }
  return hit;
}

/** Kun for tester. */
export function setDnsAvailableForTests(v: boolean | undefined): void {
  dnsWorks = v === undefined ? undefined : Promise.resolve(v);
}

// ---- IANA bootstrap ------------------------------------------------------------

const IANA_BOOTSTRAP = process.env.RDAP_BOOTSTRAP_URL ?? "https://data.iana.org/rdap/dns.json";
let bootstrap: { map: Map<string, string>; expires: number } | undefined;

export async function rdapServerFor(tld: string): Promise<string | undefined> {
  if (!bootstrap || bootstrap.expires < Date.now()) {
    const res = await fetchWithTimeout(IANA_BOOTSTRAP, { timeoutMs: 8000 });
    if (!res.ok) throw new Error(`IANA bootstrap svarte ${res.status}`);
    const body = (await res.json()) as { services: [string[], string[]][] };
    const map = new Map<string, string>();
    for (const [tlds, urls] of body.services) {
      const url = urls.find((u) => u.startsWith("https://")) ?? urls[0];
      if (url) for (const t of tlds) map.set(t.toLowerCase(), url);
    }
    bootstrap = { map, expires: Date.now() + 24 * 3600_000 };
  }
  return bootstrap.map.get(tld.toLowerCase());
}

/** Kun for tester. */
export function resetBootstrap(): void {
  bootstrap = undefined;
}
