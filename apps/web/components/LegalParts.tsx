"use client";

import type { RiskLevel } from "@navnesok/core";
import { labelsFor, meaningLabels, meaningLangList, meaningLangName } from "@navnesok/core/labels";
import type { MeaningCheck } from "@navnesok/engine";
import { useLang, useT } from "@/lib/i18n";
import type { SearchState } from "./useSearch";

/**
 * Verdikt i to deler: absolutte hindre (særpreg) og relative hindre (eldre rettigheter),
 * og under dem språksjekken, som er en egen vurdering av omdømmet og ikke teller i samlet risiko.
 */
export function LegalParts({ state }: { state: SearchState }) {
  const lang = useLang();
  const t = useT();
  const { ISSUE_LABEL, RISK_LABEL } = labelsFor(lang);
  const ai = state.analysis?.absoluteGrounds;
  const rules = state.absolute;
  const absRisk: RiskLevel | undefined = ai ? (ai.risk === "low" ? "none" : ai.risk) : rules ? (rules.risk === "low" ? "none" : rules.risk) : undefined;
  const findings = ai?.findings ?? rules?.findings ?? [];
  const relRisk: RiskLevel | undefined =
    state.relativeRisk ?? (state.analysis ? state.analysis.relativeRisk : undefined);
  return (
    <div className="legal-parts">
      <div className="legal-part">
        <h3>
          {t.canRegister}{" "}
          {absRisk && <span className={`tag tag--${absRisk}`}>{absRisk === "none" ? t.distinctive : RISK_LABEL[absRisk]}</span>}
        </h3>
        <p>{ai?.assessment ?? rules?.summary ?? t.assessingDistinctiveness}</p>
        {!ai && rules && t.englishWordsNote && <p className="hint">{t.englishWordsNote}</p>}
        {findings.length > 0 && (
          <ul className="findings">
            {findings.map((f) => (
              <li key={`${f.word}-${f.issue}`}>
                <strong>{f.word}</strong> · {ISSUE_LABEL[f.issue] ?? f.issue}: {f.explanation}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="legal-part">
        <h3>
          {t.clash}{" "}
          {relRisk && <span className={`tag tag--${relRisk}`}>{RISK_LABEL[relRisk]}</span>}
        </h3>
        <p>
          {state.request?.niceClasses?.length ? t.clashWithClasses(state.request.niceClasses) : t.clashNoClasses}{" "}
          {t.seeBelow}
        </p>
      </div>
      <MeaningsPart state={state} />
    </div>
  );
}

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

function MeaningsPart({ state }: { state: SearchState }) {
  const lang = useLang();
  const t = useT();
  const L = meaningLabels(lang);
  const m: MeaningCheck | null | undefined = state.meanings;
  const searching = state.phase === "baseline" || state.phase === "ai";
  const aiOn = state.request?.ai !== false;
  const status =
    m === null
      ? t.meaningsFailed
      : m
        ? undefined
        : searching && aiOn
          ? t.meaningsChecking
          : state.phase === "done" && state.aiUsed
            ? t.meaningsNotRun
            : t.meaningsNeedsAi;
  const findings = m ? [...m.findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]) : [];
  return (
    <div className="legal-part legal-part--wide">
      <h3>
        {t.meaningsTitle} {m && <span className={`tag tag--${m.risk}`}>{L.risk[m.risk]}</span>}
      </h3>
      {status ? <p>{status}</p> : <p>{m!.summary}</p>}
      {findings.length > 0 && (
        <ul className="findings">
          {findings.map((f) => (
            <li key={`${f.language}-${f.form}-${f.category}`}>
              <strong>{meaningLangName(f.language, lang, true)}</strong> · {t.quote(f.form)}: {f.meaning} ({L.category[f.category]}, {L.confidence[f.confidence]})
            </li>
          ))}
        </ul>
      )}
      {m && (
        <p className="hint">
          {t.meaningsChecked(meaningLangList(lang))} {t.meaningsCaveat}
        </p>
      )}
    </div>
  );
}
