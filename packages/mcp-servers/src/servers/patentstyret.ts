import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  errorMessage,
  fetchWithTimeout,
  HttpError,
  TtlCache,
  type SourceResult,
  type TrademarkHit,
  relatedClasses,
  safeHttpsUrl,
  PATENTSTYRET_HOSTS,
} from "@navnesok/core";
import { toolResult } from "./util";

/**
 * Patentstyrets åpne API (developer.patentstyret.no, produkt «OpenData-external»).
 * Data følger WIPO ST.97 (JSON). Nøkkel hentes selvbetjent: Sign up → Products → Profile.
 */
const API_URL =
  process.env.PATENTSTYRET_API_URL ??
  "https://api.patentstyret.no/external/opendata/register/Trademark/v1/search/json";

const cache = new TtlCache<SourceResult<TrademarkHit>>(10 * 60_000);

/** Statuser som betyr at merket ikke lenger gir (eller aldri fikk) enerett. */
const INACTIVE_STATUS = /expired|ceased|lapsed|refused|rejected|withdrawn|cancel|shelved|opphørt|utløpt|henlagt|avslått|trukket|slettet/i;

// ---- Hjelpere for ST.97-strukturen ------------------------------------------------

type Json = Record<string, unknown>;

function get(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => {
    if (o == null) return undefined;
    if (Array.isArray(o)) o = o[0];
    return (o as Json)[k];
  }, obj);
}

function text(v: unknown): string | undefined {
  if (v == null) return undefined;
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === "object" && "$" in (v as Json)) return String((v as Json).$);
  if (typeof v === "string" || typeof v === "number") return String(v);
  return undefined;
}

function partyName(party: unknown): string | undefined {
  const name = get(party, "contact.contactTypeChoiceSequence.name");
  return (
    text(get(name, "entityName.transliterationName")) ??
    text(get(name, "entityName.phraseType")) ??
    text(get(name, "personName.personFullName"))
  );
}

/** Navnet som vises for merker uten tekst. */
const NO_TEXT_NAME: Partial<Record<NonNullable<TrademarkHit["markType"]>, string>> = {
  figur: "(figurmerke uten tekst)",
  form: "(formmerke uten tekst)",
  farge: "(fargemerke)",
  lyd: "(lydmerke uten tekst)",
  posisjon: "(posisjonsmerke)",
  monster: "(mønstermerke)",
  bevegelse: "(bevegelsesmerke)",
  multimedia: "(multimediemerke)",
  hologram: "(hologrammerke)",
};

/** Merketypen fra ST.97: markFeatureCategory først (fast kodeliste), ellers beskrivelsen. */
export function markType(tm: Json): TrademarkHit["markType"] {
  // Beskrivelsen kan være fri tekst («merket består av fargen rød …»), så kategorien vinner.
  return classifyMark(text(tm.markFeatureCategory)) || classifyMark(text(tm.markFeatureDescription));
}

function classifyMark(k: string | undefined): NonNullable<TrademarkHit["markType"]> {
  if (!k) return "";
  // Rekkefølgen betyr noe: «Combined/figurative mark» er kombinert, ikke figur.
  if (/combin|kombin|composite/i.test(k)) return "kombinert";
  if (/sound|lyd/i.test(k)) return "lyd";
  if (/multimedia/i.test(k)) return "multimedia";
  if (/motion|movement|bevegelse/i.test(k)) return "bevegelse";
  if (/hologram/i.test(k)) return "hologram";
  if (/position|posisjon/i.test(k)) return "posisjon";
  if (/pattern|mønster/i.test(k)) return "monster";
  if (/colou?r|farge/i.test(k)) return "farge";
  if (/3-?d|three|shape|form(?!at)/i.test(k)) return "form";
  if (/figur|device|image|logo|styli[sz]ed/i.test(k)) return "figur";
  if (/word|\bord/i.test(k)) return "ord";
  if (/other|annet|olfactory|smell|lukt|tracer/i.test(k)) return "annet";
  return "";
}

