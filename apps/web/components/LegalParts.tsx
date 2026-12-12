import type { RiskLevel } from "@navnesok/core";
import { ISSUE_LABEL, RISK_LABEL } from "@navnesok/core/labels";
import type { SearchState } from "./useSearch";

/** Verdikt i to deler: absolutte hindre (særpreg) og relative hindre (eldre rettigheter). */
export function LegalParts({ state }: { state: SearchState }) {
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
          Kan navnet registreres?{" "}
          {absRisk && <span className={`tag tag--${absRisk}`}>{absRisk === "none" ? "Godt særpreg" : RISK_LABEL[absRisk]}</span>}
        </h3>
        <p>{ai?.assessment ?? rules?.summary ?? "Vurderer særpreg …"}</p>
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
          Kolliderer det med eldre rettigheter?{" "}
          {relRisk && <span className={`tag tag--${relRisk}`}>{RISK_LABEL[relRisk]}</span>}
        </h3>
        <p>
          {state.request?.niceClasses?.length
            ? `Varemerker er vurdert mot klasse ${state.request.niceClasses.join(", ")}, foretak mot bransjen.`
            : "Ingen klasser valgt: alle varemerker er vurdert som om de gjaldt de samme varene. Velg klasser for en sikrere vurdering."}{" "}
          Se de viktigste treffene nedenfor.
        </p>
      </div>
    </div>
  );
}
