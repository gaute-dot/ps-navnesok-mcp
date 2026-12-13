"use client";

import { useState } from "react";
import { NORDIC_REGISTERS } from "@navnesok/core/nordic";
import { useLang, useT } from "@/lib/i18n";

/**
 * «Skal navnet brukes i Norden?»: lenker til registrene navnesøket ikke sjekker.
 * Registrene har ikke åpne søke-API-er, så navnet må limes inn der.
 */
export function NordicPanel({ name }: { name: string }) {
  const lang = useLang();
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(name);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="section nordic" aria-labelledby="nordic-title">
      <h2 id="nordic-title">{t.nordicTitle}</h2>
      <p>
        {t.nordicText[0]}
        <strong>{t.nordicText[1]}</strong>
        {t.nordicText[2]}
      </p>
      <div className="nordic-copy">
        <span className="apply-mark">{name}</span>
        <button type="button" className="btn btn--secondary btn--small" onClick={copy}>
          {copied ? t.copied : t.copyName}
        </button>
      </div>
      <ul className="nordic-list">
        {NORDIC_REGISTERS.map((r) => (
          <li key={r.id}>
            <span className="nordic-region">{lang === "en" ? r.regionEn : r.region}</span>
            <span>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.name}
              </a>
              <span className="nordic-note">{lang === "en" ? r.noteEn : r.note}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
