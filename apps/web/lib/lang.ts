import type { Lang } from "@navnesok/core/i18n";

/**
 * Språket for et API-kall: `?lang=en` i adressen. Leses før kroppen, så også feil
 * som «for stor forespørsel» kommer på riktig språk. Alt annet er norsk.
 */
export function requestLang(request: Request): Lang {
  try {
    return new URL(request.url).searchParams.get("lang") === "en" ? "en" : "nb";
  } catch {
    return "nb";
  }
}

/** Feil og merknader fra API-ene. */
export const API_TEXT = {
  nb: {
    tooLarge: "Forespørselen er for stor.",
    invalid: "Ugyldig forespørsel",
    tooManySearches: "For mange søk på kort tid. Vent litt og prøv igjen.",
    tooMany: "For mange forespørsler på kort tid. Vent litt og prøv igjen.",
    searchFailed: "Søket feilet uventet. Prøv igjen.",
    quotaGlobal: "Dagens kvote for utvidede vurderinger er brukt opp. Viser regelbasert vurdering.",
    quotaIp: "Du har brukt opp dagens utvidede vurderinger. Viser regelbasert vurdering.",
    classQuota: "Dagens kvote for utvidede klasseforslag er brukt opp. Forslagene er regelbaserte.",
    classAiFailed: "Utvidede klasseforslag var ikke tilgjengelige. Forslagene er regelbaserte.",
    classFailed: "Klasseforslaget feilet. Prøv igjen.",
    reportTooLarge: "Rapportdataene er for store.",
    reportInvalid: (field?: string) => `Rapporten kunne ikke lages: ugyldige data${field ? ` i «${field}»` : ""}.`,
    reportFailed: "Rapporten kunne ikke lages. Prøv igjen.",
  },
  en: {
    tooLarge: "The request is too large.",
    invalid: "Invalid request",
    tooManySearches: "Too many searches in a short time. Wait a moment and try again.",
    tooMany: "Too many requests in a short time. Wait a moment and try again.",
    searchFailed: "The search failed unexpectedly. Try again.",
    quotaGlobal: "Today's quota for extended assessments is used up. Showing the rule-based assessment.",
    quotaIp: "You have used up today's extended assessments. Showing the rule-based assessment.",
    // Den engelske siden har ingen regelbaserte klasseforslag (ordlisten er norsk).
    classQuota: "Today's quota for extended class suggestions is used up. Choose classes from the list.",
    classAiFailed: "Class suggestions in English use the extended assessment, which is not available right now. Choose classes from the list.",
    classFailed: "The class suggestion failed. Try again.",
    reportTooLarge: "The report data is too large.",
    reportInvalid: (field?: string) => `The report could not be created: invalid data${field ? ` in “${field}”` : ""}.`,
    reportFailed: "The report could not be created. Try again.",
  },
} as const;
