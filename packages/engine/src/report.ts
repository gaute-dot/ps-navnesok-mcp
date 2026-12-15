import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { z } from "zod";
import type { CompanyHit, DomainHit, RiskLevel, ScoredHit, TrademarkHit } from "@navnesok/core";
import { FILING_LINKS, FILING_PRICES, filingCost, formatNok } from "@navnesok/core/filing";
import { signFactors, trademarkNotes, type FactorLevel } from "@navnesok/core/legal";
import { classLabel, classRelationLabel } from "@navnesok/core/nice";
import type { Lang } from "@navnesok/core/i18n";
import { NORDIC_REGISTERS } from "@navnesok/core/nordic";
import { industryEn, orgFormEn } from "@navnesok/core/sn";
import {
  classesText,
  companyStatusLabel,
  disclaimerText,
  labelsFor,
  MEANING_LANGS,
  meaningLabels,
  meaningLangList,
  meaningLangName,
  RISK_ORDER, ruleText, SOURCE_NAMES as SOURCE_NAME, statusLabel } from "@navnesok/core/labels";
import type { Analysis, ConflictFactors } from "./types";

/**
 * PDF-rapport av et navnesøk.
 *
 * Rapporten bygges av resultatet nettleseren allerede har (treff, vurderinger, klasser),
 * slik at søket ikke kjøres på nytt. Innholdet valideres og begrenses før det tegnes.
 */

// Skjemaet er tolerant: data kommer fra våre egne kilder og AI-en via nettleseren, og formen kan
// variere (tomme felt, lange tekster). For lang tekst kortes av, tomme verdier blir utelatt, og et
// enkelt treff som ikke passer, hoppes over i stedet for at hele rapporten avvises.
const cut = (max: number) => z.string().transform((s) => s.slice(0, max));
const optCut = (max: number) =>
  z
    .string()
    .nullish()
    .transform((v) => (v == null ? undefined : v.slice(0, max)))
    .catch(undefined);
const optBool = z.boolean().nullish().transform((v) => v ?? undefined).catch(undefined);

/** Liste der elementer som ikke passer, hoppes over, og som kortes av til `max`. */
function list<T extends z.ZodType>(item: T, max: number) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((a) =>
      a.flatMap((x) => {
        const r = item.safeParse(x);
        return r.success ? [r.data as z.output<T>] : [];
      }).slice(0, max),
    );
}

const riskLevel = z.enum(["high", "medium", "low", "none"]);
const classNo = z.number().int().min(1).max(45);
const similarity = z.object({ kind: cut(20), score: z.number(), reason: cut(400) });
const hitBase = {
  id: cut(300),
  similarity,
  risk: riskLevel,
  matchedQuery: cut(200).catch(""),
  classRelation: z.enum(["same", "related", "weak", "unrelated", "unknown"]).optional().catch(undefined),
};
const trademark = z.object({
  ...hitBase,
  source: z.literal("patentstyret"),
  name: cut(300),
  applicationNumber: optCut(40),
  registrationNumber: optCut(40),
  status: optCut(100),
  markType: z
    .enum(["ord", "figur", "kombinert", "form", "farge", "lyd", "posisjon", "monster", "bevegelse", "multimedia", "hologram", "annet", ""])
    .optional()
    .catch(undefined),
  active: z.boolean().catch(true),
  classes: list(classNo, 45),
  owner: optCut(300),
  url: optCut(500),
  applicationDate: optCut(40),
  registrationDate: optCut(40),
  expiryDate: optCut(40),
  international: optBool,
  goods: list(z.object({ class: z.number().int(), text: cut(400) }), 45).optional(),
  disclaimer: optCut(500),
  acquiredDistinctiveness: optBool,
});
const company = z.object({
  ...hitBase,
  source: z.literal("brreg"),
  name: cut(300),
  orgnr: cut(20),
  orgForm: optCut(40),
  orgFormCode: optCut(10),
  municipality: optCut(100),
  industry: optCut(300),
  industryCode: optCut(20),
  registered: optCut(40),
  active: z.boolean().catch(true),
  status: cut(40).catch("aktiv"),
  subunit: z.boolean().catch(false),
  url: cut(500).catch(""),
});
const domain = z.object({
  ...hitBase,
  source: z.enum(["norid", "domains"]),
  domain: cut(300),
  tld: cut(40).catch(""),
  status: z.enum(["available", "taken", "unknown"]).catch("unknown"),
  method: cut(20).catch("none"),
  registrar: optCut(200),
  registered: optCut(40),
  note: optCut(300),
});
const level = z.enum(["identical", "high", "medium", "low", "none"]).catch("none");
const finding = z.object({ word: cut(100), issue: cut(40), explanation: cut(600) });
const analysis = z.object({
  summary: cut(4000),
  relativeRisk: z.enum(["high", "medium", "low"]).catch("medium"),
  absoluteGrounds: z.object({
    risk: z.enum(["high", "medium", "low"]).catch("medium"),
    assessment: cut(4000),
    findings: list(finding, 20),
  }),
  conflicts: list(
    z.object({
      hitId: cut(300),
      risk: z.enum(["high", "medium", "low"]),
      reason: cut(2000),
      factors: z.object({
        visual: level,
        aural: level,
        conceptual: level,
        goodsServices: z.enum(["identical", "similar", "weak", "dissimilar", "unknown"]).catch("unknown"),
        earlierMarkStrength: z.enum(["high", "normal", "low", "unknown"]).catch("unknown"),
      }),
    }),
    40,
  ),
  variantsSearched: list(cut(200), 40),
  nextSteps: list(cut(800), 15),
});

