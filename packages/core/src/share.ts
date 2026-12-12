/**
 * Lenker til et søk: navn, beskrivelse, klasser, kilder og AI ligger i adressen, så et søk kan
 * bokmerkes eller sendes videre. Alt leses med samme grenser som søke-API-et bruker.
 *
 * Eksempel: /?q=Fjellbris&klasser=30,43&beskrivelse=kaf%C3%A9
 */

export type ShareSource = "patentstyret" | "brreg" | "norid" | "domains";

export interface SharedSearch {
  query: string;
  description?: string;
  niceClasses: number[];
  /** Kildene som er med. Alle fire når lenken ikke sier noe. */
  sources: ShareSource[];
  ai: boolean;
}

export const ALL_SOURCES: readonly ShareSource[] = ["patentstyret", "brreg", "norid", "domains"];

/** Adresseparametrene for et søk. Standardverdier (alle kilder, AI på) tas ikke med. */
export function toSearchParams(s: SharedSearch): URLSearchParams {
  const p = new URLSearchParams();
  p.set("q", s.query.trim());
  if (s.description?.trim()) p.set("beskrivelse", s.description.trim());
  if (s.niceClasses.length) p.set("klasser", [...new Set(s.niceClasses)].sort((a, b) => a - b).join(","));
  const sources = ALL_SOURCES.filter((k) => s.sources.includes(k));
  if (sources.length !== ALL_SOURCES.length) p.set("kilder", sources.join(","));
  if (!s.ai) p.set("ai", "0");
  return p;
}

/** Leser et søk fra adressen. Gir undefined når navnet mangler eller er for kort. */
export function fromSearchParams(params: URLSearchParams): SharedSearch | undefined {
  const query = (params.get("q") ?? "").trim().slice(0, 120);
  if (query.length < 2) return undefined;
  const description = (params.get("beskrivelse") ?? "").trim().slice(0, 500) || undefined;
  const niceClasses = [
    ...new Set(
      (params.get("klasser") ?? "")
        .split(",")
        .map((c) => Number(c.trim()))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 45),
    ),
  ].sort((a, b) => a - b);
  const rawSources = params.get("kilder");
  const listed = rawSources === null ? [...ALL_SOURCES] : ALL_SOURCES.filter((k) => rawSources.split(",").includes(k));
  // En lenke uten gyldige kilder søker i alle, i stedet for i ingen.
  const sources = listed.length ? listed : [...ALL_SOURCES];
  return { query, description, niceClasses, sources, ai: params.get("ai") !== "0" };
}
