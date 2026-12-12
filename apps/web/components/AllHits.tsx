"use client";

import { useState } from "react";
import type { CompanyHit, TrademarkHit } from "@navnesok/core";
import { RISK_ORDER } from "@navnesok/core/labels";
import { HitCard } from "./HitCard";
import { SourceNotice } from "./SourceStatus";
import type { Hit, SearchState } from "./useSearch";

export function AllHits({
  state,
  trademarks,
  companies,
}: {
  state: SearchState;
  trademarks: (Hit & TrademarkHit)[];
  companies: (Hit & CompanyHit)[];
}) {
  const [tab, setTab] = useState<"patentstyret" | "brreg">("patentstyret");
  const [onlyActive, setOnlyActive] = useState(true);
  const [onlyRelevant, setOnlyRelevant] = useState(true);

  const list = (tab === "patentstyret" ? trademarks : companies)
    .filter((h) => !onlyActive || h.active)
    .filter((h) => !onlyRelevant || h.similarity.kind !== "different")
    .sort((a, b) => b.similarity.score - a.similarity.score || RISK_ORDER[b.risk] - RISK_ORDER[a.risk]);

  return (
    <section className="section" aria-labelledby="all-title">
      <div className="section-head">
        <div>
          <h2 id="all-title">Alle treff</h2>
          <p>Treff fra både første søk og AI-ens variantsøk.</p>
        </div>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" type="button" aria-selected={tab === "patentstyret"} onClick={() => setTab("patentstyret")}>
          Varemerker ({trademarks.length})
        </button>
        <button role="tab" type="button" aria-selected={tab === "brreg"} onClick={() => setTab("brreg")}>
          Foretaksnavn ({companies.length})
        </button>
      </div>
      <div className="toolbar">
        <label className="check">
          <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
          Bare aktive
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyRelevant} onChange={(e) => setOnlyRelevant(e.target.checked)} />
          Skjul navn som er helt ulike
        </label>
      </div>
      <SourceNotice state={state} source={tab} />
      {list.length ? (
        <div className="cards" role="tabpanel">
          {list.map((h) => (
            <HitCard key={h.id} hit={h} risk={h.risk} reason={h.similarity.reason} query={state.request?.query} />
          ))}
        </div>
      ) : (
        <p className="empty">Ingen treff med disse filtrene.</p>
      )}
    </section>
  );
}