const meanings = z.object({
  risk: z.enum(["high", "medium", "low", "none"]).catch("none"),
  summary: cut(2000),
  findings: list(
    z.object({
      language: z.enum(MEANING_LANGS),
      form: cut(200),
      meaning: cut(600),
      category: z.enum(["vulgar", "offensive", "slang", "negative", "unlucky"]),
      severity: z.enum(["high", "medium", "low"]),
      confidence: z.enum(["high", "medium", "low"]),
    }),
    40,
  ),
});

export const reportSchema = z.object({
  query: z.string().trim().min(2).max(120),
  description: optCut(2000),
  classes: list(classNo, 45),
  terms: z.record(z.string(), list(cut(300), 40)).optional().catch(undefined),
  overallRisk: riskLevel.catch("none"),
  relativeRisk: riskLevel.catch("none"),
  absoluteRisk: riskLevel.catch("none"),
  absolute: z
    .object({
      risk: z.enum(["high", "medium", "low"]),
      summary: cut(3000),
      findings: list(finding, 20),
      classes: list(z.number().int(), 45),
    })
    .nullish()
    .transform((v) => v ?? undefined)
    .catch(undefined),
  analysis: analysis.nullish().transform((v) => v ?? undefined).catch(undefined),
  /** Språksjekken: uheldige betydninger på andre språk. */
  meanings: meanings.nullish().transform((v) => v ?? undefined).catch(undefined),
  model: optCut(100),
  hits: list(z.discriminatedUnion("source", [trademark, company, domain]), 200),
  errors: list(cut(400), 20).optional(),
  /** Hvilke kilder som svarte. En kilde som ikke svarte, betyr at treff kan mangle. */
  sources: z
    .partialRecord(z.enum(["patentstyret", "brreg", "norid", "domains"]), z.object({ ok: z.boolean(), truncated: optBool.optional() }))
    .optional()
    .catch(undefined),
  /** Tidspunktet søket ble gjort (ISO). */
  searchedAt: optCut(40),
});

export type ReportData = z.infer<typeof reportSchema>;

export class ReportValidationError extends Error {
  constructor(readonly path: string) {
    super(`Ugyldige rapportdata${path ? ` (${path})` : ""}`);
    this.name = "ReportValidationError";
  }
}

export function validateReport(body: unknown): ReportData {
  const r = reportSchema.safeParse(body);
  if (!r.success) {
    // Bare stien til feltet, aldri verdien (den kan inneholde søkeordet).
    const path = r.error.issues[0]?.path.join(".") ?? "";
    throw new ReportValidationError(path);
  }
  return r.data;
}

// ---------- Tekster ----------

// ---------- Tegning ----------