/** Tekst fra ST.97 sine «localizedTextType»-felt ({ "$": "…" }) eller vanlige strenger. */
function localized(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (!v || typeof v !== "object") return "";
  const o = v as Json;
  if (typeof o.$ === "string") return o.$.trim();
  if (o.localizedTextType) return localized(o.localizedTextType);
  return "";
}

/** ÅÅÅÅ-MM-DD, eller undefined for tomme og «0001-01-01»-datoer. */
function date(v: unknown): string | undefined {
  const t = typeof v === "string" ? v.slice(0, 10) : undefined;
  return t && /^\d{4}-\d{2}-\d{2}$/.test(t) && !t.startsWith("0001") ? t : undefined;
}

function isActive(status: string | undefined): boolean {
  if (!status) return true; // ukjent status: anta aktiv, så risikoen ikke undervurderes
  return !INACTIVE_STATUS.test(status);
}

/** Finner sakene i et svar, uansett om det er én sak, en liste eller en liste i et felt. */
export function extractCases(data: unknown): Json[] {
  if (!data) return [];
  if (Array.isArray(data)) return data as Json[];
  const obj = data as Json;
  if (obj.trademarkApplication) return [obj];
  for (const v of Object.values(obj)) {
    if (Array.isArray(v) && v.length && typeof v[0] === "object") return v as Json[];
  }
  return [];
}

