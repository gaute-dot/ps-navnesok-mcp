/**
 * Bygger klassedataene fra Patentstyrets offisielle, norske utgave av
 * Nice-klassifikasjonen (alfabetisk liste over varer og tjenester, PDF).
 *
 *   npm run nice:build                       # laster ned PDF-en fra patentstyret.no
 *   npm run nice:build -- path/til/liste.pdf # bruker en lokal PDF
 *
 * Krever `pdftotext` (poppler-utils). Kjøres når Patentstyret publiserer en ny
 * utgave (normalt 1. januar). Oppdater da NICE_PDF_URL nedenfor.
 *
 * Skriver:
 *   packages/core/src/nice/classes.json        – klasseoverskrifter (liten, brukes også i nettleseren)
 *   packages/mcp-servers/src/nice/ncl.json     – forklarende merknader og alle varer og tjenester
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const NICE_PDF_URL =
  "https://www.patentstyret.no/media/dokumenter/nice-klassifikasjon/varemerke_klassifikasjon_13utg_alfabetisk_2026.pdf";

export interface ParsedClass {
  class: number;
  kind: "goods" | "services";
  heading: string;
  note: string;
  includes: string[];
  excludes: string[];
}

export interface ParsedNice {
  edition: string;
  version: string;
  classes: ParsedClass[];
  /** [klasse, basisnummer, betegnelse] */
  terms: [number, string, string][];
}

const TERM_LINE = /^\s*(\d{1,2})\s+(\d{5,6})\s+(\S.*)$/;
const TERM_HEADER = /^\s*Klasse\s+Basisnummer\s+Varefortegnelse\s*$/;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Tolker teksten fra `pdftotext -layout`. Eksportert for testene. */
export function parseNiceText(raw: string): ParsedNice {
  const lines = raw.replace(/\f/g, "\n").split("\n");
  const edition = /(\w+)\s+UTGAVE/i.exec(raw)?.[1]?.toLowerCase() ?? "";
  const version = /Oppdatert\s+(\d{4}\.\d{2}\.\d{2})/.exec(raw)?.[1] ?? "";

  const firstTermHeader = lines.findIndex((l) => TERM_HEADER.test(l));
  if (firstTermHeader < 0) throw new Error("Fant ikke starten på den alfabetiske listen.");

  // 1. Klasselisten med forklarende merknader
  const classes: ParsedClass[] = [];
  let cur: ParsedClass | undefined;
  let mode: "heading" | "note" | "includes" | "excludes" = "heading";
  const pushBullet = (list: string[], line: string) => {
    const t = line.trim();
    if (t.startsWith("-")) list.push(clean(t.slice(1)));
    else if (list.length) list[list.length - 1] = clean(`${list[list.length - 1]} ${t}`);
  };
  for (const line of lines.slice(0, firstTermHeader)) {
    const t = line.trim();
    const m = /^Klasse (\d{1,2})\.?$/.exec(t);
    if (m) {
      const n = Number(m[1]);
      cur = { class: n, kind: n <= 34 ? "goods" : "services", heading: "", note: "", includes: [], excludes: [] };
      classes.push(cur);
      mode = "heading";
      continue;
    }
    if (!cur || !t) continue;
    if (/^Forklarende( bemerkninger)?$/.test(t) || (t === "bemerkninger" && mode === "note")) {
      mode = "note";
      continue;
    }
    if (/^Denne klassen omfatter spesielt:?$/i.test(t)) {
      mode = "includes";
      continue;
    }
    if (/^Denne klassen omfatter ikke:?$/i.test(t)) {
      mode = "excludes";
      continue;
    }
    if (mode === "heading") cur.heading = clean(`${cur.heading} ${t}`);
    else if (mode === "note") cur.note = clean(`${cur.note} ${t}`);
    else pushBullet(mode === "includes" ? cur.includes : cur.excludes, line);
  }

  // 2. Den alfabetiske listen
  const terms: [number, string, string][] = [];
  for (const line of lines.slice(firstTermHeader)) {
    if (TERM_HEADER.test(line) || !line.trim()) continue;
    const m = TERM_LINE.exec(line);
    if (m) {
      terms.push([Number(m[1]), m[2]!, clean(m[3]!)]);
    } else if (terms.length && /^\s{4,}\S/.test(line)) {
      // Fortsettelse av forrige betegnelse (lang tekst brutt over flere linjer).
      const last = terms[terms.length - 1]!;
      last[2] = clean(`${last[2]} ${line}`);
    }
  }
  for (const t of terms) t[2] = t[2].replace(/\s*\*$/, "");
  for (const c of classes) c.heading = c.heading.charAt(0).toUpperCase() + c.heading.slice(1);

  return { edition, version, classes, terms };
}

function validate(p: ParsedNice): void {
  const nums = p.classes.map((c) => c.class);
  const expected = Array.from({ length: 45 }, (_, i) => i + 1);
  if (JSON.stringify(nums) !== JSON.stringify(expected)) throw new Error(`Fant klassene ${nums.join(",")}, ventet 1–45.`);
  for (const c of p.classes) if (!c.heading) throw new Error(`Klasse ${c.class} mangler overskrift.`);
  if (p.terms.length < 5000) throw new Error(`Bare ${p.terms.length} varer og tjenester, ventet rundt 10 000.`);
  for (const [cls] of p.terms) if (cls < 1 || cls > 45) throw new Error(`Ugyldig klasse ${cls}.`);
}

async function main(): Promise<void> {
  const arg = process.argv[2];
  let pdf = arg;
  if (!pdf) {
    const dir = mkdtempSync(join(tmpdir(), "nice-"));
    pdf = join(dir, "nice.pdf");
    const res = await fetch(NICE_PDF_URL);
    if (!res.ok) throw new Error(`Nedlasting feilet: ${res.status}`);
    writeFileSync(pdf, Buffer.from(await res.arrayBuffer()));
  }
  const text = pdf.endsWith(".txt") ? readFileSync(pdf, "utf8") : execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 64 << 20 });
  const parsed = parseNiceText(text);
  validate(parsed);

  const source = {
    name: `Nice-klassifikasjonen, ${parsed.edition} utgave (versjon ${parsed.version}), norsk utgave`,
    publisher: "Patentstyret / WIPO",
    url: NICE_PDF_URL,
  };
  writeFileSync(
    "packages/core/src/nice/classes.json",
    JSON.stringify(
      { source, classes: parsed.classes.map((c) => ({ class: c.class, kind: c.kind, heading: c.heading })) },
      null,
      1,
    ) + "\n",
  );
  writeFileSync(
    "packages/mcp-servers/src/nice/ncl.json",
    JSON.stringify({
      source,
      classes: parsed.classes.map(({ class: n, note, includes, excludes }) => ({ class: n, note, includes, excludes })),
      terms: parsed.terms,
    }) + "\n",
  );
  console.log(`Skrev ${parsed.classes.length} klasser og ${parsed.terms.length} varer og tjenester (${source.name}).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
