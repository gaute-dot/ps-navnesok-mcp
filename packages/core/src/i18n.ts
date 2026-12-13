/** Språkene siden finnes på. Norsk er standard; engelsk ligger under /en. */
export type Lang = "nb" | "en";

export const LANGS: readonly Lang[] = ["nb", "en"];

export function isLang(v: unknown): v is Lang {
  return v === "nb" || v === "en";
}

/** Språk fra en ukjent verdi (forespørsler): alt annet enn «en» er norsk. */
export function toLang(v: unknown): Lang {
  return v === "en" ? "en" : "nb";
}

/** Locale for datoer og tall. */
export const LOCALE: Record<Lang, string> = { nb: "nb-NO", en: "en-GB" };
