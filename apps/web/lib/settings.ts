import { isFontFamily, isHexColor, THEME_COLORS } from "@navnesok/core/theme";
import { DEFAULT_MODEL, isClaudeModel, type KvStore } from "@navnesok/engine";

/** Én fil i en kopiert font. Filen ligger i lagringen under font:<id>:<index>. */
export interface FontFaceSetting {
  weight: string;
  style: "normal" | "italic";
  unicodeRange?: string;
  index: number;
}

export interface FontSetting {
  family: string;
  id: string;
  faces: FontFaceSetting[];
  copiedAt: string;
}

/** Modellvalg fra adminsiden. Uten valg brukes NAVNESOK_MODEL eller standardmodellen. */
export interface AiSettings {
  /** Modellen som vurderer søk. */
  searchModel?: string;
  /** Modellen som foreslår klasser. */
  classModel?: string;
}

export interface SiteSettings {
  /** Bare fargene som avviker fra standard. */
  colors: Record<string, string>;
  ai?: AiSettings;
  /** Uten font brukes Roboto fra bygget. */
  font?: FontSetting;
  updatedAt?: string;
}

const KEY = "settings:site:v1";
/** Innstillingene skal ikke utløpe; ti år holder. */
export const FOREVER = 10 * 365 * 24 * 3600;

/** Fargene som avviker fra standard. Ukjente nøkler og ugyldige verdier tas ikke med. */
export function cleanColors(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object") return {};
  const out: Record<string, string> = {};
  for (const c of THEME_COLORS) {
    const v = (input as Record<string, unknown>)[c.key];
    if (isHexColor(v) && v.toLowerCase() !== c.default.toLowerCase()) out[c.key] = v.toLowerCase();
  }
  return out;
}

/** Bare kjente Claude-modeller godtas. */
export function cleanAi(input: unknown): AiSettings | undefined {
  if (!input || typeof input !== "object") return undefined;
  const { searchModel, classModel } = input as Record<string, unknown>;
  const out: AiSettings = {
    ...(isClaudeModel(searchModel) ? { searchModel } : {}),
    ...(isClaudeModel(classModel) ? { classModel } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** Modellene som faktisk brukes: adminvalg, så NAVNESOK_MODEL, så standard. */
export function resolveModels(settings: SiteSettings, env: NodeJS.ProcessEnv = process.env) {
  const fallback = env.NAVNESOK_MODEL || DEFAULT_MODEL;
  return { search: settings.ai?.searchModel ?? fallback, classes: settings.ai?.classModel ?? fallback };
}

const UNICODE_RANGE = /^[Uu+0-9A-Fa-f?, -]{1,2000}$/;
const WEIGHT = /^\d{3}( \d{3})?$/;

/** Leser lagrede innstillinger og forkaster alt som ikke er gyldig, så CSS-en aldri får fremmed innhold. */
export function parseSettings(raw: string | null): SiteSettings {
  if (!raw) return { colors: {} };
  try {
    const data = JSON.parse(raw) as Partial<SiteSettings>;
    const colors = cleanColors(data.colors);
    const f = data.font;
    const font =
      f && isFontFamily(f.family) && typeof f.id === "string" && /^[a-f0-9]{16}$/.test(f.id) && Array.isArray(f.faces)
        ? {
            family: f.family.trim(),
            id: f.id,
            copiedAt: String(f.copiedAt ?? ""),
            faces: f.faces
              .filter(
                (x) =>
                  x &&
                  WEIGHT.test(String(x.weight)) &&
                  (x.style === "normal" || x.style === "italic") &&
                  Number.isInteger(x.index) &&
                  x.index >= 0 &&
                  (!x.unicodeRange || UNICODE_RANGE.test(x.unicodeRange)),
              )
              .slice(0, 40),
          }
        : undefined;
    const ai = cleanAi(data.ai);
    return { colors, ...(font?.faces.length ? { font } : {}), ...(ai ? { ai } : {}), updatedAt: data.updatedAt };
  } catch {
    return { colors: {} };
  }
}

export async function getSettings(store: KvStore): Promise<SiteSettings> {
  return parseSettings(await store.get(KEY));
}

/** Innstillingene holdes i minnet i 30 sekunder, så søkene ikke spør Redis hver gang. */
const CACHE_MS = 30_000;
let cached: { at: number; value: SiteSettings } | undefined;

export async function getSettingsCached(store: KvStore, now = Date.now()): Promise<SiteSettings> {
  if (cached && now - cached.at < CACHE_MS) return cached.value;
  const value = await getSettings(store).catch(() => cached?.value ?? { colors: {} });
  cached = { at: now, value };
  return value;
}

export async function saveSettings(store: KvStore, settings: SiteSettings): Promise<SiteSettings> {
  const next = { ...settings, updatedAt: new Date().toISOString() };
  await store.set(KEY, JSON.stringify(next), FOREVER);
  cached = { at: Date.now(), value: next };
  return next;
}

/** CSS-en som legges over globals.css. html:root har høyere spesifisitet enn :root, så rekkefølgen spiller ingen rolle. */
export function themeCss(settings: SiteSettings): string {
  const lines: string[] = ["/* Innstillinger fra adminsiden */"];
  const vars = Object.entries(settings.colors).map(([k, v]) => `--${k}:${v};`);
  if (settings.font) {
    const { family, id, faces } = settings.font;
    for (const f of faces) {
      lines.push(
        `@font-face{font-family:"${family}";font-style:${f.style};font-weight:${f.weight};font-display:swap;` +
          `src:url(/api/font/${id}/${f.index}) format("woff2");${f.unicodeRange ? `unicode-range:${f.unicodeRange};` : ""}}`,
      );
    }
    vars.push(`--font:"${family}",var(--font-roboto),"Roboto",system-ui,sans-serif;`);
  }
  if (vars.length) lines.push(`html:root{${vars.join("")}}`);
  return lines.join("\n") + "\n";
}
