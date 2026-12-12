"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { CompanyHit, DomainHit, RiskLevel, ScoredHit, TrademarkHit } from "@navnesok/core";
import type { SearchRequest } from "@navnesok/engine";
import { useSearch, type SearchState } from "./useSearch";

type Hit = ScoredHit & { via: "baseline" | "ai" };
type SourceKey = "patentstyret" | "brreg" | "norid" | "domains";

const SOURCE_NAMES: Record<SourceKey, string> = {
  patentstyret: "Patentstyret",
  brreg: "Enhetsregisteret",
  norid: "Norid",
  domains: "RDAP",
};

const RISK_LABEL: Record<RiskLevel, string> = {
  high: "Høy risiko",
  medium: "Middels risiko",
  low: "Lav risiko",
  none: "Ingen kjente hindringer",
};
const RISK_ORDER: Record<RiskLevel, number> = { high: 3, medium: 2, low: 1, none: 0 };

const MATCH_LABEL: Record<string, string> = {
  identical: "Identisk",
  phonetic: "Lyder likt",
  similar: "Ligner",
  contains: "Inneholder navnet",
  different: "Ulikt",
};

const DEFAULT_TLDS = ["com", "net", "org", "eu", "se", "dk", "fi", "de", "io", "ai", "app", "co"];

export function SearchApp() {
  const { state, search } = useSearch();
  const [query, setQuery] = useState("");
  const [description, setDescription] = useState("");
  const [classes, setClasses] = useState("");
  const [sources, setSources] = useState<Record<SourceKey, boolean>>({
    patentstyret: true,
    brreg: true,
    norid: true,
    domains: true,
  });
  const [ai, setAi] = useState(true);

  const run = (q: string) => {
    if (q.trim().length < 2) return;
    const req: SearchRequest = {
      query: q.trim(),
      description: description.trim() || undefined,
      niceClasses: classes
        .split(/[\s,;]+/)
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 45),
      sources: (Object.keys(sources) as SourceKey[]).filter((k) => sources[k]),
      tlds: DEFAULT_TLDS,
      ai,
    };
    void search(req);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    run(query);
  };

  const busy = state.phase === "baseline" || state.phase === "ai";

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container">
          <h1 id="hero-title">Er navnet ledig?</h1>
          <p className="ingress">
            Søk i varemerkeregisteret, Enhetsregisteret og domeneregistrene samtidig. AI ser etter stavevarianter og
            lydlike navn, vurderer risikoen og foreslår alternativer.
          </p>
          <form className="search-form" onSubmit={onSubmit} role="search">
            <label htmlFor="q" className="visually-hidden">
              Navn du vil undersøke
            </label>
            <div className="search-input-wrapper">
              <input
                id="q"
                type="search"
                placeholder="Skriv inn et navn, f.eks. Fjellbris"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                maxLength={120}
              />
              <button className="btn btn--special" type="submit" disabled={busy}>
                {busy ? "Søker …" : "Søk"}
              </button>
            </div>

            <details className="advanced">
              <summary>Gi AI-en mer å gå på (valgfritt)</summary>
              <div className="advanced-grid">
                <div className="field">
                  <label htmlFor="desc">Hva skal navnet brukes til?</label>
                  <textarea
                    id="desc"
                    rows={3}
                    placeholder="F.eks. kafé og bakeri i Bergen, salg av kaffe og bakevarer"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={500}
                  />
                  <p className="hint">Brukes til å vurdere hvilke varemerker som faktisk er i konflikt.</p>
                </div>
                <div>
                  <div className="field">
                    <label htmlFor="classes">Nice-klasser</label>
                    <input
                      id="classes"
                      type="text"
                      inputMode="numeric"
                      placeholder="F.eks. 30, 43"
                      value={classes}
                      onChange={(e) => setClasses(e.target.value)}
                    />
                    <p className="hint">Klasse 1–45 for varene og tjenestene dine. Kan stå tomt.</p>
                  </div>
                  <fieldset className="field" style={{ marginTop: 16 }}>
                    <legend>Kilder</legend>
                    {(Object.keys(SOURCE_NAMES) as SourceKey[]).map((k) => (
                      <label key={k} className="check">
                        <input
                          type="checkbox"
                          checked={sources[k]}
                          onChange={(e) => setSources({ ...sources, [k]: e.target.checked })}
                        />
                        {k === "patentstyret"
                          ? "Varemerker (Patentstyret)"
                          : k === "brreg"
                            ? "Foretaksnavn (Enhetsregisteret)"
                            : k === "norid"
                              ? ".no-domener (Norid)"
                              : "Andre toppdomener (.com, .se, .eu …)"}
                      </label>
                    ))}
                    <label className="check">
                      <input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} />
                      AI-vurdering og navneforslag
                    </label>
                  </fieldset>
                </div>
              </div>
            </details>
          </form>
        </div>
      </section>

      <main className="results container" aria-live="polite">
        {state.phase === "idle" ? <Intro /> : <Results state={state} onSearch={(n) => { setQuery(n); run(n); }} />}
      </main>
    </>
  );
}

