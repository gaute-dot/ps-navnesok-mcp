"use client";

import { useState } from "react";
import type { RiskLevel } from "@navnesok/core";
import { FILING_LINKS, FILING_PRICES, filingCost, filingText, formatNok } from "@navnesok/core/filing";
import { classLabel } from "@navnesok/core/nice";
import { LOCALE } from "@navnesok/core/i18n";
import { useLang, useT } from "@/lib/i18n";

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
  const lang = useLang();
  const t = useT();
  const [copied, setCopied] = useState<string | null>(null);
  const cost = filingCost(classes.length || 1);
  const text = filingText(name, classes, terms);
  const checked = new Date(FILING_PRICES.checked).toLocaleDateString(
    LOCALE[lang],
    lang === "en" ? { day: "numeric", month: "long", year: "numeric" } : undefined,
  );

  const copy = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <section className="section apply" aria-labelledby="apply-title">
      <h2 id="apply-title">{t.applyTitle}</h2>
      <p>
        {t.applyText}
        {t.applyFormNorwegian && ` ${t.applyFormNorwegian}`}
      </p>

      {(risk === "high" || risk === "medium") && (
        <p className={`apply-warning apply-warning--${risk}`} role="note">
          {risk === "high" ? t.applyHigh : t.applyMedium}
        </p>
      )}

      <dl className="apply-list">
        <div>
          <dt>{t.markText}</dt>
          <dd>
            <span className="apply-mark">{name}</span>
            <button type="button" className="btn btn--secondary btn--small" onClick={() => copy("name", name)}>
              {copied === "name" ? t.copied : t.copy}
            </button>
          </dd>
        </div>
        <div>
          <dt>{t.classesAndGoods}</dt>
          <dd>
            {classes.length === 0 ? (
              <span>{t.applyNoClasses}</span>
            ) : (
              <ul className="apply-classes">
                {classes.map((c) => (
                  <li key={c}>
                    <strong>
                      {t.classLine(c)}
                      {classLabel(c, lang) ? `: ${classLabel(c, lang).replace(/\.$/, "")}` : ""}
                    </strong>
                    <span>
                      {terms[c]?.length
                        ? `${terms[c].join("; ")}.`
                        : t.applyNoTerms}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div>
          <dt>{t.fee}</dt>
          <dd>
            <span>
              {formatNok(cost.total, lang)}
              {cost.classes > 1
                ? t.feeMore(formatNok(cost.base, lang), cost.classes - 1, formatNok(FILING_PRICES.perExtraClass, lang))
                : t.feeOneClass}
              .{" "}
              <a href={FILING_LINKS.prices} target="_blank" rel="noreferrer">
                {t.prices}
              </a>{" "}
              {t.pricesRetrieved(checked)}
            </span>
          </dd>
        </div>
      </dl>

      <div className="apply-actions">
        <button type="button" className="btn btn--primary" onClick={() => copy("all", text)}>
          {copied === "all" ? t.copied : t.copyAll}
        </button>
        <a className="btn btn--special" href={FILING_LINKS.altinnForm} target="_blank" rel="noreferrer">
          {t.goToForm}
        </a>
        <a className="btn btn--secondary" href={FILING_LINKS.prepare} target="_blank" rel="noreferrer">
          {t.howToPrepare}
        </a>
      </div>
    </section>
  );
}