export function mapTrademark(caseObj: Json): TrademarkHit | null {
  const app = (caseObj.trademarkApplication as Json | undefined) ?? caseObj;
  const tmRaw = get(app, "trademarkBag.trademark");
  const tm = ((Array.isArray(tmRaw) ? tmRaw[0] : tmRaw) as Json | undefined) ?? {};
  const appNo = text(get(tm, "trademarkTypeChoice1.applicationNumber.applicationNumberText"));
  const regNo = text(get(tm, "trademarkTypeChoice1.registrationNumber"));
  const name =
    text(get(tm, "markRepresentation.markReproduction.wordMarkSpecification.markVerbalElementText")) ??
    text(get(tm, "markRepresentation.markDescriptionBag.markDescriptionBagTypeChoiceSequence.markDescriptionText"));
  if (!appNo && !regNo) return null;

  const goods = (get(tm, "goodsServicesBag") as Json | undefined)?.goodsServices;
  const classDescs = (Array.isArray(goods) ? goods : []).flatMap((g) => {
    const descs = (get(g, "classDescriptionBag") as Json | undefined)?.classDescription;
    return (Array.isArray(descs) ? descs : []) as Json[];
  });
  const classes = classDescs.map((d) => Number(d.classNumber)).filter((n) => Number.isFinite(n) && n > 0);
  const goodsText = classDescs
    .map((d) => {
      const texts = d.goodsServicesDescriptionText;
      const t = (Array.isArray(texts) ? texts : [texts]).map((x) => localized(x)).filter(Boolean).join(" ");
      return { class: Number(d.classNumber), text: t.length > 300 ? `${t.slice(0, 297)}…` : t };
    })
    .filter((g) => Number.isFinite(g.class) && g.class > 0 && g.text);
  const disclaimers = (get(tm, "markDisclaimerBag") as Json | undefined)?.markDisclaimerText;
  const disclaimer = (Array.isArray(disclaimers) ? disclaimers : disclaimers ? [disclaimers] : [])
    .map((x) => localized(x))
    .filter(Boolean)
    .join(" ");
  const intlDate = text(app.internationalRegistrationDate);
  const international =
    /international/i.test(text(app.markApplicationCategory) ?? "") || Boolean(intlDate && !intlDate.startsWith("0001"));

  const holders = (get(app, "holderBag") as Json | undefined)?.holder;
  const applicants = (get(tm, "applicantBag") as Json | undefined)?.applicant;
  const owner = partyName(Array.isArray(holders) ? holders[0] : undefined) ?? partyName(Array.isArray(applicants) ? applicants[0] : undefined);

  const images = (get(tm, "markRepresentation.markReproduction.markImageBag") as Json | undefined)?.markImage;
  const imageUrl = (Array.isArray(images) ? images : [])
    .map((i) => text((i as Json).fileName))
    .find((u) => !!u && /^https:\/\/[^/]*patentstyret\.no\//i.test(u));

  const status = text(tm.markCurrentStatusCode);
  const type = markType(tm);
  return {
    source: "patentstyret",
    id: `patentstyret:${appNo ?? regNo}`,
    name: name ?? NO_TEXT_NAME[type || "figur"] ?? "(merke uten tekst)",
    applicationNumber: appNo,
    registrationNumber: regNo,
    status,
    active: isActive(status),
    classes: [...new Set(classes)].sort((a, b) => a - b),
    owner,
    markType: type,
    imageUrl,
    // Bare https-lenker til Patentstyret brukes; alt annet erstattes med søkesiden.
    url: safeHttpsUrl(text(app.caseUrl), PATENTSTYRET_HOSTS) ?? "https://search.patentstyret.no/",
    applicationDate: text(get(tm, "trademarkTypeChoice2.applicationDate")),
    registrationDate: date(tm.registrationDate),
    expiryDate: date(tm.expiryDate),
    international,
    goods: goodsText.length ? goodsText : undefined,
    disclaimer: disclaimer || undefined,
    acquiredDistinctiveness: tm.tradeDistinctivenessIndicator === true ? true : undefined,
  };
}

/** Treff per side mot Patentstyret, og hvor mange treff som hentes totalt per søk. */
export const PAGE_SIZE = 50;
export const DEFAULT_MAX_HITS = 150;
const MAX_HITS_LIMIT = 300;

/** Registerets totale antall treff, hvis svaret oppgir det i et felt på toppnivå. */
export function registerTotal(data: unknown): number | undefined {
  if (!data || typeof data !== "object" || Array.isArray(data)) return undefined;
  for (const [k, v] of Object.entries(data as Json)) {
    if (/^(total|totalcount|totalhits|totalelements|totalresults|numberofhits|hitcount|count)$/i.test(k)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return undefined;
}

/**
 * Søker i varemerkeregisteret og blar gjennom sidene til `maxHits` treff er hentet eller
 * registeret ikke har flere. Klassefilteret brukes etter at sidene er hentet.
 * Mislykkede og ufullstendige svar caches ikke.
 */
export async function searchTrademarks(
  query: string,
  opts: { maxHits?: number; niceClasses?: number[]; apiKey?: string; pageSize?: number } = {},
): Promise<SourceResult<TrademarkHit>> {
  const apiKey = opts.apiKey ?? process.env.PATENTSTYRET_API_KEY;
  if (!apiKey) {
    return {
      source: "patentstyret",
      query,
      ok: false,
      errorKind: "config",
      error: "PATENTSTYRET_API_KEY er ikke satt. Hent nøkkel på developer.patentstyret.no (Products → OpenData-external).",
      hits: [],
    };
  }
  const maxHits = Math.min(Math.max(opts.maxHits ?? DEFAULT_MAX_HITS, 1), MAX_HITS_LIMIT);
  const pageSize = Math.min(Math.max(opts.pageSize ?? PAGE_SIZE, 1), 100, maxHits);
  const key = `${query.toLowerCase()}|${maxHits}|${pageSize}|${(opts.niceClasses ?? []).join(",")}`;

  return cache.wrap(
    key,
    async () => {
      const byId = new Map<string, TrademarkHit>();
      let total: number | undefined;
      let more = false;
      let note: string | undefined;
      try {
        for (let page = 0; byId.size < maxHits; page++) {
          const res = await fetchWithTimeout(API_URL, {
            method: "POST",
            timeoutMs: 12_000,
            headers: { "Ocp-Apim-Subscription-Key": apiKey, "Content-Type": "application/json" },
            body: JSON.stringify({ trademarkText: query, pageSize, pageNumber: page }),
          });
          if (res.status === 404) break;
          if (!res.ok) throw new HttpError(res.status, `Patentstyret svarte ${res.status}`);
          const data = (await res.json()) as unknown;
          total ??= registerTotal(data);
          const cases = extractCases(data);
          const before = byId.size;
          for (const h of cases.map(mapTrademark)) if (h && !byId.has(h.id)) byId.set(h.id, h);
          const full = cases.length >= pageSize;
          // Stopp når siden ikke er full, eller når en side bare ga treff vi allerede har
          // (da ignorerer API-et trolig sidenummeret).
          if (!full || byId.size === before) break;
          more = byId.size >= maxHits;
        }
      } catch (e) {
        if (byId.size === 0) {
          return { source: "patentstyret" as const, query, ok: false, error: errorMessage(e), hits: [] };
        }
        // Første side(r) kom, en senere side feilet: vis det vi har, men si fra.
        more = true;
        note = `Ikke alle sider fra Patentstyret kunne hentes (${errorMessage(e)}). Treff kan mangle.`;
      }

      let hits = [...byId.values()].slice(0, maxHits);
      const fetched = hits.length;
      if (opts.niceClasses?.length) {
        // Ta med beslektede klasser: forvekslingsfare kan oppstå på tvers av klasser.
        const wanted = new Set(
          opts.niceClasses.flatMap((c) => [c, ...relatedClasses(c).filter((r) => r.strength === "close").map((r) => r.class)]),
        );
        // Behold merker uten klasseinformasjon, de kan fortsatt være relevante.
        hits = hits.filter((h) => !h.classes.length || h.classes.some((c) => wanted.has(c)));
      }
      const truncated = more || (total !== undefined && total > fetched);
      return {
        source: "patentstyret" as const,
        query,
        ok: true,
        total: total ?? fetched,
        ...(truncated ? { truncated: true } : {}),
        ...(note ? { note } : truncated ? { note: `Viser de første ${fetched} treffene fra Patentstyret. Registeret har flere.` } : {}),
        hits,
      };
    },
    (r) => r.ok && !r.note?.startsWith("Ikke alle sider"),
  );
}

export function createPatentstyretServer(): McpServer {
  const server = new McpServer({ name: "navnesok-patentstyret", version: "0.1.0" });
  registerPatentstyretTools(server);
  return server;
}

export function registerPatentstyretTools(server: McpServer): void {
  server.registerTool(
    "search_trademarks",
    {
      title: "Søk i varemerkeregisteret",
      description:
        "Søker i Patentstyrets register over norske varemerker og internasjonale registreringer med virkning i Norge. " +
        "Returnerer merketekst, søknads- og registreringsnummer, status, Nice-klasser, innehaver og merketype (ord, figur, kombinert, form, farge, lyd, posisjon, mønster, bevegelse, multimedia, hologram eller annet). " +
        "Registerets tekstsøk er ikke fonetisk: søk derfor også på stavevarianter, lydlike former og deler av sammensatte navn.",
      inputSchema: {
        text: z.string().min(1).describe("Merketeksten det skal søkes etter"),
        maxHits: z
          .number()
          .int()
          .min(1)
          .max(MAX_HITS_LIMIT)
          .optional()
          .describe(`Maks antall treff som hentes, side for side (standard ${DEFAULT_MAX_HITS}). Svaret sier fra (truncated) hvis registeret har flere.`),
        niceClasses: z
          .array(z.number().int().min(1).max(45))
          .optional()
          .describe("Begrens til Nice-klasser (1–45) som er relevante for virksomheten. Beslektede klasser tas med automatisk."),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ text: q, maxHits, niceClasses }) => toolResult(await searchTrademarks(q, { maxHits, niceClasses })),
  );

}
