import { SOURCE_NAMES, type SourceKey } from "@navnesok/core/labels";
import type { SearchState } from "./useSearch";

export function SourceStatus({ state }: { state: SearchState }) {
  const keys = (Object.keys(SOURCE_NAMES) as SourceKey[]).filter((k) => state.sources[k]);
  if (!keys.length) return null;
  return (
    <div className="source-status" aria-label="Kildestatus">
      {keys.map((k) => {
        const s = state.sources[k]!;
        return (
          <span key={k} className={`tag ${!s.ok ? "tag--high" : s.truncated ? "tag--medium" : "tag--low"}`} title={s.error ?? s.notes?.join(" ")}>
            {SOURCE_NAMES[k]}: {s.ok ? (s.truncated ? "svarte, flere treff finnes" : "svarte") : "ikke tilgjengelig"}
          </span>
        );
      })}
    </div>
  );
}

export function SourceNotice({ state, source }: { state: SearchState; source: SourceKey }) {
  const s = state.sources[source];
  if (!s) return null;
  if (!s.ok && s.error) {
    return (
      <p className="notice">
        <strong>{SOURCE_NAMES[source]} svarte ikke:</strong> {s.error}
      </p>
    );
  }
  if (!s.notes?.length) return null;
  return (
    <div className="notice">
      <strong>{SOURCE_NAMES[source]}:</strong>
      {s.notes.length === 1 ? (
        ` ${s.notes[0]}`
      ) : (
        <ul>
          {s.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
