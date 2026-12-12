"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { CompanyHit, DomainHit, RiskLevel, ScoredHit, TrademarkHit } from "@navnesok/core";
import { signFactors, trademarkNotes, type FactorLevel } from "@navnesok/core/legal";
import { CLASS_RELATION_LABEL } from "@navnesok/core/nice";
import { BRREG_HOSTS, PATENTSTYRET_HOSTS, safeHttpsUrl } from "@navnesok/core/url";
import type { ConflictFactors, SearchRequest } from "@navnesok/engine";
import { ApplyPanel } from "./ApplyPanel";
import { ClassPicker } from "./ClassPicker";
import { NordicPanel } from "./NordicPanel";
import { ReportButton } from "./ReportButton";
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
  const [classes, setClasses] = useState<number[]>([]);
  const [terms, setTerms] = useState<Record<number, string[]>>({});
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
      niceClasses: classes,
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
            lydlike navn og vurderer både om navnet kan registreres og om det kolliderer med andres rettigheter.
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

            <ClassPicker
              description={description}
              onDescription={(d) => {
                setDescription(d);
                // Betegnelsene hører til beskrivelsen de ble foreslått for.
                setTerms({});
              }}
              classes={classes}
              onClasses={setClasses}
              onTerms={setTerms}
              ai={ai}
            />

            <details className="advanced">
              <summary>Kilder og AI</summary>
              <div className="advanced-grid">
                <div>
                  <fieldset className="field">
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
                      AI-vurdering
                    </label>
                  </fieldset>
                </div>
              </div>
            </details>
          </form>
        </div>
      </section>

      <main className="results container" aria-live="polite">
        {state.phase === "idle" ? <Intro /> : <Results state={state} terms={terms} />}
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
          <h3>3. Juridisk vurdering</h3>
          <p>
            Du får vite om navnet har nok særpreg til å registreres, og om det kan forveksles med eldre varemerker og
            foretaksnavn, vurdert faktor for faktor.
          </p>
        </div>
      </div>
    </section>
  );
}

function Results({ state, terms }: { state: SearchState; terms: Record<number, string[]> }) {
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
                klassene og bransjene, og om rettighetene fortsatt er aktive.
              </p>
            ) : (
              <p>Søker i registrene …</p>
            )}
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
            <p>{state.analysis ? "Valgt og begrunnet av AI-en, sortert etter risiko." : "Sortert etter risiko og likhet."}</p>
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

      <AllHits state={state} trademarks={trademarks} companies={companies} />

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

      <p className="disclaimer">
        Navnesøket er veiledende og erstatter ikke en full forundersøkelse eller juridisk rådgivning. Varemerkerett kan også
        oppstå ved innarbeidelse uten registrering. EU-varemerker gjelder ikke i Norge, men internasjonale registreringer som
        utpeker Norge, gjør det og er med i søket.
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
          <span key={k} className={`tag ${!s.ok ? "tag--high" : s.truncated ? "tag--medium" : "tag--low"}`} title={s.error ?? s.notes?.join(" ")}>
            {SOURCE_NAMES[k]}: {s.ok ? (s.truncated ? "svarte, flere treff finnes" : "svarte") : "ikke tilgjengelig"}
          </span>
        );
      })}
    </div>
  );
}