function Intro() {
  return (
    <section className="section" style={{ marginTop: 0 }}>
      <h2>Slik fungerer navnesøket</h2>
      <div className="suggestions" style={{ marginTop: 24 }}>
        <div className="suggestion">
          <h3>1. Søk i alle registre</h3>
          <p>Navnet slås opp i Patentstyrets varemerkeregister, Enhetsregisteret, Norid og andre domeneregistre samtidig.</p>
        </div>
        <div className="suggestion">
          <h3>2. AI finner det tekstsøk overser</h3>
          <p>Stavevarianter, lydlike navn og deler av sammensatte ord søkes opp automatisk, slik at «Fjelbriz» også fanger «Fjellbris».</p>
        </div>
        <div className="suggestion">
          <h3>3. Vurdering og forslag</h3>
          <p>Du får en samlet risikovurdering, de viktigste treffene først og forslag til alternative navn med ledig .no-domene.</p>
        </div>
      </div>
    </section>
  );
}

function Results({ state, onSearch }: { state: SearchState; onSearch: (name: string) => void }) {
  const hits = useMemo(() => [...state.hits.values()], [state.hits]);
  const byId = useMemo(() => new Map(hits.map((h) => [h.id, h])), [hits]);

  const trademarks = hits.filter((h): h is Hit & TrademarkHit => h.source === "patentstyret");
  const companies = hits.filter((h): h is Hit & CompanyHit => h.source === "brreg");
  const domains = hits.filter((h): h is Hit & DomainHit => h.source === "norid" || h.source === "domains");

  // Viktigste treff: AI-ens konflikter først (med begrunnelse), ellers regelbasert rangering.
  const top = useMemo(() => {
    if (state.analysis?.conflicts.length) {
      return state.analysis.conflicts
        .map((c) => ({ hit: byId.get(c.hitId), risk: c.risk as RiskLevel, reason: c.reason }))
        .filter((c): c is { hit: Hit; risk: RiskLevel; reason: string } => !!c.hit)
        .sort((a, b) => RISK_ORDER[b.risk] - RISK_ORDER[a.risk]);
    }
    return hits
      .filter((h) => !("domain" in h) && h.risk !== "none")
      .sort((a, b) => RISK_ORDER[b.risk] - RISK_ORDER[a.risk] || b.similarity.score - a.similarity.score)
      .slice(0, 6)
      .map((h) => ({ hit: h, risk: h.risk, reason: h.similarity.reason }));
  }, [state.analysis, hits, byId]);

  const risk: RiskLevel =
    state.overallRisk ??
    (hits.reduce<RiskLevel>((m, h) => (RISK_ORDER[h.risk] > RISK_ORDER[m] ? h.risk : m), "none"));

  return (
    <>
      <Progress state={state} />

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
                <p className="meta">
                  <strong>Særpreg:</strong> {state.analysis.distinctiveness}
                </p>
                {state.analysis.variantsSearched.length > 0 && (
                  <p className="meta">
                    <strong>Varianter AI-en søkte på:</strong> {state.analysis.variantsSearched.join(", ")}
                  </p>
                )}
              </>
            ) : state.phase === "ai" ? (
              <p>AI-en søker etter varianter og vurderer treffene. Treffene fra første søk vises allerede nedenfor.</p>
            ) : state.phase === "done" ? (
              <p>
                Vurderingen er regelbasert (uten AI): den bygger på hvor likt navnet er registrerte varemerker og foretaksnavn,
                og om de fortsatt er aktive.
              </p>
            ) : (
              <p>Søker i registrene …</p>
            )}
            <SourceStatus state={state} />
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="top-title">
        <div className="section-head">
          <div>
            <h2 id="top-title">Viktigste treff</h2>
            <p>{state.analysis ? "Valgt og begrunnet av AI-en, sortert etter risiko." : "Sortert etter risiko og likhet."}</p>
          </div>
        </div>
        {top.length ? (
          <div className="cards">
            {top.map(({ hit, risk: r, reason }) => (
              <HitCard key={hit.id} hit={hit} risk={r} reason={reason} />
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

      <AllHits state={state} trademarks={trademarks} companies={companies} />

      {state.analysis && state.analysis.suggestions.length > 0 && (
        <section className="section" aria-labelledby="sugg-title">
          <div className="section-head">
            <div>
              <h2 id="sugg-title">Forslag til alternative navn</h2>
              <p>Klikk for å kjøre et fullt navnesøk på forslaget.</p>
            </div>
          </div>
          <div className="suggestions">
            {state.analysis.suggestions.map((s) => (
              <div key={s.name} className="suggestion">
                <h3>{s.name}</h3>
                <p>{s.rationale}</p>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span className={`tag ${s.noDomain === "available" ? "tag--low" : s.noDomain === "taken" ? "tag--high" : "tag--muted"}`}>
                    .no {s.noDomain === "available" ? "ledig" : s.noDomain === "taken" ? "opptatt" : "ikke sjekket"}
                  </span>
                  <button className="btn btn--primary btn--small" type="button" onClick={() => onSearch(s.name)}>
                    Sjekk navnet
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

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

      <p className="disclaimer">
        Navnesøket er veiledende og erstatter ikke en full forundersøkelse. Varemerkeretten kan også oppstå ved innarbeidelse
        uten registrering, og EU-varemerker og internasjonale registreringer kan gjelde i Norge.
        {state.model ? ` AI-vurderingen er laget med ${state.model}.` : ""}
        {state.durationMs ? ` Søket tok ${(state.durationMs / 1000).toFixed(1)} s.` : ""}
        {state.cached ? " Resultatet er hentet fra et nylig identisk søk." : ""}
      </p>
    </>
  );
}

function Progress({ state }: { state: SearchState }) {
  const steps = [
    { key: "baseline", label: "Søker i registrene" },
    ...(state.request?.ai !== false && !(state.phase === "done" && !state.aiUsed)
      ? [{ key: "ai", label: "AI vurderer" }]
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
      {state.phase === "ai" && <p className="activity">{state.activity.at(-1) ?? "Starter AI-analysen …"}</p>}
    </div>
  );
}

function SourceStatus({ state }: { state: SearchState }) {
  const keys = (Object.keys(SOURCE_NAMES) as SourceKey[]).filter((k) => state.sources[k]);
  if (!keys.length) return null;
  return (
    <div className="source-status" aria-label="Kildestatus">
      {keys.map((k) => {
        const s = state.sources[k]!;
        return (
          <span key={k} className={`tag ${s.ok ? "tag--low" : "tag--high"}`} title={s.error}>
            {SOURCE_NAMES[k]}: {s.ok ? "svarte" : "ikke tilgjengelig"}
          </span>
        );
      })}
    </div>
  );
}

function SourceNotice({ state, source }: { state: SearchState; source: SourceKey }) {
  const s = state.sources[source];
  if (!s || s.ok || !s.error) return null;
  return (
    <p className="notice">
      <strong>{SOURCE_NAMES[source]} svarte ikke:</strong> {s.error}
    </p>
  );
}

function HitCard({ hit, risk, reason }: { hit: Hit; risk: RiskLevel; reason?: string }) {
  const tag = (
    <span className={`tag tag--${risk}`}>{risk === "none" ? MATCH_LABEL[hit.similarity.kind] : RISK_LABEL[risk]}</span>
  );
  if (hit.source === "patentstyret") {
    const t = hit as Hit & TrademarkHit;
    return (
      <article className={`card card--${risk}`}>
        <div>
          <span className="tag tag--source">Varemerke</span>{" "}
          {hit.via === "ai" && <span className="tag tag--ai">Funnet av AI</span>}
          <h3 style={{ marginTop: 8 }}>{t.name}</h3>
          <ul className="facts">
            <li>{MATCH_LABEL[t.similarity.kind]}</li>
            {t.status && <li>Status: {t.status}</li>}
            {t.classes.length > 0 && <li>Klasse {t.classes.join(", ")}</li>}
            {t.owner && <li>Innehaver: {t.owner}</li>}
            {t.markType && <li>{t.markType}merke</li>}
            {t.applicationNumber && <li>Søknadsnr. {t.applicationNumber}</li>}
          </ul>
          {reason && <p className="reason">{reason}</p>}
        </div>
        <div className="aside">
          {tag}
          {t.imageUrl && <img className="mark" src={t.imageUrl} alt={`Merkebilde for ${t.name}`} loading="lazy" />}
          {t.url && (
            <a href={t.url} target="_blank" rel="noreferrer">
              Se saken hos Patentstyret
            </a>
          )}
        </div>
      </article>
    );
  }
  if (hit.source === "brreg") {
    const c = hit as Hit & CompanyHit;
    return (
      <article className={`card card--${risk}`}>
        <div>
          <span className="tag tag--source">{c.subunit ? "Underenhet" : "Foretak"}</span>{" "}
          {hit.via === "ai" && <span className="tag tag--ai">Funnet av AI</span>}
          <h3 style={{ marginTop: 8 }}>{c.name}</h3>
          <ul className="facts">
            <li>{MATCH_LABEL[c.similarity.kind]}</li>
            <li>Org.nr. {c.orgnr.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}</li>
            {c.orgForm && <li>{c.orgForm}</li>}
            {c.municipality && <li>{c.municipality}</li>}
            {c.industry && <li>{c.industry}</li>}
            {c.status !== "aktiv" && <li>Status: {c.status}</li>}
          </ul>
          {reason && <p className="reason">{reason}</p>}
        </div>
        <div className="aside">
          {tag}
          <a href={c.url} target="_blank" rel="noreferrer">
            Se i Brønnøysundregistrene
          </a>
        </div>
      </article>
    );
  }
  const d = hit as Hit & DomainHit;
  return (
    <article className={`card card--${risk}`}>
      <div>
        <span className="tag tag--source">Domene</span>
        <h3 style={{ marginTop: 8 }}>{d.domain}</h3>
        {reason && <p className="reason">{reason}</p>}
      </div>
      <div className="aside">{tag}</div>
    </article>
  );
}

function DomainGrid({ domains }: { domains: (Hit & DomainHit)[] }) {
  if (!domains.length) return <p className="empty">Venter på domenesjekk …</p>;
  const sorted = [...domains].sort(
    (a, b) => Number(b.tld === "no") - Number(a.tld === "no") || a.domain.localeCompare(b.domain, "nb"),
  );
  return (
    <div className="domain-grid">
      {sorted.map((d) => (
        <div key={d.id} className={`domain domain--${d.status}`} title={d.note ?? (d.registrar ? `Registrar: ${d.registrar}` : undefined)}>
          <span className="name">{d.domain}</span>
          <span className="state">
            {d.status === "available" ? "Ledig" : d.status === "taken" ? "Opptatt" : "Ukjent"}
          </span>
        </div>
      ))}
    </div>
  );
}

function AllHits({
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
            <HitCard key={h.id} hit={h} risk={h.risk} reason={h.similarity.reason} />
          ))}
        </div>
      ) : (
        <p className="empty">Ingen treff med disse filtrene.</p>
      )}
    </section>
  );
}