const C = {
  moss: rgb(0x00 / 255, 0x30 / 255, 0x29 / 255),
  sprout: rgb(0xd2 / 255, 0xf2 / 255, 0x64 / 255),
  cream: rgb(0xfa / 255, 0xf6 / 255, 0xee / 255),
  text: rgb(0.12, 0.12, 0.12),
  muted: rgb(0.38, 0.38, 0.38),
  line: rgb(0.85, 0.85, 0.82),
  high: rgb(0.65, 0.15, 0.1),
  medium: rgb(0.7, 0.45, 0.05),
  low: rgb(0.1, 0.45, 0.25),
  none: rgb(0.1, 0.45, 0.25),
};
const RISK_COLOR: Record<RiskLevel, RGB> = { high: C.high, medium: C.medium, low: C.low, none: C.none };

const A4: [number, number] = [595.28, 841.89];
const M = 50;
const WIDTH = A4[0] - 2 * M;

/** Bytter ut tegn standardfonten ikke kan tegne (WinAnsi), så rapporten aldri feiler på uvanlige tegn. */
export function makeSanitizer(font: PDFFont): (s: string) => string {
  const supported = new Set(font.getCharacterSet());
  const replace: Record<string, string> = { "→": "->", "←": "<-", "≥": ">=", "≤": "<=", "×": "x", " ": " ", " ": " " };
  return (s) =>
    [...s.normalize("NFC").replace(/[\t\r]/g, " ")]
      .map((ch) => (ch === "\n" || supported.has(ch.codePointAt(0)!) ? ch : (replace[ch] ?? "?")))
      .join("");
}

class Writer {
  page!: PDFPage;
  y = 0;
  pageNo = 0;
  readonly clean: (s: string) => string;

  constructor(
    readonly doc: PDFDocument,
    readonly regular: PDFFont,
    readonly bold: PDFFont,
    readonly footer: string,
    readonly pageWord = "Side",
  ) {
    this.clean = makeSanitizer(regular);
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage(A4);
    this.pageNo++;
    this.y = A4[1] - M;
    this.page.drawText(this.clean(this.footer), { x: M, y: 28, size: 8, font: this.regular, color: C.muted });
    this.page.drawText(`${this.pageWord} ${this.pageNo}`, { x: A4[0] - M - 40, y: 28, size: 8, font: this.regular, color: C.muted });
  }

  ensure(h: number) {
    if (this.y - h < M) this.newPage();
  }

  wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const para of this.clean(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        // Ord som er bredere enn linjen, deles.
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > width) {
          let n = rest.length - 1;
          while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
          lines.push(rest.slice(0, n));
          rest = rest.slice(n);
        }
        line = rest;
      }
      lines.push(line);
    }
    return lines;
  }

  text(
    text: string,
    opts: { size?: number; bold?: boolean; color?: RGB; indent?: number; gap?: number; lineHeight?: number } = {},
  ) {
    const size = opts.size ?? 10;
    const font = opts.bold ? this.bold : this.regular;
    const indent = opts.indent ?? 0;
    const lh = opts.lineHeight ?? size * 1.4;
    for (const line of this.wrap(text, font, size, WIDTH - indent)) {
      this.ensure(lh);
      this.y -= lh;
      this.page.drawText(line, { x: M + indent, y: this.y + size * 0.25, size, font, color: opts.color ?? C.text });
    }
    this.y -= opts.gap ?? 4;
  }

  /** Etikett i fet skrift etterfulgt av verdi på samme linje (verdien brytes under ved behov). */
  field(label: string, value: string, indent = 0) {
    const size = 10;
    const labelText = this.clean(`${label}: `);
    const lw = this.bold.widthOfTextAtSize(labelText, size);
    const lines = this.wrap(value, this.regular, size, WIDTH - indent - lw);
    lines.forEach((line, i) => {
      this.ensure(14);
      this.y -= 14;
      if (i === 0) this.page.drawText(labelText, { x: M + indent, y: this.y + 2.5, size, font: this.bold, color: C.text });
      this.page.drawText(line, { x: M + indent + lw, y: this.y + 2.5, size, font: this.regular, color: C.text });
    });
    this.y -= 2;
  }

  heading(text: string) {
    // Plass til overskriften og noen linjer under, så den ikke blir stående alene nederst.
    this.ensure(110);
    this.y -= 18;
    this.text(text, { size: 14, bold: true, color: C.moss, gap: 2 });
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: M + WIDTH, y: this.y }, thickness: 1, color: C.sprout });
    this.y -= 8;
  }

  subheading(text: string, color: RGB = C.text) {
    this.ensure(70);
    this.y -= 6;
    this.text(text, { size: 11, bold: true, color, gap: 2 });
  }

  bullet(text: string, indent = 0) {
    const size = 10;
    const lines = this.wrap(text, this.regular, size, WIDTH - indent - 12);
    lines.forEach((line, i) => {
      this.ensure(14);
      this.y -= 14;
      if (i === 0) this.page.drawText("•", { x: M + indent, y: this.y + 2.5, size, font: this.regular, color: C.moss });
      this.page.drawText(line, { x: M + indent + 12, y: this.y + 2.5, size, font: this.regular, color: C.text });
    });
    this.y -= 2;
  }

  /** Farget risikoboks med overskrift og tekst. */
  riskBox(title: string, level: RiskLevel, body?: string) {
    const size = 10;
    const bodyLines = body ? this.wrap(body, this.regular, size, WIDTH - 24) : [];
    const h = 34 + bodyLines.length * 14;
    this.ensure(h + 8);
    const top = this.y;
    this.page.drawRectangle({ x: M, y: top - h, width: WIDTH, height: h, color: C.cream });
    this.page.drawRectangle({ x: M, y: top - h, width: 4, height: h, color: RISK_COLOR[level] });
    this.page.drawText(this.clean(title), { x: M + 14, y: top - 20, size: 12, font: this.bold, color: RISK_COLOR[level] });
    bodyLines.forEach((line, i) => {
      this.page.drawText(line, { x: M + 14, y: top - 36 - i * 14, size, font: this.regular, color: C.text });
    });
    this.y = top - h - 8;
  }

  rule() {
    this.ensure(10);
    this.y -= 4;
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: M + WIDTH, y: this.y }, thickness: 0.5, color: C.line });
    this.y -= 6;
  }
}

