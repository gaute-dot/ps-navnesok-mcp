/**
 * Bygger engelske navn på næringskoder og organisasjonsformer fra SSBs
 * klassifikasjonsdatabase (KLASS), slik at engelske sider kan vise dem uten
 * oppslag mot SSB mens søket kjører.
 *
 *   npm run ssb:build
 *
 * Kilder:
 *   - Standard for næringsgruppering (SN2025 og SN2007), KLASS-klassifikasjon 6
 *   - Organisasjonsform, KLASS-klassifikasjon 35
 *   - Enhetsregisterets egne navn på organisasjonsformene (data.brreg.no)
 *
 * Skriver packages/core/src/sn/names.json. Kjøres på nytt når SSB publiserer en
 * ny versjon av standardene.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const KLASS = "https://data.ssb.no/api/klass/v1/classifications";
const OUT = join(import.meta.dirname, "..", "packages", "core", "src", "sn", "names.json");

interface KlassCode {
  code: string;
  level: string;
  name: string;
}

async function codesAt(id: number, date: string, language: "nb" | "en"): Promise<KlassCode[]> {
  const res = await fetch(`${KLASS}/${id}/codesAt.json?date=${date}&language=${language}`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`KLASS ${id} (${language}, ${date}) svarte ${res.status}`);
  return ((await res.json()) as { codes: KlassCode[] }).codes;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Kode → navn for det mest detaljerte nivået (00.000), som er det Enhetsregisteret bruker. */
function byCode(codes: KlassCode[]): Map<string, string> {
  return new Map(codes.filter((c) => /^\d\d\.\d{3}$/.test(c.code)).map((c) => [c.code, clean(c.name)]));
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const [sn25nb, sn25en, sn07nb, sn07en, formEn] = await Promise.all([
    codesAt(6, today, "nb"),
    codesAt(6, today, "en"),
    codesAt(6, "2024-06-01", "nb"),
    codesAt(6, "2024-06-01", "en"),
    codesAt(35, today, "en"),
  ]);

  const n25 = byCode(sn25nb);
  const e25 = byCode(sn25en);
  const n07 = byCode(sn07nb);
  const e07 = byCode(sn07en);

  const industries: Record<string, string> = {};
  for (const [code, name] of e25) industries[code] = name;

  // SN2007-navn tas bare med der koden betyr noe annet (eller ikke finnes) i SN2025.
  // Nøkkelen er den norske teksten, så et treff i Enhetsregisteret kan avgjøre versjonen.
  const sn2007: Record<string, [string, string]> = {};
  for (const [code, en] of e07) {
    const nb = n07.get(code);
    if (!nb) continue;
    if (n25.get(code) === nb && e25.get(code) === en) continue;
    sn2007[code] = [nb, en];
  }

  const forms: Record<string, string> = {};
  for (const c of formEn) forms[c.code] = clean(c.name);

  // Enhetsregisteret kan ha andre norske navn enn SSB; dette er tekstene vi faktisk får.
  const res = await fetch("https://data.brreg.no/enhetsregisteret/api/organisasjonsformer", {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Enhetsregisteret svarte ${res.status}`);
  const brreg = (await res.json()) as { _embedded: { organisasjonsformer: { kode: string; beskrivelse: string }[] } };
  const formNames: Record<string, string> = {};
  for (const f of brreg._embedded.organisasjonsformer) if (forms[f.kode]) formNames[clean(f.beskrivelse)] = f.kode;

  const out = {
    source: "Statistisk sentralbyrå (KLASS 6 og 35) og Enhetsregisteret",
    fetched: today,
    industries,
    sn2007,
    forms,
    formNames,
  };
  writeFileSync(OUT, JSON.stringify(out) + "\n");
  console.log(
    `Skrev ${OUT}: ${Object.keys(industries).length} næringskoder, ${Object.keys(sn2007).length} fra SN2007, ${Object.keys(forms).length} organisasjonsformer.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
