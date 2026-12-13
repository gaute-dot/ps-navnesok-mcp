"use client";

import { useCallback, useState } from "react";
import type { Lang } from "@navnesok/core/i18n";
import type { ClassSuggestionResult } from "@navnesok/engine";
import { apiPath, DICT } from "@/lib/i18n";

export type ClassResult = ClassSuggestionResult & { notice?: string; cached?: boolean };

/** Korteste beskrivelse /api/classes godtar. */
export const MIN_DESCRIPTION = 8;

/** Klassene som åpenbart eller trolig trengs. Disse velges automatisk. */
export const likelyClasses = (r: ClassResult): number[] =>
  r.suggestions.filter((s) => s.confidence !== "low").map((s) => s.class);

/** Betegnelsene per klasse, til «Klar til å søke?». */
export const termsOf = (r: ClassResult): Record<number, string[]> =>
  Object.fromEntries(r.suggestions.map((s) => [s.class, s.terms]));

/**
 * Klasseforslag fra beskrivelsen. Brukes både av knappen «Foreslå klasser» og av søket,
 * som henter forslag selv når beskrivelsen er fylt ut, men ingen klasser er valgt.
 */
export function useClassSuggestions(lang: Lang = "nb") {
  const t = DICT[lang];
  const [result, setResult] = useState<ClassResult | null>(null);
  /** Beskrivelsen forslagene gjelder. Forslag til en eldre beskrivelse er utdaterte. */
  const [resultFor, setResultFor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Henter forslag. Gir null og setter feilmeldingen hvis det ikke gikk. */
  const suggest = useCallback(async (description: string, ai: boolean): Promise<ClassResult | null> => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiPath("/api/classes", lang), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, ai }),
      });
      const body = (await res.json()) as ClassResult & { error?: string };
      if (!res.ok) throw new Error(body.error ?? t.classErrorCode(res.status));
      setResult(body);
      setResultFor(description);
      return body;
    } catch (e) {
      setError(e instanceof Error ? e.message : t.classError);
      return null;
    } finally {
      setLoading(false);
    }
  }, [lang, t]);

  const clear = useCallback(() => {
    setResult(null);
    setResultFor(null);
    setError(null);
  }, []);

  return { result, resultFor, loading, error, suggest, clear };
}

export type ClassSuggestions = ReturnType<typeof useClassSuggestions>;
