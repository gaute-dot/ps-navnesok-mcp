/**
 * Engelske navn på næringskoder og organisasjonsformer fra Enhetsregisteret.
 *
 * Dataene kommer fra SSBs klassifikasjonsdatabase (KLASS) og bygges med
 * `npm run ssb:build`; ingen oppslag mot SSB skjer mens søket kjører.
 * Enhetsregisteret bruker SN2025, men eldre oppføringer kan ha koder fra SN2007.
 * Der samme kode betyr noe annet i de to versjonene, avgjør den norske teksten
 * fra Enhetsregisteret hvilken versjon som gjelder.
 */
import NAMES from "./names.json";

interface Names {
  industries: Record<string, string>;
  sn2007: Record<string, [string, string]>;
  forms: Record<string, string>;
  formNames: Record<string, string>;
}

const DATA = NAMES as unknown as Names;

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Engelsk navn på en næringskode, eller undefined om koden er ukjent. */
export function industryEn(code: string | undefined, nb?: string): string | undefined {
  if (!code) return undefined;
  const old = DATA.sn2007[code];
  const current = DATA.industries[code];
  if (old && (!current || (nb && norm(old[0]) === norm(nb)))) return old[1];
  return current;
}

/** Engelsk navn på en organisasjonsform, ut fra koden (AS, ENK …) eller Enhetsregisterets norske navn. */
export function orgFormEn(code: string | undefined, nb?: string): string | undefined {
  const c = code ?? (nb ? DATA.formNames[nb.replace(/\s+/g, " ").trim()] : undefined);
  return c ? DATA.forms[c] : undefined;
}