function dateNo(iso?: string, lang: Lang = "nb"): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString(lang === "en" ? "en-GB" : "nb-NO", { timeZone: "Europe/Oslo", ...(lang === "en" ? { dateStyle: "long" as const } : {}) });
}

type THit = ScoredHit & TrademarkHit;
type CHit = ScoredHit & CompanyHit;
type DHit = ScoredHit & DomainHit;

/** Bygger PDF-rapporten. Returnerer filens bytes. */
export async function buildReport(data: ReportData, now = new Date(), lang: Lang = "nb"): Promise<Uint8Array> {
  const en = lang === "en";
  const L = labelsFor(lang);
  const ML = meaningLabels(lang);
  const q = (s: string) => (en ? `\u201c${s}\u201d` : `«${s}»`);
  const tr = (s: string) => ruleText(s, lang);
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const stamp = now.toLocaleString(en ? "en-GB" : "nb-NO", { timeZone: "Europe/Oslo", dateStyle: en ? "long" : "short", timeStyle: "short" });
  doc.setTitle(`Navnesøk: ${data.query}`);
  doc.setSubject(en ? "Name search report on trademarks, company names and domains" : "Rapport fra navnesøk mot varemerker, foretaksnavn og domener");
  doc.setCreator("Navnesøk");
  doc.setProducer("Navnesøk (pdf-lib)");
  doc.setCreationDate(now);
  doc.setLanguage(en ? "en-GB" : "nb-NO");

  const w = new Writer(doc, regular, bold, en
      ? `Name search for ${q(data.query)}, created ${stamp}. Automated assessment, for guidance only and not binding.`
      : `Navnesøk for «${data.query}», laget ${stamp}. Automatisk vurdering, bare veiledende og ikke bindende.`, en ? "Page" : "Side");
  const hits = data.hits as ScoredHit[];
  const byId = new Map(hits.map((h) => [h.id, h]));
  const conflicts = new Map((data.analysis?.conflicts ?? []).map((c) => [c.hitId, c]));

  // Tittel
  w.page.drawRectangle({ x: 0, y: A4[1] - 8, width: A4[0], height: 8, color: C.moss });
  w.text(en ? "Navnesøk – report" : "Navnesøk – rapport", { size: 11, bold: true, color: C.moss, gap: 2 });
  w.text(q(data.query), { size: 24, bold: true, color: C.moss, gap: 6, lineHeight: 30 });
  w.field(en ? "Created" : "Laget", stamp);
  if (data.searchedAt) {
    w.field(
      en ? "Search run" : "Søket gjort",
      new Date(data.searchedAt).toLocaleString(en ? "en-GB" : "nb-NO", { timeZone: "Europe/Oslo", dateStyle: en ? "long" : "short", timeStyle: "short" }),
    );
  }
  w.field(
    en ? "Classes" : "Klasser",
    data.classes.length ? data.classes.map((c) => `${c} (${classLabel(c, lang).replace(/\.$/, "")})`).join(en ? "; " : ", ") : en ? "none chosen" : "ingen valgt",
  );
  if (data.description) w.field(en ? "Intended use" : "Bruk", data.description);
  w.field(
    en ? "Assessment" : "Vurdering",
    data.analysis
      ? en ? "Extended assessment and rule-based analysis" : "Utvidet vurdering og regelbasert analyse"
      : en ? "Rule-based analysis" : "Regelbasert analyse",
  );

  // Konklusjon
  w.heading(en ? "Conclusion" : "Konklusjon");
  w.riskBox(L.RISK_LABEL[data.overallRisk], data.overallRisk, data.analysis?.summary);
  w.text(disclaimerText(!!data.analysis, lang), { size: 9, bold: true });
  w.text(`${en ? "Application form" : "Søknadsskjema"}: ${FILING_LINKS.altinnForm}`, { size: 9, color: C.moss });
  w.field(en ? "Can the name be registered (absolute grounds)" : "Kan navnet registreres (absolutte hindre)", L.RISK_LABEL[data.absoluteRisk].toLowerCase());
  w.field(en ? "Conflict with earlier rights (relative grounds)" : "Konflikt med eldre rettigheter (relative hindre)", L.RISK_LABEL[data.relativeRisk].toLowerCase());
  if (data.meanings) {
    w.field(
      en ? "Unwanted meanings in other languages (reputation, not part of the overall risk)" : "Uheldige betydninger på andre språk (omdømme, teller ikke i samlet risiko)",
      ML.risk[data.meanings.risk].toLowerCase(),
    );
  }
  const down = (Object.entries(data.sources ?? {}) as [keyof typeof SOURCE_NAME, { ok: boolean }][])
    .filter(([, v]) => !v.ok)
    .map(([k]) => SOURCE_NAME[k]);
  const partial = (Object.entries(data.sources ?? {}) as [keyof typeof SOURCE_NAME, { ok: boolean; truncated?: boolean }][])
    .filter(([, v]) => v.ok && v.truncated)
    .map(([k]) => SOURCE_NAME[k]);
  if (partial.length) {
    w.text(
      en
        ? `${partial.join(" and ")} had more results than the search fetched. Results may be missing.`
        : `${partial.join(" og ")} hadde flere treff enn søket hentet. Treff kan mangle.`, { bold: true, color: C.medium });
  }
  if (down.length) {
    w.text(
      en
        ? `Did not respond: ${down.join(", ")}. Results from there are missing, and the assessment is incomplete.`
        : `Svarte ikke: ${down.join(", ")}. Treff derfra mangler, og vurderingen er ufullstendig.`, { bold: true, color: C.high });
  }
  for (const e of data.errors ?? []) w.text(`${en ? "Note" : "Merk"}: ${tr(e)}`, { color: C.high });

  // A. Absolutte hindre
  w.heading(en ? "A. Can the name be registered?" : "A. Kan navnet registreres?");
  const abs = data.analysis?.absoluteGrounds;
  const absText = abs?.assessment ?? data.absolute?.summary;
  if (absText) w.text(absText);
  const findings = abs?.findings ?? data.absolute?.findings ?? [];
  for (const f of findings) w.bullet(`${L.ISSUE_LABEL[f.issue] ?? f.issue} – ${q(f.word)}: ${f.explanation}`);
  if (!absText && !findings.length) w.text(en ? "No findings." : "Ingen funn.");
  if (!data.classes.length) {
    w.text(
      en
        ? "No classes were chosen, so descriptive words were not checked against the goods and services."
        : "Ingen klasser er valgt, så beskrivende ord er ikke sjekket mot varene og tjenestene.",
      { color: C.muted },
    );
  }

  // B. Relative hindre
  w.heading(en ? "B. Conflict with earlier rights" : "B. Konflikt med eldre rettigheter");
  if (data.analysis?.variantsSearched.length) w.field(en ? "Variants searched" : "Varianter søkt", data.analysis.variantsSearched.join(", "));

  const trademarks = hits
    .filter((h): h is THit => h.source === "patentstyret")
    .filter((h) => conflicts.has(h.id) || h.risk !== "none")
    .sort((a, b) => rank(b) - rank(a) || b.similarity.score - a.similarity.score);
  const companies = hits
    .filter((h): h is CHit => h.source === "brreg")
    .filter((h) => conflicts.has(h.id) || h.risk !== "none")
    .sort((a, b) => rank(b) - rank(a) || b.similarity.score - a.similarity.score);
  function rank(h: ScoredHit) {
    return RISK_ORDER[(conflicts.get(h.id)?.risk as RiskLevel | undefined) ?? h.risk];
  }

  w.subheading(`${en ? "Trademarks" : "Varemerker"} (${trademarks.length})`, C.moss);
  if (data.sources?.patentstyret && !data.sources.patentstyret.ok) {
    w.text(en ? "Patentstyret did not respond to every search, so trademarks may be missing." : "Patentstyret svarte ikke på alle søk, så varemerker kan mangle.", { color: C.high });
  }
  if (!trademarks.length && data.sources?.patentstyret?.ok !== false) w.text(en ? "No trademarks with a risk were found." : "Ingen varemerker med risiko ble funnet.");
  for (const h of trademarks.slice(0, 25)) {
    const c = conflicts.get(h.id);
    const r = (c?.risk as RiskLevel | undefined) ?? h.risk;
    w.rule();
    w.text(`${h.name}  ·  ${L.RISK_LABEL[r]}`, { bold: true, color: RISK_COLOR[r], gap: 2 });
    const ids = [
      h.registrationNumber && `${en ? "reg. no." : "reg.nr."} ${h.registrationNumber}`,
      h.applicationNumber && `${en ? "application no." : "søknadsnr."} ${h.applicationNumber}`,
    ]
      .filter(Boolean)
      .join(", ");
    w.text(
      [
        h.markType && L.MARK_TYPE_LABEL[h.markType],
        statusLabel(h.status, lang),
        ids,
        h.owner && `${en ? "owner" : "eier"}: ${h.owner}`,
        h.classes.length && classesText(h.classes, lang),
        h.international && (en ? "international registration" : "internasjonal registrering"),
      ]
        .filter(Boolean)
        .join(" · "),
      { size: 9, color: C.muted, gap: 2 },
    );
    w.text(c?.reason ?? tr(h.similarity.reason), { gap: 2 });
    if (c) {
      w.text(
        en
          ? `Visual ${L.LEVEL_LABEL[c.factors.visual]} · aural ${L.LEVEL_LABEL[c.factors.aural]} · conceptual ${L.LEVEL_LABEL[c.factors.conceptual]} · goods/services ${L.GOODS_LABEL[c.factors.goodsServices]} · earlier mark ${L.STRENGTH_LABEL[c.factors.earlierMarkStrength]}`
          : `Skrift ${L.LEVEL_LABEL[c.factors.visual]} · lyd ${L.LEVEL_LABEL[c.factors.aural]} · betydning ${L.LEVEL_LABEL[c.factors.conceptual]} · varer/tjenester ${L.GOODS_LABEL[c.factors.goodsServices]} · eldre merke ${L.STRENGTH_LABEL[c.factors.earlierMarkStrength]}`,
        { size: 9, color: C.muted, gap: 2 },
      );
    } else {
      const f = signFactors(data.query, h.name, h.similarity);
      w.text(
        en
          ? `Visual ${L.LEVEL_LABEL[f.visual]} · aural ${L.LEVEL_LABEL[f.aural]} · goods/services ${classRelationLabel(h.classRelation ?? "unknown", lang).toLowerCase()}`
          : `Skrift ${L.LEVEL_LABEL[f.visual]} · lyd ${L.LEVEL_LABEL[f.aural]} · varer/tjenester ${classRelationLabel(h.classRelation ?? "unknown").toLowerCase()}`,
        { size: 9, color: C.muted, gap: 2 },
      );
    }
    for (const n of trademarkNotes(h, now, lang)) w.bullet(n.text, 8);
    if (h.url) w.text(h.url, { size: 8, color: C.muted, gap: 2 });
  }
  if (trademarks.length > 25) w.text(en ? `… and ${trademarks.length - 25} more.` : `… og ${trademarks.length - 25} til.`, { color: C.muted });

  w.subheading(`${en ? "Company names" : "Foretaksnavn"} (${companies.length})`, C.moss);
  if (data.sources?.brreg && !data.sources.brreg.ok) {
    w.text(
      en ? "Enhetsregisteret did not respond to every search, so company names may be missing." : "Enhetsregisteret svarte ikke på alle søk, så foretaksnavn kan mangle.",
      { color: C.high },
    );
  }
  if (!companies.length && data.sources?.brreg?.ok !== false) w.text(en ? "No company names with a risk were found." : "Ingen foretaksnavn med risiko ble funnet.");
  for (const h of companies.slice(0, 20)) {
    const c = conflicts.get(h.id);
    const r = (c?.risk as RiskLevel | undefined) ?? h.risk;
    w.rule();
    w.text(`${h.name}  ·  ${L.RISK_LABEL[r]}`, { bold: true, color: RISK_COLOR[r], gap: 2 });
    w.text(
      [
        `${en ? "org. no." : "org.nr."} ${h.orgnr}`,
        companyStatusLabel(h.status, lang),
        (en && orgFormEn(h.orgFormCode, h.orgForm)) || h.orgForm,
        (en && industryEn(h.industryCode, h.industry)) || h.industry,
        h.municipality,
        h.classRelation && `${en ? "industry" : "bransje"}: ${classRelationLabel(h.classRelation, lang).toLowerCase()}`,
      ]
        .filter(Boolean)
        .join(" · "),
      { size: 9, color: C.muted, gap: 2 },
    );
    w.text(c?.reason ?? tr(h.similarity.reason), { gap: 2 });
  }
  if (companies.length > 20) w.text(en ? `… and ${companies.length - 20} more.` : `… og ${companies.length - 20} til.`, { color: C.muted });

  // C. Språksjekken
  if (data.meanings) {
    w.heading(en ? "C. Unwanted meanings in other languages" : "C. Uheldige betydninger på andre språk");
    w.text(data.meanings.summary);
    const order = { high: 0, medium: 1, low: 2 } as const;
    for (const f of [...data.meanings.findings].sort((a, b) => order[a.severity] - order[b.severity])) {
      w.bullet(`${meaningLangName(f.language, lang, true)} – ${q(f.form)}: ${f.meaning} (${ML.category[f.category]}, ${ML.confidence[f.confidence]})`);
    }
    w.text(
      en
        ? `Checked in ${meaningLangList(lang)}. The check is based on the AI's knowledge of the languages, not on a dictionary, and can both miss and misread meanings. Check important markets with a native speaker.`
        : `Sjekket på ${meaningLangList(lang)}. Sjekken bygger på KI-ens kunnskap om språkene, ikke på en ordbok, og kan både overse og feiltolke betydninger. Sjekk viktige markeder med noen som har språket som morsmål.`,
      { size: 9, color: C.muted },
    );
  }

  // Domener
  const domains = hits.filter((h): h is DHit => h.source === "norid" || h.source === "domains");
  if (domains.length) {
    w.heading(en ? "Domains" : "Domener");
    const groups: [DomainHit["status"], DHit[]][] = (["available", "taken", "unknown"] as const).map((s) => [
      s,
      domains.filter((d) => d.status === s).sort((a, b) => a.domain.localeCompare(b.domain)),
    ]);
    for (const [s, list] of groups) {
      if (list.length) w.field(L.DOMAIN_STATUS_LABEL[s][0]!.toUpperCase() + L.DOMAIN_STATUS_LABEL[s].slice(1), list.map((d) => d.domain).join(", "));
    }
    w.text(
      en
        ? "A taken domain does not prevent registration of the trademark, but can be a practical problem."
        : "Et opptatt domene hindrer ikke registrering av varemerket, men kan være et praktisk problem.",
      { size: 9, color: C.muted },
    );
  }

  // Neste steg
  if (data.analysis?.nextSteps.length) {
    w.heading(en ? "Next steps" : "Neste steg");
    data.analysis.nextSteps.forEach((s, i) => w.text(`${i + 1}. ${s}`, { indent: 0 }));
  }

  // Registre som ikke er sjekket
  w.heading(en ? "Not checked: Sweden, Denmark, Finland and the EU" : "Ikke sjekket: Sverige, Danmark, Finland og EU");
  w.text(
    en
      ? "The search covers Norwegian registers only. If the name will be used in Sweden, Denmark or Finland, the trademarks there and EU trademarks (which apply in those countries but not in Norway) must be checked in the registers below."
      : "Søket gjelder bare norske registre. Skal navnet brukes i Sverige, Danmark eller Finland, må varemerkene der og EU-varemerker (som gjelder i disse landene, men ikke i Norge) sjekkes i registrene under.",
  );
  for (const r of NORDIC_REGISTERS) {
    w.y -= 2;
    w.text(`${en ? r.regionEn : r.region}: ${r.name}`, { bold: true, gap: 0 });
    w.text(r.url, { size: 9, color: C.moss, gap: 0 });
    w.text(en ? r.noteEn : r.note, { size: 9, color: C.muted });
  }

  // Klar til å søke
  w.heading(en ? "Ready to apply?" : "Klar til å søke?");
  if (data.overallRisk === "high") {
    w.text(
      en
        ? "The search found a high risk. Reconsider the name or get advice before you pay the application fee."
        : "Søket fant høy risiko. Vurder navnet på nytt eller få råd før du betaler søknadsgebyret.",
      { color: C.high },
    );
  } else if (data.overallRisk === "medium") {
    w.text(en ? "The search found a medium risk. Review the results before you apply." : "Søket fant middels risiko. Se gjennom treffene før du søker.", { color: C.medium });
  }
  w.field(en ? "Mark text (word mark)" : "Merketekst (ordmerke)", data.query);
  if (!data.classes.length) w.field(en ? "Classes" : "Klasser", en ? "none chosen" : "ingen valgt");
  for (const c of data.classes) {
    const t = data.terms?.[String(c)] ?? [];
    w.field(`${en ? "Class" : "Klasse"} ${c}`, t.length ? `${t.join("; ")}.` : en ? "choose goods and services in the application" : "velg varer og tjenester i søknaden");
  }
  const cost = filingCost(data.classes.length || 1);
  w.field(
    en ? "Application fee" : "Søknadsgebyr",
    en
      ? `${formatNok(cost.total, lang)}${cost.classes > 1 ? ` (${formatNok(cost.base, lang)} with one class + ${cost.classes - 1} × ${formatNok(FILING_PRICES.perExtraClass, lang)})` : " with one class"}, prices retrieved ${dateNo(FILING_PRICES.checked, lang)}.`
      : `${formatNok(cost.total)}${cost.classes > 1 ? ` (${formatNok(cost.base)} med én klasse + ${cost.classes - 1} × ${formatNok(FILING_PRICES.perExtraClass)})` : " med én klasse"}, priser hentet ${dateNo(FILING_PRICES.checked)}.`,
  );
  for (const [label, url] of [
    [en ? "Application form (Altinn, in Norwegian)" : "Søknadsskjema (Altinn)", FILING_LINKS.altinnForm],
    [en ? "Prepare the application" : "Forbered søknaden", FILING_LINKS.prepare],
    [en ? "Prices" : "Priser", FILING_LINKS.prices],
  ] as const) {
    w.y -= 4;
    w.text(label, { bold: true, gap: 0 });
    w.text(url, { size: 9, color: C.moss });
  }

  // Om rapporten
  w.heading(en ? "About this report" : "Om rapporten");
  w.text(
    en
      ? `${disclaimerText(!!data.analysis, lang)} Trademark rights can also arise through use without registration. EU trademarks do not apply in Norway, but international registrations designating Norway do, and they are included in the search.`
      : `${disclaimerText(!!data.analysis)} Varemerkerett kan også oppstå ved innarbeidelse uten registrering. EU-varemerker gjelder ikke i Norge, men internasjonale registreringer som utpeker Norge, gjør det og er med i søket.`,
    { size: 9, color: C.muted },
  );
  w.text(
    en
      ? "Sources: Patentstyret's trademark register, Enhetsregisteret (Brønnøysund Register Centre), Norid and RDAP for other top-level domains. The registers may change after the search was run."
      : "Kilder: Patentstyrets varemerkeregister, Enhetsregisteret (Brønnøysundregistrene), Norid og RDAP for andre toppdomener. Registrene kan endre seg etter at søket ble gjort.",
    { size: 9, color: C.muted },
  );

  return doc.save();
}
