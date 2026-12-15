import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { isNiceClass, NICE_CLASSES, NICE_SOURCE, niceClass, relatedClasses } from "@navnesok/core";
import data from "../nice/ncl.json";
import { checkDistinctiveness } from "./distinctiveness";
import { toolResult } from "./util";

/** Én vare eller tjeneste fra den offisielle, norske listen. */
export interface NiceTerm {
  class: number;
  /** WIPO-basisnummer. */
  base: string;
  term: string;
}

export interface NiceClassDetail {
  class: number;
  kind: "goods" | "services";
  label: string;
  heading: string;
  note: string;
  includes: string[];
  excludes: string[];
  related: ReturnType<typeof relatedClasses>;
}

const TERMS: NiceTerm[] = (data.terms as [number, string, string][]).map(([c, base, term]) => ({ class: c, base, term }));
const NOTES = new Map(data.classes.map((c) => [c.class, c]));

const STOPWORDS = new Set(
  (
    "og i for av til med på en et ei som vi jeg du de der det er være fra å om eller men ikke så også samt " +
    "skal vil kan har ha ble blir våre vår vårt min mitt mine deres dere hos under over etter mot ut inn " +
    "bl blant annet mv osv f eks the and of for to in on with a an our we " +
    // Vanlige ord i beskrivelser av virksomheter som ikke sier noe om varene eller tjenestene.
    "lage lager lages driver drive drift selge selger selges salg tilby tilbyr levere leverer leveranse " +
    "produkter produkt produksjon produserer tjenester tjeneste varer vare bedrift bedrifter firma kunder kunde " +
    "små liten store stor ny nye egen eget egne nett nettet online norge norsk norske bergen oslo trondheim stavanger"
  ).split(" "),
);

/**
 * Små bokstaver, bare bokstaver og tall. Aksenter fjernes (kafé → kafe, crème → creme),
 * men æ, ø og å beholdes, siden de er egne bokstaver på norsk.
 */
