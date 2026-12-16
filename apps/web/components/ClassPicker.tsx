"use client";

import { useState } from "react";
import { classLabel, NICE_CLASSES, NICE_SOURCE } from "@navnesok/core/nice";
import { useExample } from "@/lib/examples";
import { useLang, useT } from "@/lib/i18n";
import { likelyClasses, MIN_DESCRIPTION, termsOf, type ClassSuggestions } from "./useClassSuggestions";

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
  suggestions,
}: {
  description: string;
  onDescription: (d: string) => void;
  classes: number[];
  onClasses: (c: number[]) => void;
  /** Betegnelsene per klasse fra siste forslag, til «Klar til å søke?». */
  onTerms?: (t: Record<number, string[]>) => void;
  ai: boolean;
  /** Delt med søket, som henter forslag selv hvis ingen klasser er valgt. */
  suggestions: ClassSuggestions;
}) {
  const lang = useLang();
  const t = useT();
  const example = useExample(lang);
  const { result, loading, error } = suggestions;
  const label = (c: number) => classLabel(c, lang);
  const sourceName =
    lang === "en"
      ? "the Nice Classification, 13th edition (version 2026.01.01), Norwegian edition by Patentstyret; English class headings from WIPO"
      : NICE_SOURCE.name;
  const [copied, setCopied] = useState(false);

  const toggle = (c: number, on: boolean) =>
    onClasses(on ? [...new Set([...classes, c])].sort((a, b) => a - b) : classes.filter((x) => x !== c));

  const suggest = async () => {
    const body = await suggestions.suggest(description, ai);
    if (!body) return;
    onTerms?.(termsOf(body));
    // Klassene som åpenbart eller trolig trengs, velges automatisk.
    onClasses([...new Set([...classes, ...likelyClasses(body)])].sort((a, b) => a - b));
  };

  const termsByClass = new Map((result?.suggestions ?? []).map((s) => [s.class, s.terms]));
  const draft = classes
    .filter((c) => termsByClass.get(c)?.length)
    .map((c) => t.draftLine(c, termsByClass.get(c)!.join("; ")))
    .join("\n");

  const copy = async () => {
    await navigator.clipboard.writeText(draft);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="class-panel">
      <div className="field">
        <label htmlFor="desc">{t.descLabel}</label>
        <textarea
          id="desc"
          rows={2}
          placeholder={t.descPlaceholder(example.description)}
          value={description}
          onChange={(e) => {
            onDescription(e.target.value);
            // Forslagene gjaldt den forrige beskrivelsen. Valgte klasser beholdes.
            if (result || error) suggestions.clear();
          }}
          maxLength={500}
        />
        <div className="class-panel-actions">
          <button
            className="btn btn--secondary btn--small"
            type="button"
            onClick={suggest}
            disabled={loading || description.trim().length < MIN_DESCRIPTION}
          >
            {loading ? t.findingClasses : t.suggestClasses}
          </button>
          <p className="hint">{t.descHint}</p>
        </div>
      </div>

      {error && <p className="notice notice--error">{error}</p>}
      {result?.notice && <p className="notice">{result.notice}</p>}
      <p className="visually-hidden" role="status">
        {loading
          ? t.findingClasses
          : result
            ? result.suggestions.length
              ? t.foundClasses(result.suggestions.length)
              : t.noClassesFound
            : ""}
      </p>

      {result && (
        <div className="class-suggestions">
          {result.suggestions.length === 0 ? (
            <p className="hint">{t.noClassesHint}</p>
          ) : (
            <ul>
              {result.suggestions.map((s) => (
                <li key={s.class}>
                  <label className="check">
                    <input type="checkbox" checked={classes.includes(s.class)} onChange={(e) => toggle(s.class, e.target.checked)} />
                    <span>
                      <strong>{t.classLine(s.class)}</strong> · {label(s.class)}
                    </span>
                    <span className={`tag ${s.confidence === "high" ? "tag--low" : s.confidence === "medium" ? "tag--medium" : "tag--muted"}`}>
                      {t.confidence[s.confidence]}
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
              <strong>{t.alsoConsider}</strong>
              {result.consider.map((c) => (
                <button
                  key={c.class}
                  type="button"
                  className="chip"
                  title={`${t.classLine(c.class)} · ${label(c.class)}\n${c.reason}`}
                  aria-pressed={classes.includes(c.class)}
                  onClick={() => toggle(c.class, !classes.includes(c.class))}
                >
                  <span aria-hidden="true">{classes.includes(c.class) ? "✓" : "+"}</span>
                  <span className="chip-text">{"\u00a0"}{t.classLine(c.class)} · {label(c.class)}</span>
                  <span className="visually-hidden">. {c.reason}</span>
                </button>
              ))}
            </div>
          )}
          <p className="class-source">
            {t.suggestionSource(result.method === "ai", sourceName)}
          </p>
        </div>
      )}

      <div className="class-selected">
        <span className="label">{t.selectedClasses}</span>
        {classes.length === 0 && <span className="hint">{t.noneSelected}</span>}
        {classes.map((c) => (
          <button key={c} type="button" className="chip chip--on" onClick={() => toggle(c, false)} title={`${c} · ${label(c)}\n${t.removeClass}`} aria-label={t.removeClassLabel(c, label(c))}>
            <span className="chip-text">{c} · {label(c)}</span>{"\u00a0×"}
          </button>
        ))}
        <select
          aria-label={t.addClassLabel}
          value=""
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n) toggle(n, true);
          }}
        >
          <option value="">{t.addClass}</option>
          {NICE_CLASSES.filter((c) => !classes.includes(c.class)).map((c) => (
            <option key={c.class} value={c.class}>
              {c.class} · {label(c.class)}
            </option>
          ))}
        </select>
      </div>

      {draft && (
        <details className="class-draft">
          <summary>{t.draftTitle}</summary>
          <pre>{draft}</pre>
          <button className="btn btn--secondary btn--small" type="button" onClick={copy}>
            {copied ? t.copied : t.copy}
          </button>
          <p className="hint">
            {t.draftHint}
            {t.draftHintNorwegian && ` ${t.draftHintNorwegian}`}
          </p>
        </details>
      )}
    </div>
  );
}
