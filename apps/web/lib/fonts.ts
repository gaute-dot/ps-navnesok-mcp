import { createHash } from "node:crypto";
import { isFontFamily } from "@navnesok/core/theme";
import type { KvStore } from "@navnesok/engine";
import { FOREVER, type FontFaceSetting, type FontSetting } from "./settings";

/** Google gir woff2 bare til nyere nettlesere, derfor en vanlig nettleser-UA. */
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
/** Norsk tekst trenger latin og latin-ext. Andre skriftsystemer tas ikke med. */
const SUBSETS = new Set(["latin", "latin-ext"]);
/** Vektene siden bruker. Hvis fonten mangler noen, prøves færre. */
const WEIGHT_SETS = ["400;500;700", "400;700", "400"];
const MAX_FILE = 600 * 1024;
const MAX_TOTAL = 2 * 1024 * 1024;

export class FontCopyError extends Error {}

export interface ParsedFace {
  subset: string;
  style: "normal" | "italic";
  weight: string;
  url: string;
  unicodeRange?: string;
}

/** Leser @font-face-blokkene fra Googles CSS. Bare filer fra fonts.gstatic.com godtas. */
export function parseGoogleCss(css: string): ParsedFace[] {
  const out: ParsedFace[] = [];
  const re = /\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g;
  for (const m of css.matchAll(re)) {
    const [, subset, body] = m;
    const prop = (name: string) => new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(body!)?.[1]?.trim();
    const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)\s'"]+\.woff2)\)/.exec(body!)?.[1];
    const style = prop("font-style");
    const weight = prop("font-weight");
    if (!url || !weight || !/^\d{3}( \d{3})?$/.test(weight) || (style !== "normal" && style !== "italic")) continue;
    out.push({ subset: subset!, style, weight, url, unicodeRange: prop("unicode-range") });
  }
  return out;
}

async function fetchCss(family: string): Promise<string> {
  const name = encodeURIComponent(family.trim()).replace(/%20/g, "+");
  for (const weights of WEIGHT_SETS) {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=${name}:wght@${weights}&display=swap`, {
      headers: { "user-agent": UA },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return res.text();
    if (res.status !== 400) throw new FontCopyError(`Google Fonts svarte ${res.status}.`);
  }
  throw new FontCopyError(`Fant ikke fonten «${family}» hos Google Fonts. Sjekk stavemåten på fonts.google.com.`);
}

/**
 * Henter en Google-font én gang og lagrer filene i vår egen lagring, så de besøkende aldri
 * kontakter Google. Gir fontinnstillingen som skal lagres.
 */
export async function copyGoogleFont(family: string, store: KvStore, now = new Date()): Promise<FontSetting> {
  if (!isFontFamily(family)) throw new FontCopyError("Ugyldig fontnavn. Bruk navnet slik det står på fonts.google.com.");
  const faces = parseGoogleCss(await fetchCss(family)).filter((f) => SUBSETS.has(f.subset));
  if (!faces.length) throw new FontCopyError(`Fonten «${family}» har ikke latinske tegn.`);

  const id = createHash("sha256").update(`${family}:${now.toISOString()}`).digest("hex").slice(0, 16);
  const files = new Map<string, number>();
  const settings: FontFaceSetting[] = [];
  let total = 0;
  for (const f of faces) {
    let index = files.get(f.url);
    if (index === undefined) {
      const res = await fetch(f.url, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new FontCopyError(`Kunne ikke hente fontfilen (${res.status}).`);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.subarray(0, 4).toString("latin1") !== "wOF2") throw new FontCopyError("Fontfilen er ikke woff2.");
      if (bytes.length > MAX_FILE) throw new FontCopyError("Fontfilen er for stor.");
      total += bytes.length;
      if (total > MAX_TOTAL) throw new FontCopyError("Fonten er for stor til å lagres.");
      index = files.size;
      files.set(f.url, index);
      await store.set(`font:${id}:${index}`, bytes.toString("base64"), FOREVER);
    }
    settings.push({ weight: f.weight, style: f.style, unicodeRange: f.unicodeRange, index });
  }
  return { family: family.trim(), id, faces: settings, copiedAt: now.toISOString() };
}

/** Leser en lagret fontfil. */
export async function readFontFile(store: KvStore, id: string, index: string): Promise<Buffer | null> {
  if (!/^[a-f0-9]{16}$/.test(id) || !/^\d{1,2}$/.test(index)) return null;
  const b64 = await store.get(`font:${id}:${index}`);
  return b64 ? Buffer.from(b64, "base64") : null;
}
