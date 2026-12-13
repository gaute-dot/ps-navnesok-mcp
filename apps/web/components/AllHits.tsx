"use client";

import { useMemo, useState } from "react";
import type { CompanyHit, RiskLevel, TrademarkHit } from "@navnesok/core";
import type { ConflictFactors } from "@navnesok/engine";
import { classLabel, NICE_CLASSES } from "@navnesok/core/nice";
import { useLang, useT, type Dict } from "@/lib/i18n";
import { groupHits, reassess, type HitGroup } from "@navnesok/core/results";
import { HitCard } from "./HitCard";
import { SourceNotice } from "./SourceStatus";
import type { Hit, SearchState } from "./useSearch";

type ListHit = Hit & (TrademarkHit | CompanyHit);

/** Vurderingen av et treff fra den utvidede vurderingen, som under «Viktigste treff». */
type Assessed = { risk: RiskLevel; reason: string; factors?: ConflictFactors };

const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((c) => b.includes(c));
const TABS = [
  { id: "patentstyret", label: (t: Dict) => t.tabTrademarks },
  { id: "brreg", label: (t: Dict) => t.tabCompanies },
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
  const lang = useLang();
  const t = useT();
  const classList = t.classList;
  const label = (c: number) => classLabel(c, lang);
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

  // Treffene den utvidede vurderingen har vurdert. De vises med samme risiko og begrunnelse som
  // under «Viktigste treff», så samme treff ikke får to ulike risikonivåer på siden.
  const assessed = useMemo(
    () => new Map<string, Assessed>((state.analysis?.conflicts ?? []).map((c) => [c.hitId, { risk: c.risk as RiskLevel, reason: c.reason, factors: c.factors }])),
    [state.analysis],
  );

  const groups: HitGroup<ListHit>[] = useMemo(() => {
    const source: ListHit[] = tab === "patentstyret" ? trademarks : companies;
    // Med klassene fra søket brukes vurderingen fra søket; med andre klasser vurderes alle treffene på nytt etter reglene.
    const list = changed
      ? source.map((h) => reassess(h, classes))
      : source.map((h) => {
          const a = assessed.get(h.id);
          return a ? { ...h, risk: a.risk } : h;
        });
    return groupHits(list, { classes, onlyActive, onlyRelevant, lang });
  }, [tab, trademarks, companies, classes, changed, onlyActive, onlyRelevant, lang, assessed]);

  const shown = groups.reduce((n, g) => n + g.hits.length, 0);
  const add = (c: number) => setClasses((cs) => (cs.includes(c) ? cs : [...cs, c].sort((a, b) => a - b)));
  const remove = (c: number) => setClasses((cs) => cs.filter((x) => x !== c));

  return (
    <section className="section" aria-labelledby="all-title">
      <div className="section-head">
        <div>
          <h2 id="all-title">{t.allTitle}</h2>
          <p>
            {t.allSub} {state.analysis?.conflicts.length && !changed ? t.allRiskMixed : t.allRiskRules}
          </p>
        </div>
      </div>

      <div className="class-selected list-classes">
        <span className="label">{tab === "brreg" ? t.listIndustries : t.listClasses}</span>
        {classes.length === 0 && <span className="hint">{t.listNone}</span>}
        {classes.map((c) => (
          <button key={c} type="button" className="chip chip--on" onClick={() => remove(c)} title={`${c} · ${label(c)}\n${t.removeFromList}`} aria-label={t.removeFromListLabel(c, label(c))}>
            <span className="chip-text">{c} · {label(c)}</span>{"\u00a0×"}
          </button>
        ))}
        <select
          aria-label={t.addToListLabel}
          value=""
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n) add(n);
          }}
        >
          <option value="">{t.addClass}</option>
          {NICE_CLASSES.filter((c) => !classes.includes(c.class)).map((c) => (
            <option key={c.class} value={c.class}>
              {c.class} · {label(c.class)}
            </option>
          ))}
        </select>
        {changed && (
          <button type="button" className="chip" onClick={() => setClasses(searchClasses)}>
            {t.backToSearchClasses}
          </button>
        )}
      </div>

      {changed && (
        <div className="notice list-classes-notice">
          <p>{t.listNotice(classList(classes), searchClasses.length ? t.withClasses(classList(searchClasses)) : t.withoutClasses)}</p>
          {onSearchWithClasses && state.phase === "done" && (
            <button type="button" className="btn btn--secondary btn--small" onClick={() => onSearchWithClasses(classes)}>
              {t.searchAgainWith(classList(classes))}
            </button>
          )}
        </div>
      )}

      <div className="tabs" role="tablist" aria-label={t.tabsLabel} onKeyDown={onTabKey}>
        {TABS.map((tb) => (
          <button
            key={tb.id}
            id={`tab-${tb.id}`}
            role="tab"
            type="button"
            aria-selected={tab === tb.id}
            aria-controls="hits-panel"
            tabIndex={tab === tb.id ? 0 : -1}
            onClick={() => setTab(tb.id)}
          >
            {tb.label(t)} ({tb.id === "patentstyret" ? trademarks.length : companies.length})
          </button>
        ))}
      </div>
      <div className="toolbar">
        <label className="check">
          <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
          {t.onlyActive}
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyRelevant} onChange={(e) => setOnlyRelevant(e.target.checked)} />
          {t.hideDifferent}
        </label>
      </div>
      <SourceNotice state={state} source={tab} />
      <div id="hits-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
        {shown ? (
          groups.map((g) => <HitGroupView key={g.key} group={g} query={state.request?.query} tab={tab} assessed={changed ? undefined : assessed} />)
        ) : (
          <p className="empty">{t.noneWithFilters}</p>
        )}
      </div>
    </section>
  );
}

function HitGroupView({
  group,
  query,
  tab,
  assessed,
}: {
  group: HitGroup<ListHit>;
  query?: string;
  tab: "patentstyret" | "brreg";
  /** Vurderingene fra den utvidede vurderingen. Mangler når listen er vurdert på nytt med andre klasser. */
  assessed?: Map<string, Assessed>;
}) {
  const t = useT();
  const cards = (
    <div className="cards">
      {group.hits.map((h) => (
        <HitCard
          key={h.id}
          hit={h}
          risk={h.risk}
          reason={assessed?.get(h.id)?.reason ?? h.similarity.reason}
          factors={assessed?.get(h.id)?.factors}
          query={query}
        />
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
          {tab === "brreg" ? t.collapsedCompanies : t.collapsedTrademarks}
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
