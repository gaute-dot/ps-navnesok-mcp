"use client";

import { useMemo } from "react";
import type { CompanyHit, DomainHit, RiskLevel, TrademarkHit } from "@navnesok/core";
import { RISK_LABEL, RISK_ORDER } from "@navnesok/core/labels";
import { niceClass } from "@navnesok/core/nice";
import type { ConflictFactors } from "@navnesok/engine";
import { AllHits } from "./AllHits";
import { Disclaimer } from "./Disclaimer";
import { ApplyPanel } from "./ApplyPanel";
import { DomainGrid } from "./DomainGrid";
import { HitCard } from "./HitCard";
import { LegalParts } from "./LegalParts";
import { NordicPanel } from "./NordicPanel";
import { ReportButton } from "./ReportButton";
import { SourceNotice, SourceStatus } from "./SourceStatus";
import type { Hit, SearchState } from "./useSearch";

/** Klasser søket valgte selv fordi beskrivelsen var fylt ut, men ingen klasser var valgt. */
export interface AutoClasses {
  classes: number[];
  method?: "ai" | "rules";
  /** Klasseforslaget feilet; søket ble gjort uten klasser. */
  failed?: boolean;
}

export function Results({
  state,
  terms,
  autoClasses,
  onSearchWithClasses,
}: {
  state: SearchState;
  terms: Record<number, string[]>;
  autoClasses?: AutoClasses | null;
  onSearchWithClasses?: (classes: number[]) => void;
}) {
  const hits = useMemo(() => [...state.hits.values()], [state.hits]);
  const byId = useMemo(() => new Map(hits.map((h) => [h.id, h])), [hits]);

  const trademarks = hits.filter((h): h is Hit & TrademarkHit => h.source === "patentstyret");
  const companies = hits.filter((h): h is Hit & CompanyHit => h.source === "brreg");
  const domains = hits.filter((h): h is Hit & DomainHit => h.source === "norid" || h.source === "domains");

  // Viktigste treff: AI-ens konflikter først (med begrunnelse), ellers regelbasert rangering.
  const top = useMemo(() => {
    if (state.analysis?.conflicts.length) {
      return state.analysis.conflicts
        .map((c) => ({ hit: byId.get(c.hitId), risk: c.risk as RiskLevel, reason: c.reason, factors: c.factors }))
        .filter((c): c is { hit: Hit; risk: RiskLevel; reason: string; factors: ConflictFactors } => !!c.hit)
        .sort((a, b) => RISK_ORDER[b.risk] - RISK_ORDER[a.risk]);
    }
    return hits
      .filter((h) => !("domain" in h) && h.risk !== "none")
      .sort((a, b) => RISK_ORDER[b.risk] - RISK_ORDER[a.risk] || b.similarity.score - a.similarity.score)
      .slice(0, 6)
      .map((h) => ({ hit: h, risk: h.risk, reason: h.similarity.reason, factors: undefined }));
  }, [state.analysis, hits, byId]);

  // KI er brukt når den utvidede vurderingen har svart, eller fortsatt arbeider.
  const aiUsed = !!state.analysis || state.aiUsed === true || state.phase === "ai";

  const risk: RiskLevel =
    state.overallRisk ??
    (hits.reduce<RiskLevel>((m, h) => (RISK_ORDER[h.risk] > RISK_ORDER[m] ? h.risk : m), "none"));

  return (
    <>
      <Progress state={state} />

      {autoClasses && <AutoClassesNotice auto={autoClasses} />}

      {state.errors.map((e, i) => (
        <p key={i} className="notice notice--error">
          {e}
        </p>
      ))}

      <section aria-labelledby="verdict-title">
        <h2 id="verdict-title" className="visually-hidden">
          Samlet vurdering
        </h2>
        <div className={`verdict verdict--${risk}`}>
          <div className="verdict-badge">
            <span className="label">Samlet vurdering</span>
            <span className="value">{state.phase === "done" || state.analysis ? RISK_LABEL[risk] : "Vurderer …"}</span>
            <span>«{state.request?.query}»</span>
          </div>
          <div className="verdict-body">
            {state.analysis ? (
              <>
                <p>{state.analysis.summary}</p>
                {state.analysis.variantsSearched.length > 0 && (
                  <p className="meta">
                    <strong>Varianter vi søkte på:</strong> {state.analysis.variantsSearched.join(", ")}
                  </p>
                )}
              </>
            ) : state.phase === "ai" ? (
              <p>Søker etter stavevarianter og lydlike navn og vurderer treffene. Treffene fra første søk vises nedenfor.</p>
            ) : state.phase === "done" ? (
              <p>
                Vurderingen er regelbasert: den bygger på hvor likt navnet er registrerte varemerker og foretaksnavn,
                klassene og bransjene, og om rettighetene fortsatt er aktive.
              </p>
            ) : (
              <p>Søker i registrene …</p>
            )}
            <Disclaimer ai={aiUsed} />
            <LegalParts state={state} />
            <SourceStatus state={state} />
            <ReportButton state={state} terms={terms} />
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="top-title">
        <div className="section-head">
          <div>
            <h2 id="top-title">Viktigste treff</h2>
            <p>{state.analysis ? "Valgt og begrunnet i vurderingen, sortert etter risiko." : "Sortert etter risiko og likhet."}</p>
          </div>
        </div>
        {top.length ? (
          <div className="cards">
            {top.map(({ hit, risk: r, reason, factors }) => (
              <HitCard key={hit.id} hit={hit} risk={r} reason={reason} factors={factors} query={state.request?.query} />
            ))}
          </div>
        ) : (
          <p className="empty">
            {state.phase === "done" ? "Ingen treff som ser ut til å være i konflikt med navnet." : "Venter på treff …"}
          </p>
        )}
      </section>

      <section className="section" aria-labelledby="domain-title">
        <div className="section-head">
          <div>
            <h2 id="domain-title">Domener</h2>
            <p>.no sjekkes hos Norid, andre toppdomener via RDAP.</p>
          </div>
        </div>
        <SourceNotice state={state} source="norid" />
        <SourceNotice state={state} source="domains" />
        <DomainGrid domains={domains} />
      </section>

      {/* Ny nøkkel per søk: klassene i listen starter på nytt fra søkets klasser. */}
      <AllHits
        key={`${state.request?.query}|${state.request?.niceClasses?.join(",")}`}
        state={state}
        trademarks={trademarks}
        companies={companies}
        onSearchWithClasses={onSearchWithClasses}
      />

      {state.analysis && state.analysis.nextSteps.length > 0 && (
        <section className="section" aria-labelledby="next-title">
          <h2 id="next-title">Neste steg</h2>
          <ol className="steps" style={{ marginTop: 12 }}>
            {state.analysis.nextSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </section>
      )}

      {state.phase === "done" && state.request && <NordicPanel name={state.request.query} />}

      {state.phase === "done" && state.request && (
        <ApplyPanel
          name={state.request.query}
          classes={state.request.niceClasses ?? []}
          terms={terms}
          risk={state.overallRisk ?? "none"}
        />
      )}

      <Disclaimer ai={aiUsed} className="disclaimer" />
      <p className="disclaimer disclaimer--facts">
        Varemerkerett kan også oppstå ved innarbeidelse uten registrering. EU-varemerker gjelder ikke i Norge, men internasjonale registreringer som
        utpeker Norge, gjør det og er med i søket.
        {state.durationMs ? ` Søket tok ${(state.durationMs / 1000).toFixed(1)} s.` : ""}
        {state.cached ? " Resultatet er hentet fra et nylig identisk søk." : ""}
      </p>
    </>
  );
}

export function Progress({ state }: { state: SearchState }) {
  const steps = [
    { key: "baseline", label: "Søker i registrene" },
    ...(state.request?.ai !== false && !(state.phase === "done" && !state.aiUsed)
      ? [{ key: "ai", label: "Behandler søkeresultater" }]
      : []),
    { key: "done", label: "Ferdig" },
  ];
  const order = ["baseline", "ai", "done"];
  const current = state.phase === "error" ? "done" : state.phase;
  return (
    <div>
      <ol className="progress" aria-label="Fremdrift">
        {steps.map((s) => {
          const cls =
            order.indexOf(s.key) < order.indexOf(current) || current === "done"
              ? "done"
              : s.key === current
                ? "active"
                : "";
          return (
            <li key={s.key} className={cls} aria-current={cls === "active" ? "step" : undefined}>
              <span className="dot" aria-hidden />
              {s.label}
            </li>
          );
        })}
      </ol>
      {state.phase === "ai" && <p className="activity">{state.activity.at(-1) ?? "Behandler søkeresultatene …"}</p>}
    </div>
  );
}

function AutoClassesNotice({ auto }: { auto: AutoClasses }) {
  if (auto.failed) {
    return <p className="notice">Klasser kunne ikke foreslås ut fra beskrivelsen. Søket er gjort uten klasser.</p>;
  }
  if (!auto.classes.length) {
    return (
      <p className="notice">
        Beskrivelsen ga ingen klare klasser. Søket er gjort uten klasser. Velg klasser under «Hva skal navnet brukes til?» for en
        sikrere vurdering.
      </p>
    );
  }
  const list = auto.classes.map((c) => `${c} (${niceClass(c)?.label ?? ""})`).join(", ");
  return (
    <p className="notice">
      {auto.classes.length > 1 ? "Klassene" : "Klasse"} {list} er valgt automatisk ut fra beskrivelsen. Klassene kan endres under
      «Hva skal navnet brukes til?» eller i listen «Alle treff».
    </p>
  );
}
