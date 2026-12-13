/**
 * Fargene og fonten admin kan endre. Standardverdiene er de samme som i apps/web/app/globals.css.
 * Modulen er trygg å bruke i nettleseren (adminsiden forhåndsviser endringene).
 */

export interface ThemeColor {
  /** CSS-variabelen uten «--». */
  key: string;
  label: string;
  group: "Hovedfarger" | "Grønne og blå" | "Risiko og varsler" | "Grått";
  default: string;
}

export const THEME_COLORS: ThemeColor[] = [
  { key: "ps-moss-green", label: "Hovedfarge (overskrifter, knapper, topp)", group: "Hovedfarger", default: "#00342e" },
  { key: "ps-dark-green", label: "Mørk grønn (fokusring, lav risiko-tekst)", group: "Hovedfarger", default: "#004934" },
  { key: "ps-sprout-green", label: "Aksent (søkeknapp, markeringer)", group: "Hovedfarger", default: "#cef261" },
  { key: "ps-sprout-green-hover", label: "Aksent ved peker over", group: "Hovedfarger", default: "#d8f581" },
  { key: "ps-bg", label: "Bakgrunn", group: "Hovedfarger", default: "#fffef5" },
  { key: "ps-white", label: "Hvit (kort og felt)", group: "Hovedfarger", default: "#ffffff" },
  { key: "ps-black", label: "Brødtekst", group: "Hovedfarger", default: "#212121" },

  { key: "ps-green", label: "Grønn (lav risiko, kant)", group: "Grønne og blå", default: "#008760" },
  { key: "ps-cool-green", label: "Kjølig grønn", group: "Grønne og blå", default: "#009e6e" },
  { key: "ps-light-green", label: "Lys grønn (lav risiko, bakgrunn)", group: "Grønne og blå", default: "#d9ffe3" },
  { key: "ps-light-cool-green", label: "Lys kjølig grønn", group: "Grønne og blå", default: "#b0eec0" },
  { key: "ps-light-blue-green", label: "Lys blågrønn", group: "Grønne og blå", default: "#b1f2e6" },
  { key: "ps-blue", label: "Blå", group: "Grønne og blå", default: "#257fbb" },
  { key: "ps-light-blue", label: "Lys blå", group: "Grønne og blå", default: "#aee5ff" },

  { key: "ps-rust", label: "Rust (høy risiko, kant)", group: "Risiko og varsler", default: "#cf4c3b" },
  { key: "ps-dark-rust", label: "Mørk rust (risikotekst)", group: "Risiko og varsler", default: "#630608" },
  { key: "ps-light-rust", label: "Lys rust (middels risiko, bakgrunn)", group: "Risiko og varsler", default: "#ffd6ac" },
  { key: "ps-light-red", label: "Lys rød (høy risiko, bakgrunn)", group: "Risiko og varsler", default: "#f5cccb" },
  { key: "ps-gold", label: "Gull (middels risiko, kant)", group: "Risiko og varsler", default: "#8c7e37" },
  { key: "ps-light-purple", label: "Lys lilla (merknader)", group: "Risiko og varsler", default: "#dfd7f9" },

  { key: "ps-grey-100", label: "Grå 100", group: "Grått", default: "#f2f2f2" },
  { key: "ps-grey-300", label: "Grå 300", group: "Grått", default: "#cccccc" },
  { key: "ps-grey-500", label: "Grå 500", group: "Grått", default: "#7f807f" },
  { key: "ps-grey-700", label: "Grå 700 (hjelpetekst)", group: "Grått", default: "#666666" },
];

const COLOR_KEYS = new Set(THEME_COLORS.map((c) => c.key));

export function isThemeColorKey(key: string): boolean {
  return COLOR_KEYS.has(key);
}

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

/** Relativ luminans etter WCAG 2.x. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Kontrastforhold mellom to farger (1–21). WCAG AA krever 4,5 for vanlig tekst. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** Fargepar som må være lesbare: tekstfarge, bakgrunn og hvor paret brukes. */
export const CONTRAST_PAIRS: { fg: string; bg: string; where: string; min: number }[] = [
  { fg: "ps-black", bg: "ps-bg", where: "Brødtekst på bakgrunnen", min: 4.5 },
  { fg: "ps-moss-green", bg: "ps-bg", where: "Overskrifter og lenker på bakgrunnen", min: 4.5 },
  { fg: "ps-bg", bg: "ps-moss-green", where: "Tekst i toppfeltet", min: 4.5 },
  { fg: "ps-moss-green", bg: "ps-sprout-green", where: "Søkeknappen", min: 4.5 },
  { fg: "ps-white", bg: "ps-moss-green", where: "Valgte faner og knapper", min: 4.5 },
  { fg: "ps-dark-rust", bg: "ps-light-red", where: "Høy risiko", min: 4.5 },
  { fg: "ps-dark-rust", bg: "ps-light-rust", where: "Middels risiko", min: 4.5 },
  { fg: "ps-dark-green", bg: "ps-light-green", where: "Lav risiko", min: 4.5 },
  { fg: "ps-black", bg: "ps-light-purple", where: "Merknader", min: 4.5 },
  { fg: "ps-grey-700", bg: "ps-bg", where: "Hjelpetekst", min: 4.5 },
  { fg: "ps-dark-green", bg: "ps-white", where: "Ledig domene", min: 4.5 },
  { fg: "ps-dark-rust", bg: "ps-white", where: "Opptatt domene", min: 4.5 },
  { fg: "ps-grey-700", bg: "ps-white", where: "Ukjent domenestatus og hjelpetekst i kort", min: 4.5 },
];

/** Fargene som gjelder: standard, overstyrt av det admin har lagret. */
export function resolveColors(overrides: Record<string, string> = {}): Record<string, string> {
  return Object.fromEntries(THEME_COLORS.map((c) => [c.key, isHexColor(overrides[c.key]) ? overrides[c.key]! : c.default]));
}

/** Fargepar som ikke oppfyller kravet, med kontrasten avrundet til én desimal. */
export function contrastProblems(overrides: Record<string, string> = {}) {
  const colors = resolveColors(overrides);
  return CONTRAST_PAIRS.map((p) => ({ ...p, ratio: Math.round(contrastRatio(colors[p.fg]!, colors[p.bg]!) * 10) / 10 })).filter(
    (p) => p.ratio < p.min,
  );
}

/** Gyldig navn på en Google-font: bokstaver, tall og mellomrom. */
export function isFontFamily(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9 ]{0,39}$/.test(value.trim());
}
