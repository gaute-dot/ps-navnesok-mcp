import { domainToASCII } from "node:url";
import { stripLegalForm } from "./similarity";

/** Tegn Norid tillater i .no-domener utover a–z, 0–9 og bindestrek. */
const NORID_IDN = "æøåàáäâçéèêëíìîïñóòôöúùüûýÿšžčđŋŧ";

/**
 * Lager domeneetiketter (delen før punktum) fra et navn. Returnerer både en
 * ren ASCII-variant (æ → ae, ø → o, å → aa) og eventuelt en IDN-variant med æøå.
 */
export function domainLabels(name: string): { ascii: string; idn?: string } {
  const base = stripLegalForm(name).toLowerCase().trim();
  const idn = base
    .replace(/&/g, "og")
    .replace(/\s+/g, "-")
    .replace(new RegExp(`[^a-z0-9\\-${NORID_IDN}]`, "g"), "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 63);
  const ascii = idn
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "aa")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 63);
  return idn !== ascii ? { ascii, idn } : { ascii };
}

/** Gjør om et domenenavn med æøå til punycode (xn--) for oppslag. */
export function toPunycode(domain: string): string {
  return domainToASCII(domain.toLowerCase()) || domain.toLowerCase();
}

export function isValidLabel(label: string): boolean {
  return /^[a-z0-9æøåàáäâçéèêëíìîïñóòôöúùüûýÿšžčđŋŧ]([a-z0-9æøåàáäâçéèêëíìîïñóòôöúùüûýÿšžčđŋŧ-]{0,61}[a-z0-9æøåàáäâçéèêëíìîïñóòôöúùüûýÿšžčđŋŧ])?$/.test(
    label,
  );
}

/** Standardutvalg av toppdomener som sjekkes utenom .no. */
export const DEFAULT_TLDS = ["com", "net", "org", "eu", "se", "dk", "fi", "de", "io", "ai", "app", "co"];
