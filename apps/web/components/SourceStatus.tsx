"use client";

import { ruleText, SOURCE_NAMES, type SourceKey } from "@navnesok/core/labels";
import { useLang, useT } from "@/lib/i18n";
import type { SearchState } from "./useSearch";

export function SourceStatus({ state }: { state: SearchState }) {
  const lang = useLang();
  const t = useT();
  const keys = (Object.keys(SOURCE_NAMES) as SourceKey[]).filter((k) => state.sources[k]);
  if (!keys.length) return null;
  return (
    <div className="source-status" aria-label={t.sourceStatus}>
      {keys.map((k) => {
        const s = state.sources[k]!;
        return (
          <span key={k} className={`tag ${!s.ok ? "tag--high" : s.truncated ? "tag--medium" : "tag--low"}`} title={s.error ? ruleText(s.error, lang) : s.notes?.map((n) => ruleText(n, lang)).join(" ")}>
            {SOURCE_NAMES[k]}: {s.ok ? (s.truncated ? t.sourceMore : t.sourceResponded) : t.sourceDown}
          </span>
        );
      })}
    </div>
  );
}

export function SourceNotice({ state, source }: { state: SearchState; source: SourceKey }) {
  const lang = useLang();
  const t = useT();
  const s = state.sources[source];
  if (!s) return null;
  if (!s.ok && s.error) {
    return (
      <p className="notice">
        <strong>{t.sourceNoReply(SOURCE_NAMES[source])}</strong> {ruleText(s.error, lang)}
      </p>
    );
  }
  if (!s.notes?.length) return null;
  return (
    <div className="notice">
      <strong>{SOURCE_NAMES[source]}:</strong>
      {s.notes.length === 1 ? (
        ` ${ruleText(s.notes[0]!, lang)}`
      ) : (
        <ul>
          {s.notes.map((n) => (
            <li key={n}>{ruleText(n, lang)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
