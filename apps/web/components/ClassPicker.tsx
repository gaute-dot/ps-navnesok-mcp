"use client";

import { useState } from "react";
import { NICE_CLASSES, NICE_SOURCE, niceClass } from "@navnesok/core/nice";
import type { ClassSuggestion, ClassSuggestionResult } from "@navnesok/engine";

type Result = ClassSuggestionResult & { notice?: string; cached?: boolean };

const CONFIDENCE_LABEL: Record<ClassSuggestion["confidence"], string> = {
  high: "Trengs",
  medium: "Trengs trolig",
  low: "Avhenger av planene",
};

/**
 * Beskrivelse av virksomheten → foreslåtte Nice-klasser. Brukeren velger klassene
 * som skal vektes i søket; betegnelsene blir et utkast til varefortegnelse.
 */
export function ClassPicker({
  description,
  onDescription,
  classes,
  onClasses,
  onTerms,
  ai,
}: {
  description: string;
  onDescription: (d: string) => void;
  classes: number[];
  onClasses: (c: number[]) => void;
  /** Betegnelsene per klasse fra siste forslag, til «Klar til å søke?». */
  onTerms?: (t: Record<number, string[]>) => void;
  ai: boolean;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const toggle = (c: number, on: boolean) =>
    onClasses(on ? [...new Set([...classes, c])].sort((a, b) => a - b) : classes.filter((x) => x !== c));

  const suggest = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, ai }),
      });
      const body = (await res.json()) as Result & { error?: string };
      if (!res.ok) throw new Error(body.error ?? `Klasseforslaget feilet (${res.status})`);
      setResult(body);
      onTerms?.(Object.fromEntries(body.suggestions.map((s) => [s.class, s.terms])));
      // Klassene som åpenbart eller trolig trengs, velges automatisk.
      onClasses(
        [...new Set([...classes, ...body.suggestions.filter((s) => s.confidence !== "low").map((s) => s.class)])].sort(
          (a, b) => a - b,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Klasseforslaget feilet.");
    } finally {
      setLoading(false);
    }
  };

  const termsByClass = new Map((result?.suggestions ?? []).map((s) => [s.class, s.terms]));
  const draft = classes
    .filter((c) => termsByClass.get(c)?.length)
    .map((c) => `Klasse ${c}: ${termsByClass.get(c)!.join("; ")}.`)
    .join("\n");

  const copy = async () => {
    await navigator.clipboard.writeText(draft);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="class-panel">
      <div className="field">
        <label htmlFor="desc">Hva skal navnet brukes til?</label>
        <textarea
          id="desc"
          rows={2}
          placeholder="F.eks. vi selger vegansk iskrem fra en matbil og i nettbutikk"
          value={description}
          onChange={(e) => {
            onDescription(e.target.value);
            // Forslagene gjaldt den forrige beskrivelsen. Valgte klasser beholdes.
            if (result) setResult(null);
          }}
          maxLength={500}
        />
        <div className="class-panel-actions">
          <button
            className="btn btn--secondary btn--small"
            type="button"
            onClick={suggest}
            disabled={loading || description.trim().length < 8}
          >
            {loading ? "Finner klasser …" : "Foreslå klasser"}
          </button>
          <p className="hint">
            Beskriv varene og tjenestene med vanlige ord. Klassene avgjør hvilke varemerker som faktisk er i konflikt.
          </p>
        </div>
      </div>

      {error && <p className="notice notice--error">{error}</p>}
      {result?.notice && <p className="notice">{result.notice}</p>}

      {result && (
        <div className="class-suggestions" aria-live="polite">
          {result.suggestions.length === 0 ? (
            <p className="hint">Fant ingen klasser for beskrivelsen. Prøv å nevne konkrete varer eller tjenester.</p>
          ) : (
            <ul>
              {result.suggestions.map((s) => (
                <li key={s.class}>
                  <label className="check">
                    <input type="checkbox" checked={classes.includes(s.class)} onChange={(e) => toggle(s.class, e.target.checked)} />
                    <span>
                      <strong>Klasse {s.class}</strong> · {s.label}
                    </span>
                    <span className={`tag ${s.confidence === "high" ? "tag--low" : s.confidence === "medium" ? "tag--medium" : "tag--muted"}`}>
                      {CONFIDENCE_LABEL[s.confidence]}
                    </span>
                  </label>
                  <p className="class-reason">{s.reason}</p>
                  {s.terms.length > 0 && <p className="class-terms">{s.terms.join(" · ")}</p>}
                </li>
              ))}
            </ul>
          )}
          {result.consider.length > 0 && (
            <div className="class-consider">
              <strong>Vurder også:</strong>
              {result.consider.map((c) => (
                <button
                  key={c.class}
                  type="button"
                  className="chip"
                  title={c.reason}
                  aria-pressed={classes.includes(c.class)}
                  onClick={() => toggle(c.class, !classes.includes(c.class))}
                >
                  {classes.includes(c.class) ? "✓" : "+"} Klasse {c.class} · {c.label}
                </button>
              ))}
            </div>
          )}
          <p className="class-source">
            {result.method === "ai" ? "Foreslått av AI" : "Regelbasert forslag (uten AI)"} ut fra {NICE_SOURCE.name}.
            Patentstyret avgjør klassifiseringen.
          </p>
        </div>
      )}

      <div className="class-selected">
        <span className="label">Valgte klasser:</span>
        {classes.length === 0 && <span className="hint">ingen (alle varemerker vurderes likt)</span>}
        {classes.map((c) => (
          <button key={c} type="button" className="chip chip--on" onClick={() => toggle(c, false)} title="Fjern klassen">
            {c} · {niceClass(c)?.label} ×
          </button>
        ))}
        <select
          aria-label="Legg til klasse"
          value=""
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n) toggle(n, true);
          }}
        >
          <option value="">+ Legg til klasse</option>
          {NICE_CLASSES.filter((c) => !classes.includes(c.class)).map((c) => (
            <option key={c.class} value={c.class}>
              {c.class} · {c.label}
            </option>
          ))}
        </select>
      </div>

      {draft && (
        <details className="class-draft">
          <summary>Utkast til vare- og tjenestefortegnelse</summary>
          <pre>{draft}</pre>
          <button className="btn btn--secondary btn--small" type="button" onClick={copy}>
            {copied ? "Kopiert" : "Kopier"}
          </button>
          <p className="hint">Betegnelsene er hentet fra den offisielle listen. Gå gjennom dem før du søker hos Patentstyret.</p>
        </details>
      )}
    </div>
  );
}
