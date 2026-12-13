"use client";

import { useMemo, useState } from "react";
import type { CompanyHit, TrademarkHit } from "@navnesok/core";
import { NICE_CLASSES, niceClass } from "@navnesok/core/nice";
import { groupHits, reassess, type HitGroup } from "@navnesok/core/results";
import { HitCard } from "./HitCard";
import { SourceNotice } from "./SourceStatus";
import type { Hit, SearchState } from "./useSearch";

type ListHit = Hit & (TrademarkHit | CompanyHit);

const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((c) => b.includes(c));
const classList = (cs: number[]) => (cs.length ? `klasse ${cs.join(", ")}` : "ingen klasser");

const TABS = [
  { id: "patentstyret", label: "Varemerker" },
  { id: "brreg", label: "Foretaksnavn" },
] as const;

export function AllHits({
  state,
  trademarks,
  companies,
  onSearchWithClasses,
}: {
  state: SearchState;
  trademarks: (Hit & TrademarkHit)[];
  companies: (Hit & CompanyHit)[];
  /** Kjører søket på nytt med de valgte klassene (ny vurdering, også fra AI). */
  onSearchWithClasses?: (classes: number[]) => void;
}) {
  const searchClasses = state.request?.niceClasses ?? [];
  const [tab, setTab] = useState<"patentstyret" | "brreg">("patentstyret");
  /** Piltastene flytter mellom fanene (Home/End til første/siste), som i ARIA-mønsteret for faner. */
  const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const next =
      e.key === "ArrowRight" ? (i + 1) % TABS.length : e.key === "ArrowLeft" ? (i - 1 + TABS.length) % TABS.length : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next]!.id);
    document.getElementById(`tab-${TABS[next]!.id}`)?.focus();
  };
  const [onlyActive, setOnlyActive] = useState(true);
  const [onlyRelevant, setOnlyRelevant] = useState(true);
  // Klassene listen sorteres etter. Starter med klassene i søket og kan endres uten nytt søk.
  const [classes, setClasses] = useState<number[]>(searchClasses);
  const changed = !sameSet(classes, searchClasses);

  const groups: HitGroup<ListHit>[] = useMemo(() => {
    const source: ListHit[] = tab === "patentstyret" ? trademarks : companies;
    // Med klassene fra søket brukes vurderingen fra søket; med andre klasser vurderes treffene på nytt.
    const list = changed ? source.map((h) => reassess(h, classes)) : source;
    return groupHits(list, { classes, onlyActive, onlyRelevant });
  }, [tab, trademarks, companies, classes, changed, onlyActive, onlyRelevant]);

  const shown = groups.reduce((n, g) => n + g.hits.length, 0);
  const add = (c: number) => setClasses((cs) => (cs.includes(c) ? cs : [...cs, c].sort((a, b) => a - b)));
  const remove = (c: number) => setClasses((cs) => cs.filter((x) => x !== c));

  return (
    <section className="section" aria-labelledby="all-title">
      <div className="section-head">
        <div>
          <h2 id="all-title">Alle treff</h2>
          <p>Treff fra både første søk og variantsøkene, gruppert etter klasse og status.</p>
        </div>
      </div>

      <div className="class-selected list-classes">
        <span className="label">{tab === "brreg" ? "Bransjer vurdert mot klasse:" : "Klasser i listen:"}</span>
        {classes.length === 0 && <span className="hint">ingen (legg til klasser for å skille ut de relevante treffene)</span>}
        {classes.map((c) => (
          <button key={c} type="button" className="chip chip--on" onClick={() => remove(c)} title="Fjern klassen fra listen" aria-label={`Fjern klasse ${c}, ${niceClass(c)?.label ?? ""}, fra listen`}>
            {c} · {niceClass(c)?.label}{"\u00a0×"}
          </button>
        ))}
        <select
          aria-label="Legg til klasse i listen"
          value=""
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n) add(n);
          }}
        >
          <option value="">+ Legg til klasse</option>
          {NICE_CLASSES.filter((c) => !classes.includes(c.class)).map((c) => (
            <option key={c.class} value={c.class}>
              {c.class} · {c.label}
            </option>
          ))}
        </select>
        {changed && (
          <button type="button" className="chip" onClick={() => setClasses(searchClasses)}>
            Tilbake til klassene i søket
          </button>
        )}
      </div>

      {changed && (
        <div className="notice list-classes-notice">
          <p>
            Listen er sortert etter {classList(classes)}, og risikoen i listen er vurdert på nytt etter reglene. Den samlede
            vurderingen og «Viktigste treff» gjelder fortsatt søket{" "}
            {searchClasses.length ? `med ${classList(searchClasses)}` : "uten klasser"}.
          </p>
          {onSearchWithClasses && state.phase === "done" && (
            <button type="button" className="btn btn--secondary btn--small" onClick={() => onSearchWithClasses(classes)}>
              Søk på nytt med {classList(classes)}
            </button>
          )}
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Treff per register" onKeyDown={onTabKey}>
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls="hits-panel"
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
          >
            {t.label} ({t.id === "patentstyret" ? trademarks.length : companies.length})
          </button>
        ))}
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
      <div id="hits-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
        {shown ? (
          groups.map((g) => <HitGroupView key={g.key} group={g} query={state.request?.query} tab={tab} />)
        ) : (
          <p className="empty">Ingen treff med disse filtrene.</p>
        )}
      </div>
    </section>
  );
}

function HitGroupView({ group, query, tab }: { group: HitGroup<ListHit>; query?: string; tab: "patentstyret" | "brreg" }) {
  const cards = (
    <div className="cards">
      {group.hits.map((h) => (
        <HitCard key={h.id} hit={h} risk={h.risk} reason={h.similarity.reason} query={query} />
      ))}
    </div>
  );
  const id = `group-${tab}-${group.key}`;
  if (group.collapsed) {
    return (
      <details className="hit-group hit-group--collapsed">
        <summary>
          <span id={id}>{group.title}</span> <span className="count">({group.hits.length})</span>
        </summary>
        <p className="hint">
          {tab === "brreg"
            ? "Foretak i andre bransjer er sjelden et hinder for et varemerke, men et identisk foretaksnavn kan likevel hindre registrering av foretaket."
            : "Vises fordi et kjent merke kan være vernet også utenfor sine klasser, og fordi klassene bare er en grov inndeling: om varene ligner, avgjøres av varene selv."}
        </p>
        {cards}
      </details>
    );
  }
  return (
    <section className="hit-group" aria-labelledby={id}>
      <h3 id={id} className="hit-group-title">
        {group.title} <span className="count">({group.hits.length})</span>
      </h3>
      {cards}
    </section>
  );
}
