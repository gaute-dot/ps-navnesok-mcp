/**
 * Søknad om varemerkeregistrering hos Patentstyret.
 * Søknaden leveres i et innlogget skjema i Altinn; det kan ikke forhåndsutfylles
 * via en lenke. Navnesøket gir derfor lenken og innholdet klart til å kopiere.
 *
 * Prisene er hentet fra patentstyret.no/varemerke/priser 12.12.2026.
 * Oppdater FILING_PRICES når Patentstyret endrer gebyrene.
 */
export const FILING_LINKS = {
  /** Søknadsskjemaet i Altinn. */
  altinnForm: "https://info.altinn.no/skjemaoversikt/patentstyret/ny-soknad-om-varemerkeregistrering/",
  /** Patentstyrets råd før du søker. */
  prepare: "https://www.patentstyret.no/varemerke/forbered-varemerkesoknad",
  prices: "https://www.patentstyret.no/varemerke/priser",
} as const;

export const FILING_PRICES = {
  /** Søknadsgebyr, inkludert én klasse (NOK). */
  base: 3800,
  /** Tillegg per klasse utover den første (NOK). */
  perExtraClass: 1000,
  /** Når prisene sist ble kontrollert. */
  checked: "2026-12-12",
} as const;

export interface FilingCost {
  classes: number;
  base: number;
  extra: number;
  total: number;
}

/** Søknadsgebyr for et antall klasser (minst én klasse). */
export function filingCost(classCount: number): FilingCost {
  const classes = Math.max(1, Math.floor(classCount));
  const extra = (classes - 1) * FILING_PRICES.perExtraClass;
  return { classes, base: FILING_PRICES.base, extra, total: FILING_PRICES.base + extra };
}

export function formatNok(n: number, lang: "nb" | "en" = "nb"): string {
  if (lang === "en") return `NOK ${n.toLocaleString("en-GB")}`;
  return `kr ${n.toLocaleString("nb-NO").replace(/\u00a0/g, " ")}`;
}

/** Teksten brukeren kan lime inn i søknaden: merketekst, klasser og varer og tjenester. */
export function filingText(name: string, classes: number[], termsByClass: Record<number, string[]>): string {
  const lines = [`Merketekst (ordmerke): ${name}`, `Klasser: ${classes.join(", ") || "ikke valgt"}`, "", "Varer og tjenester:"];
  for (const c of classes) {
    const terms = termsByClass[c] ?? [];
    lines.push(`Klasse ${c}: ${terms.length ? `${terms.join("; ")}.` : "(velg varer og tjenester i søknaden)"}`);
  }
  return lines.join("\n");
}