function SourceNotice({ state, source }: { state: SearchState; source: SourceKey }) {
  const s = state.sources[source];
  if (!s) return null;
  if (!s.ok && s.error) {
    return (
      <p className="notice">
        <strong>{SOURCE_NAMES[source]} svarte ikke:</strong> {s.error}
      </p>
    );
  }
  if (!s.notes?.length) return null;
  return (
    <div className="notice">
      <strong>{SOURCE_NAMES[source]}:</strong>
      {s.notes.length === 1 ? (
        ` ${s.notes[0]}`
      ) : (
        <ul>
          {s.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

const LEVEL_LABEL: Record<FactorLevel | "unknown", string> = {
  identical: "identisk",
  high: "høy",
  medium: "middels",
  low: "lav",
  none: "ingen",
  unknown: "vurderes av AI",
};
const GOODS_LABEL: Record<ConflictFactors["goodsServices"], string> = {
  identical: "identiske",
  similar: "like",
  weak: "svakt like",
  dissimilar: "ulike",
  unknown: "ukjent",
};
const STRENGTH_LABEL: Record<ConflictFactors["earlierMarkStrength"], string> = {
  high: "sterkt (vid beskyttelse)",
  normal: "normalt",
  low: "svakt (smal beskyttelse)",
  unknown: "ukjent",
};
const ISSUE_LABEL: Record<string, string> = {
  descriptive: "Beskrivende",
  laudatory: "Rosende",
  generic: "Generelt",
  geographic: "Geografisk",
  too_short: "For kort",
  misleading: "Kan villede",
  other: "Annet",
};

/** Faktorene i forvekslingsvurderingen: fra AI-en hvis den har vurdert treffet, ellers regelbasert. */
function Factors({ hit, factors, query }: { hit: Hit & TrademarkHit; factors?: ConflictFactors; query?: string }) {
  const rules = query ? signFactors(query, hit.name, hit.similarity) : undefined;
  const rows: [string, string][] = factors
    ? [
        ["Skrift", LEVEL_LABEL[factors.visual]],
        ["Lyd", LEVEL_LABEL[factors.aural]],
        ["Betydning", LEVEL_LABEL[factors.conceptual]],
        ["Varer og tjenester", GOODS_LABEL[factors.goodsServices]],
        ["Det eldre merket", STRENGTH_LABEL[factors.earlierMarkStrength]],
      ]
    : rules
      ? [
          ["Skrift", LEVEL_LABEL[rules.visual]],
          ["Lyd", LEVEL_LABEL[rules.aural]],
          ["Betydning", LEVEL_LABEL.unknown],
          ["Varer og tjenester", CLASS_RELATION_LABEL[hit.classRelation ?? "unknown"].toLowerCase()],
        ]
      : [];
  if (!rows.length) return null;
  return (
    <dl className="factors" aria-label="Forvekslingsvurdering">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Verdikt i to deler: absolutte hindre (særpreg) og relative hindre (eldre rettigheter). */
function LegalParts({ state }: { state: SearchState }) {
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

function HitCard({
  hit,
  risk,
  reason,
  factors,
  query,
}: {
  hit: Hit;
  risk: RiskLevel;
  reason?: string;
  factors?: ConflictFactors;
  query?: string;
}) {
  const tag = (
    <span className={`tag tag--${risk}`}>{risk === "none" ? MATCH_LABEL[hit.similarity.kind] : RISK_LABEL[risk]}</span>
  );
  if (hit.source === "patentstyret") {
    const t = hit as Hit & TrademarkHit;
    return (
      <article className={`card card--${risk}`}>
        <div>
          <span className="tag tag--source">Varemerke</span>{" "}
          {t.classRelation && t.classRelation !== "unknown" && (
            <>
              <span className={`tag ${t.classRelation === "same" || t.classRelation === "related" ? "tag--medium" : "tag--muted"}`}>
                {CLASS_RELATION_LABEL[t.classRelation]}
              </span>{" "}
            </>
          )}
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
          <Factors hit={t} factors={factors} query={query} />
          {trademarkNotes(t).length > 0 && (
            <ul className="notes">
              {trademarkNotes(t).map((n) => (
                <li key={n.kind}>{n.text}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="aside">
          {tag}
          {safeHttpsUrl(t.imageUrl, PATENTSTYRET_HOSTS) && <img className="mark" src={safeHttpsUrl(t.imageUrl, PATENTSTYRET_HOSTS)} alt={`Merkebilde for ${t.name}`} loading="lazy" />}
          {t.url && (
            <a href={safeHttpsUrl(t.url, PATENTSTYRET_HOSTS) ?? "https://search.patentstyret.no/"} target="_blank" rel="noreferrer">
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
          {c.classRelation && c.classRelation !== "unknown" && (
            <>
              <span className={`tag ${c.classRelation === "same" || c.classRelation === "related" ? "tag--medium" : "tag--muted"}`}>
                {c.classRelation === "same" ? "Samme bransje" : c.classRelation === "related" ? "Beslektet bransje" : "Annen bransje"}
              </span>{" "}
            </>
          )}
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
          <a href={safeHttpsUrl(c.url, BRREG_HOSTS) ?? `https://virksomhet.brreg.no/nb/oppslag/enheter/${encodeURIComponent(c.orgnr)}`} target="_blank" rel="noreferrer">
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
            <HitCard key={h.id} hit={h} risk={h.risk} reason={h.similarity.reason} query={state.request?.query} />
          ))}
        </div>
      ) : (
        <p className="empty">Ingen treff med disse filtrene.</p>
      )}
    </section>
  );
}