function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/(?!\u030a)[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .split(/[^a-z0-9æøå]+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/** Endelser som gjør et ord til en virksomhet eller tjeneste: «kafétjenester», «kafédrift». */
const SERVICE_SUFFIXES = ["tjenester", "tjeneste", "virksomheter", "virksomhet", "drift"];

/**
 * Formene ett søkeord kan treffe listen med: ordet selv, «café» stavet norsk (kafé),
 * og første del når ordet slutter på en tjenesteendelse.
 */
function variants(word: string): string[] {
  const out = new Set([word]);
  if (word.startsWith("cafe")) out.add(`kafe${word.slice(4)}`);
  for (const w of [...out]) {
    const suffix = SERVICE_SUFFIXES.find((x) => w.endsWith(x) && w.length - x.length >= 3);
    if (suffix) out.add(w.slice(0, -suffix.length));
  }
  return [...out];
}

/**
 * Om et søkeord treffer et ord i en betegnelse. Som `wordsMatch`, og i tillegg når søkeordet
 * er første del av et sammensatt ord i listen («restaurant» i «restauranttjenester»).
 * Bare for søk i listen: særpregssjekken bruker den strengere `wordsMatch`.
 */
function termMatch(q: string, w: string): boolean {
  return wordsMatch(q, w) || (q.length >= 5 && w.length > q.length && w.startsWith(q));
}

const INDEX = TERMS.map((t) => ({ t, words: tokens(t.term) }));

/** Alle ordene i den offisielle listen. Brukes til å finne siste del av sammensatte ord. */
const VOCAB = new Set(INDEX.flatMap((i) => i.words));

/**
 * Om `short` er siste del av det sammensatte ordet `long`. Siste del er det lengste ordet fra
 * listen som `long` slutter på: «hotellreservering» slutter på «reservering», så «servering»
 * er ikke siste del, mens «matservering» slutter på «servering».
 */
function isCompoundTail(short: string, long: string): boolean {
  for (let i = 1; i < long.length - short.length; i++) if (VOCAB.has(long.slice(i))) return false;
  return true;
}

/**
 * Om et ord i beskrivelsen og et ord i en betegnelse er «samme ord»:
 * likt, bøyd form (kaffe/kaffen, bakevare/bakevarer) eller siste del av et
 * sammensatt ord på minst fem bokstaver (iskrem/veganiskrem, servering/matservering).
 */
export function wordsMatch(q: string, w: string): boolean {
  if (q === w) return true;
  const [short, long] = q.length <= w.length ? [q, w] : [w, q];
  if (short.length < 4) return false;
  if (long.startsWith(short) && long.length - short.length <= 3) return true;
  // Siste del av et sammensatt ord. Første del må være et ord på minst tre bokstaver,
  // så «servering» ikke treffer «reservering», og ingen lengre ord fra listen kan være siste del,
  // så «servering» heller ikke treffer «hotellreservering».
  return short.length >= 5 && long.length - short.length >= 3 && long.endsWith(short) && isCompoundTail(short, long);
}

/** Søker i varene og tjenestene. Treff der flere av søkeordene finnes, rangeres først. */
export function searchTerms(query: string, opts: { classes?: number[]; limit?: number } = {}): NiceTerm[] {
  const q = [...new Set(tokens(query))].map(variants);
  if (!q.length) return [];
  const only = opts.classes?.length ? new Set(opts.classes) : undefined;
  const scored: { t: NiceTerm; score: number }[] = [];
  for (const { t, words } of INDEX) {
    if (only && !only.has(t.class)) continue;
    let hits = 0;
    for (const forms of q) if (words.some((w) => forms.some((f) => termMatch(f, w)))) hits += 1;
    if (!hits) continue;
    // Andel av søkeordene som traff, litt foretrukket korte, presise betegnelser.
    const score = hits / q.length + hits / Math.max(words.length, 1) / 4;
    scored.push({ t, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.t.term.length - b.t.term.length)
    .slice(0, opts.limit ?? 30)
    .map((s) => s.t);
}

export interface RankedClass {
  class: number;
  label: string;
  score: number;
  terms: string[];
}

/**
 * Regelbasert klasseforslag ut fra en fri beskrivelse: hvert ord i beskrivelsen
 * slås opp i listen, og klassene med flest og best treff rangeres først.
 * Brukes når AI ikke er tilgjengelig, og som utgangspunkt for AI-en.
 */
export function rankClasses(description: string, limit = 6): RankedClass[] {
  const words = [...new Set(tokens(description))];
  const byClass = new Map<number, { score: number; terms: Map<string, number> }>();
  for (const w of words) {
    // Hvert ord bidrar med sine beste treff, slik at vanlige ord ikke drukner resten.
    const hits = INDEX.filter(({ words: ws }) => ws.some((x) => wordsMatch(w, x)));
    if (!hits.length || hits.length > 400) continue;
    const weight = 1 / Math.sqrt(hits.length);
    const perClass = new Map<number, number>();
    for (const { t, words: ws } of hits) perClass.set(t.class, (perClass.get(t.class) ?? 0) + 1 / ws.length);
    for (const [c, s] of perClass) {
      const e = byClass.get(c) ?? { score: 0, terms: new Map<string, number>() };
      e.score += weight * Math.min(s, 3);
      byClass.set(c, e);
    }
    for (const { t, words: ws } of hits) {
      const e = byClass.get(t.class)!;
      e.terms.set(t.term, (e.terms.get(t.term) ?? 0) + 1 / ws.length);
    }
  }
  return [...byClass]
    .map(([c, e]) => ({
      class: c,
      label: niceClass(c)?.label ?? "",
      score: Math.round(e.score * 100) / 100,
      terms: [...e.terms].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).slice(0, 8).map(([t]) => t),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function classDetail(n: number): NiceClassDetail | undefined {
  const c = niceClass(n);
  const notes = NOTES.get(n);
  if (!c || !notes) return undefined;
  return {
    class: n,
    kind: c.kind,
    label: c.label,
    heading: c.heading,
    note: notes.note,
    includes: notes.includes,
    excludes: notes.excludes,
    related: relatedClasses(n),
  };
}

/** Om en betegnelse finnes i den offisielle listen for klassen (uavhengig av store/små bokstaver). */
export function findTerm(cls: number, term: string): NiceTerm | undefined {
  const t = term.trim().toLowerCase();
  return TERMS.find((x) => x.class === cls && x.term.toLowerCase() === t);
}

export const NICE_TERM_COUNT = TERMS.length;

export function createNiceServer(): McpServer {
  const server = new McpServer({ name: "navnesok-nice", version: "0.1.0" });
  registerNiceTools(server);
  return server;
}

export function registerNiceTools(server: McpServer): void {
  server.registerTool(
    "search_goods_services",
    {
      title: "Søk i varer og tjenester (Nice)",
      description:
        `Søker i den offisielle norske listen over ${TERMS.length} varer og tjenester i Nice-klassifikasjonen (${NICE_SOURCE.name}). ` +
        "Returnerer klasse, WIPO-basisnummer og offisiell betegnelse. Bruk korte søkeord (for eksempel «iskrem», «kaffebar», «app»).",
      inputSchema: {
        query: z.string().min(2).describe("Søkeord, ett eller flere"),
        classes: z.array(z.number().int().min(1).max(45)).optional().describe("Begrens til disse klassene"),
        limit: z.number().int().min(1).max(100).optional().describe("Maks antall treff (standard 30)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query, classes, limit }) => toolResult({ query, terms: searchTerms(query, { classes, limit }) }),
  );

  server.registerTool(
    "get_nice_class",
    {
      title: "Hent Nice-klasse",
      description:
        "Gir klasseoverskrift, forklarende merknader (hva klassen omfatter og ikke omfatter) og beslektede klasser for én Nice-klasse (1–45).",
      inputSchema: { class: z.number().int().min(1).max(45).describe("Klassenummer 1–45") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ class: n }) => {
      const d = classDetail(n);
      return d ? toolResult(d) : toolResult({ error: `Ukjent klasse ${n}` }, true);
    },
  );

  server.registerTool(
    "rank_classes_for_description",
    {
      title: "Foreslå klasser ut fra en beskrivelse (regelbasert)",
      description:
        "Slår opp hvert ord i en fri beskrivelse av virksomheten i den offisielle listen og rangerer klassene etter treff. " +
        "Raskt utgangspunkt; vurder resultatet, for listen kjenner ikke sammenhengen ordene står i.",
      inputSchema: { description: z.string().min(3).describe("Hva navnet skal brukes til, med vanlige ord") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ description }) => toolResult({ classes: rankClasses(description) }),
  );

  server.registerTool(
    "check_distinctiveness",
    {
      title: "Sjekk særpreg (absolutte registreringshindre)",
      description:
        "Regelbasert sjekk av om navnet i seg selv kan registreres som varemerke: finner ord som beskriver varene eller tjenestene " +
        "i de valgte klassene (slått opp i den offisielle listen), rosende ord, generelle ord, geografiske navn og for korte navn. " +
        "Fanger de åpenbare tilfellene; vurder resultatet selv.",
      inputSchema: {
        name: z.string().min(1).describe("Navnet som skal vurderes"),
        classes: z.array(z.number().int().min(1).max(45)).optional().describe("Klassene navnet skal brukes i"),
        lang: z.enum(["nb", "en"]).optional().describe("Språket forklaringene skal ha. Standard: nb"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name, classes, lang }) => toolResult(checkDistinctiveness(name, classes ?? [], lang ?? "nb")),
  );

  server.registerTool(
    "list_nice_classes",
    {
      title: "Liste over alle Nice-klasser",
      description: "Alle 45 klassene med offisiell overskrift. Klasse 1–34 er varer, 35–45 er tjenester.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => toolResult({ source: NICE_SOURCE, classes: NICE_CLASSES }),
  );
}

export { isNiceClass };
