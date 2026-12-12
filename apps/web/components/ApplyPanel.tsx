"use client";

import { useState } from "react";
import type { RiskLevel } from "@navnesok/core";
import { FILING_LINKS, FILING_PRICES, filingCost, filingText, formatNok } from "@navnesok/core/filing";
import { niceClass } from "@navnesok/core/nice";

/**
 * «Klar til å søke?»: alt brukeren trenger for å fylle ut søknaden i Altinn.
 * Skjemaet krever innlogging og kan ikke forhåndsutfylles, så innholdet er klart til å kopiere.
 */
export function ApplyPanel({
  name,
  classes,
  terms,
  risk,
}: {
  name: string;
  classes: number[];
  terms: Record<number, string[]>;
  risk: RiskLevel;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const cost = filingCost(classes.length || 1);
  const text = filingText(name, classes, terms);
  const checked = new Date(FILING_PRICES.checked).toLocaleDateString("nb-NO");

  const copy = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <section className="section apply" aria-labelledby="apply-title">
      <h2 id="apply-title">Klar til å søke?</h2>
      <p>
        Søknaden sendes til Patentstyret i Altinn. Skjemaet krever innlogging og kan ikke fylles ut herfra, men alt under
        kan kopieres rett inn.
      </p>

      {(risk === "high" || risk === "medium") && (
        <p className={`apply-warning apply-warning--${risk}`} role="note">
          {risk === "high"
            ? "Søket fant høy risiko. Vurder navnet på nytt eller få råd før du betaler søknadsgebyret."
            : "Søket fant middels risiko. Se gjennom treffene over før du søker."}
        </p>
      )}

      <dl className="apply-list">
        <div>
          <dt>Merketekst</dt>
          <dd>
            <span className="apply-mark">{name}</span>
            <button type="button" className="btn btn--secondary btn--small" onClick={() => copy("name", name)}>
              {copied === "name" ? "Kopiert" : "Kopier"}
            </button>
          </dd>
        </div>
        <div>
          <dt>Klasser og varer/tjenester</dt>
          <dd>
            {classes.length === 0 ? (
              <span>Ingen klasser valgt. Velg klasser over og søk på nytt, eller velg dem i søknaden.</span>
            ) : (
              <ul className="apply-classes">
                {classes.map((c) => (
                  <li key={c}>
                    <strong>
                      Klasse {c}
                      {niceClass(c) ? `: ${niceClass(c)!.label}` : ""}
                    </strong>
                    <span>
                      {terms[c]?.length
                        ? `${terms[c].join("; ")}.`
                        : "Ingen betegnelser foreslått. Velg varer og tjenester i søknaden."}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div>
          <dt>Søknadsgebyr</dt>
          <dd>
            <span>
              {formatNok(cost.total)}
              {cost.classes > 1
                ? ` (${formatNok(cost.base)} med én klasse + ${cost.classes - 1} × ${formatNok(FILING_PRICES.perExtraClass)})`
                : " med én klasse"}
              .{" "}
              <a href={FILING_LINKS.prices} target="_blank" rel="noreferrer">
                Priser
              </a>{" "}
              hentet {checked}.
            </span>
          </dd>
        </div>
      </dl>

      <div className="apply-actions">
        <button type="button" className="btn btn--primary" onClick={() => copy("all", text)}>
          {copied === "all" ? "Kopiert" : "Kopier alt"}
        </button>
        <a className="btn btn--special" href={FILING_LINKS.altinnForm} target="_blank" rel="noreferrer">
          Gå til søknadsskjemaet
        </a>
        <a className="btn btn--secondary" href={FILING_LINKS.prepare} target="_blank" rel="noreferrer">
          Slik forbereder du søknaden
        </a>
      </div>
    </section>
  );
}
