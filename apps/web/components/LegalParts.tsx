"use client";

import type { RiskLevel } from "@navnesok/core";
import { labelsFor } from "@navnesok/core/labels";
import { useLang, useT } from "@/lib/i18n";
import type { SearchState } from "./useSearch";

/** Verdikt i to deler: absolutte hindre (særpreg) og relative hindre (eldre rettigheter). */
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
          {state.request?.niceClasses?.length ? t.clashWithClasses(state.request.niceClasses.join(", ")) : t.clashNoClasses}{" "}
          {t.seeBelow}
        </p>
      </div>
    </div>
  );
}
