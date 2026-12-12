"use client";

import { useState } from "react";
import { NORDIC_REGISTERS } from "@navnesok/core/nordic";

/**
 * «Skal navnet brukes i Norden?»: lenker til registrene navnesøket ikke sjekker.
 * Registrene har ikke åpne søke-API-er, så navnet må limes inn der.
 */
export function NordicPanel({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(name);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="section nordic" aria-labelledby="nordic-title">
      <h2 id="nordic-title">Skal navnet brukes i Sverige, Danmark eller Finland?</h2>
      <p>
        Navnesøket sjekker bare norske registre. Varemerker i Sverige, Danmark og Finland, og EU-varemerker, som gjelder i
        disse landene, er <strong>ikke sjekket</strong>. Kopier navnet og søk selv i registrene under.
      </p>
      <div className="nordic-copy">
        <span className="apply-mark">{name}</span>
        <button type="button" className="btn btn--secondary btn--small" onClick={copy}>
          {copied ? "Kopiert" : "Kopier navnet"}
        </button>
      </div>
      <ul className="nordic-list">
        {NORDIC_REGISTERS.map((r) => (
          <li key={r.id}>
            <span className="nordic-region">{r.region}</span>
            <span>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.name}
              </a>
              <span className="nordic-note">{r.note}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
