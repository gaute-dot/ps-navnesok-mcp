"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { contrastProblems, isHexColor, resolveColors, THEME_COLORS, type ThemeColor } from "@navnesok/core/theme";
import type { ClaudeModel, ProviderId } from "@navnesok/engine";
import type { SiteSettings } from "@/lib/settings";

type Status = "loading" | "login" | "disabled" | "ready";
type ProviderView = { id: ProviderId; label: string; note: string; keyEnv?: string; baseUrlEnv?: string; configured: boolean };
type InUse = { provider: ProviderId; model: string; label: string; available: boolean };
type AiInfo = {
  configured: boolean;
  models: ClaudeModel[];
  defaultModel: string;
  providers: ProviderView[];
  inUse: { search: InUse; classes: InUse };
};
type Loaded = { settings: SiteSettings; store: "redis" | "memory"; ai?: AiInfo };

const GROUPS = [...new Set(THEME_COLORS.map((c) => c.group))];

/** Henter stilarket på nytt, så det lagrede vises uten å laste siden på nytt. */
function reloadThemeCss() {
  const link = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href^="/api/theme.css"]');
  if (link) link.href = `/api/theme.css?v=${Date.now()}`;
}

/** Forhåndsviser fargene på adminsiden selv, uten å lagre. */
function previewColors(colors: Record<string, string>) {
  const root = document.documentElement;
  for (const c of THEME_COLORS) root.style.setProperty(`--${c.key}`, colors[c.key] ?? c.default);
}

function clearPreview() {
  for (const c of THEME_COLORS) document.documentElement.style.removeProperty(`--${c.key}`);
}

async function api<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; body: T & { error?: string } }> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, status: res.status, body };
}

export function AdminPanel() {
  const [status, setStatus] = useState<Status>("loading");
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const load = useCallback(async () => {
    const r = await api<Loaded>("/api/admin/settings");
    if (r.status === 404) return setStatus("disabled");
    if (r.status === 401) return setStatus("login");
    if (r.ok) {
      setLoaded(r.body);
      setStatus("ready");
    }
  }, []);

  useEffect(() => {
    void load();
    return clearPreview;
  }, [load]);

  if (status === "loading") return <p>Laster …</p>;
  if (status === "disabled") {
    return (
      <p className="notice">
        Adminsiden er ikke slått på. Sett miljøvariabelen <code>ADMIN_PASSWORD</code> (minst 12 tegn) i Vercel og publiser på nytt.
      </p>
    );
  }
  if (status === "login") return <Login onDone={load} />;
  if (!loaded) return null;

  // Svarene fra fontruten har ikke modellinformasjonen; behold den.
  const save = (l: Loaded) => setLoaded((prev) => ({ ...prev, ...l, ai: l.ai ?? prev?.ai }));

  const logout = async () => {
    await api("/api/admin/logout", { method: "POST" });
    clearPreview();
    setLoaded(null);
    setStatus("login");
  };

  return (
    <>
      <div className="admin-bar">
        <p>
          Endringene gjelder for alle besøkende og vises innen et par minutter.
          {loaded.settings.updatedAt && ` Sist lagret ${new Date(loaded.settings.updatedAt).toLocaleString("nb-NO")}.`}
        </p>
        <button type="button" className="btn btn--secondary btn--small" onClick={logout}>
          Logg ut
        </button>
      </div>
      {loaded.store === "memory" && (
        <p className="notice notice--error">
          Lagringen er i minnet, ikke Redis. Endringene forsvinner ved neste oppstart og gjelder bare én serverinstans. Koble til
          Upstash Redis for å lagre dem varig.
        </p>
      )}
      <Usage />
      <Colors loaded={loaded} onSaved={save} />
      <Font loaded={loaded} onSaved={save} />
      {loaded.ai && <Models loaded={loaded} ai={loaded.ai} onSaved={save} />}
    </>
  );
}

type DayStats = {
  date: string;
  searches: number;
  cached: number;
  extended: number;
  extendedFailed: number;
  quotaDenied: number;
  rateLimited: number;
  invalid: number;
  errors: number;
  classes: number;
  classesExtended: number;
  reports: number;
  costUsd: number;
};
type ModelStats = { model: string; runs: number; input: number; output: number; cacheRead: number; cacheWrite: number; costUsd?: number };
type StatsResponse = { days: DayStats[]; models: ModelStats[]; store: "redis" | "memory"; maxDays: number };

const nb = (n: number) => n.toLocaleString("nb-NO");
const usd = (n: number) => `${n.toLocaleString("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("nb-NO", { weekday: "short", day: "numeric", month: "short" });

/** Bruk og anslått kostnad. Bare tellere, aldri søkeord eller IP-adresser. */
function Usage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setError(null);
    void api<StatsResponse>(`/api/admin/stats?days=${days}`).then((r) => {
      if (!current) return;
      if (r.ok) setData(r.body);
      else setError(r.body.error ?? "Fikk ikke hentet statistikken.");
    });
    return () => {
      current = false;
    };
  }, [days]);

  const total = useMemo(() => {
    const t = { searches: 0, cached: 0, extended: 0, extendedFailed: 0, quotaDenied: 0, rateLimited: 0, invalid: 0, errors: 0, classes: 0, classesExtended: 0, reports: 0, costUsd: 0 };
    for (const d of data?.days ?? []) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += d[k];
    return t;
  }, [data]);
  const active = (data?.days ?? []).filter((d) => d.searches || d.classes || d.reports || d.rateLimited || d.errors).reverse();
  const unpriced = (data?.models ?? []).some((m) => m.costUsd === undefined);

  return (
    <section className="section admin-section" aria-labelledby="usage-title">
      <h2 id="usage-title">Bruk</h2>
      <p className="hint">
        Tellere per dag (norsk tid), lagret i {data?.maxDays ?? 90} dager. Søkeord, beskrivelser og IP-adresser lagres ikke.
        Kostnaden er et anslag ut fra tokens og listeprisene for Claude-modellene.
      </p>
      <div className="field admin-usage-period">
        <label htmlFor="usage-days">Periode</label>
        <select id="usage-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Siste 7 dager</option>
          <option value={30}>Siste 30 dager</option>
          <option value={90}>Siste 90 dager</option>
        </select>
      </div>
      {error && <p className="notice notice--error">{error}</p>}
      {data && (
        <>
          <table className="admin-table">
            <caption className="visually-hidden">Sammendrag for perioden</caption>
            <tbody>
              <tr>
                <th scope="row">Søk</th>
                <td>
                  {nb(total.searches)}
                  {total.searches > 0 && ` (${Math.round((total.cached / total.searches) * 100)} % fra hurtigbufferen)`}
                </td>
              </tr>
              <tr>
                <th scope="row">Utvidede vurderinger</th>
                <td>
                  {nb(total.extended)}
                  {total.extendedFailed > 0 && `, ${nb(total.extendedFailed)} feilet`}
                  {total.quotaDenied > 0 && `, ${nb(total.quotaDenied)} stoppet av kvoten`}
                </td>
              </tr>
              <tr>
                <th scope="row">Klasseforslag</th>
                <td>
                  {nb(total.classes)} ({nb(total.classesExtended)} utvidede)
                </td>
              </tr>
              <tr>
                <th scope="row">PDF-rapporter</th>
                <td>{nb(total.reports)}</td>
              </tr>
              <tr>
                <th scope="row">Avvist</th>
                <td>
                  {nb(total.rateLimited)} for mange forespørsler, {nb(total.invalid)} ugyldige, {nb(total.errors)} feil
                </td>
              </tr>
              <tr>
                <th scope="row">Anslått kostnad</th>
                <td>
                  {usd(total.costUsd)}
                  {unpriced && " (uten modeller fra andre leverandører)"}
                </td>
              </tr>
            </tbody>
          </table>

          {data.models.length > 0 && (
            <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Tokens per modell">
            <table className="admin-table">
              <caption>Tokens per modell</caption>
              <thead>
                <tr>
                  <th scope="col">Modell</th>
                  <th scope="col">Kjøringer</th>
                  <th scope="col">Inn</th>
                  <th scope="col">Ut</th>
                  <th scope="col">Fra cache</th>
                  <th scope="col">Kostnad</th>
                </tr>
              </thead>
              <tbody>
                {data.models.map((m) => (
                  <tr key={m.model}>
                    <th scope="row">{m.model}</th>
                    <td>{nb(m.runs)}</td>
                    <td>{nb(m.input + m.cacheWrite)}</td>
                    <td>{nb(m.output)}</td>
                    <td>{nb(m.cacheRead)}</td>
                    <td>{m.costUsd === undefined ? "ukjent pris" : usd(m.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}

          <details className="admin-usage-days">
            <summary>Per dag ({active.length} {active.length === 1 ? "dag" : "dager"} med bruk)</summary>
            {active.length === 0 ? (
              <p className="hint">Ingen bruk i perioden.</p>
            ) : (
              <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Bruk per dag">
                <table className="admin-table">
                  <caption className="visually-hidden">Bruk per dag, nyeste først</caption>
                  <thead>
                    <tr>
                      <th scope="col">Dag</th>
                      <th scope="col">Søk</th>
                      <th scope="col">Fra cache</th>
                      <th scope="col">Utvidet</th>
                      <th scope="col">Klasser</th>
                      <th scope="col">PDF</th>
                      <th scope="col">Avvist</th>
                      <th scope="col">Kostnad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {active.map((d) => (
                      <tr key={d.date}>
                        <th scope="row">{dayLabel(d.date)}</th>
                        <td>{nb(d.searches)}</td>
                        <td>{nb(d.cached)}</td>
                        <td>{nb(d.extended)}</td>
                        <td>{nb(d.classes)}</td>
                        <td>{nb(d.reports)}</td>
                        <td>{nb(d.rateLimited + d.invalid)}</td>
                        <td>{usd(d.costUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        </>
      )}
    </section>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await api("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) });
    setBusy(false);
    if (!r.ok) return setError(r.body.error ?? "Innloggingen feilet.");
    setPassword("");
    onDone();
  };

  return (
    <form className="admin-login field" onSubmit={submit}>
      <label htmlFor="admin-password">Passord</label>
      <input
        id="admin-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      {error && <p className="notice notice--error">{error}</p>}
      <button className="btn btn--primary" type="submit" disabled={busy || !password}>
        {busy ? "Logger inn …" : "Logg inn"}
      </button>
    </form>
  );
}

function Colors({ loaded, onSaved }: { loaded: Loaded; onSaved: (l: Loaded) => void }) {
  const saved = loaded.settings.colors;
  const [colors, setColors] = useState<Record<string, string>>(() => resolveColors(saved));
  const [text, setText] = useState<Record<string, string>>(() => resolveColors(saved));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => previewColors(colors), [colors]);

  const problems = useMemo(() => contrastProblems(colors), [colors]);
  const dirty = JSON.stringify(colors) !== JSON.stringify(resolveColors(saved));
  const label = (key: string) => THEME_COLORS.find((c) => c.key === key)?.label.split(" (")[0] ?? key;

  const set = (key: string, value: string) => {
    setText((t) => ({ ...t, [key]: value }));
    if (isHexColor(value)) setColors((c) => ({ ...c, [key]: value.toLowerCase() }));
  };

  const save = async () => {
    setBusy(true);
    setMessage(null);
    const r = await api<Loaded>("/api/admin/settings", { method: "PUT", body: JSON.stringify({ colors }) });
    setBusy(false);
    if (!r.ok) return setMessage(r.body.error ?? "Lagringen feilet.");
    onSaved(r.body);
    reloadThemeCss();
    setMessage("Fargene er lagret.");
  };

  const reset = (to: Record<string, string>) => {
    const all = resolveColors(to);
    setColors(all);
    setText(all);
  };

  return (
    <section className="section admin-section" aria-labelledby="colors-title">
      <h2 id="colors-title">Farger</h2>
      <p className="hint">Endringene forhåndsvises på denne siden. De gjelder for besøkende først når de er lagret.</p>

      <Preview />

      {problems.length > 0 && (
        <div className="notice notice--error" role="status">
          <strong>Lav kontrast</strong> (WCAG AA krever minst 4,5:1 for tekst):
          <ul>
            {problems.map((p) => (
              <li key={p.where}>
                {p.where} ({label(p.fg).toLowerCase()} mot {label(p.bg).toLowerCase()}): {p.ratio.toString().replace(".", ",")}:1
              </li>
            ))}
          </ul>
        </div>
      )}

      {GROUPS.map((g) => (
        <fieldset key={g} className="admin-colors">
          <legend>{g}</legend>
          {THEME_COLORS.filter((c) => c.group === g).map((c) => (
            <ColorRow key={c.key} color={c} value={colors[c.key]!} text={text[c.key]!} onChange={(v) => set(c.key, v)} />
          ))}
        </fieldset>
      ))}

      <div className="admin-actions">
        <button type="button" className="btn btn--primary" onClick={save} disabled={busy || !dirty}>
          {busy ? "Lagrer …" : "Lagre farger"}
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => reset(saved)} disabled={!dirty}>
          Angre endringer
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => reset({})}>
          Tilbake til standardfargene
        </button>
        {message && <span role="status">{message}</span>}
      </div>
    </section>
  );
}

function ColorRow({ color, value, text, onChange }: { color: ThemeColor; value: string; text: string; onChange: (v: string) => void }) {
  const id = `c-${color.key}`;
  const changed = value.toLowerCase() !== color.default.toLowerCase();
  return (
    <div className="admin-color">
      <input type="color" aria-label={`${color.label}, fargevelger`} value={value} onChange={(e) => onChange(e.target.value)} />
      <input
        id={id}
        type="text"
        value={text}
        onChange={(e) => onChange(e.target.value.trim())}
        aria-invalid={!isHexColor(text)}
        spellCheck={false}
        maxLength={7}
      />
      <label htmlFor={id}>
        {color.label}
        {changed && <span className="hint"> · standard {color.default}</span>}
      </label>
    </div>
  );
}

/** Et utvalg av sidens elementer, så fargene kan vurderes samlet. */
function Preview() {
  return (
    <div className="admin-preview" aria-label="Forhåndsvisning">
      <div className="hero admin-preview-hero">
        <strong>Er navnet ledig?</strong>
        <button type="button" className="btn btn--special btn--small" tabIndex={-1}>
          Søk
        </button>
      </div>
      <div className="admin-preview-body">
        <h3>Viktigste treff</h3>
        <p>Brødtekst på bakgrunnen. <span className="hint">Hjelpetekst.</span></p>
        <p>
          <span className="tag tag--high">Høy risiko</span> <span className="tag tag--medium">Middels risiko</span>{" "}
          <span className="tag tag--low">Lav risiko</span> <span className="tag tag--source">Varemerke</span>
        </p>
        <p className="notice">En merknad fra en kilde.</p>
        <p>
          <button type="button" className="btn btn--primary btn--small" tabIndex={-1}>
            Hovedknapp
          </button>{" "}
          <button type="button" className="btn btn--secondary btn--small" tabIndex={-1}>
            Sekundærknapp
          </button>
        </p>
      </div>
    </div>
  );
}

function Font({ loaded, onSaved }: { loaded: Loaded; onSaved: (l: Loaded) => void }) {
  const font = loaded.settings.font;
  const [family, setFamily] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const run = async (init: RequestInit, done: string) => {
    setBusy(true);
    setMessage(null);
    const r = await api<Loaded>("/api/admin/font", init);
    setBusy(false);
    if (!r.ok) return setMessage({ error: true, text: r.body.error ?? "Det gikk ikke." });
    onSaved({ settings: r.body.settings, store: r.body.store });
    reloadThemeCss();
    setFamily("");
    setMessage({ error: false, text: done });
  };

  return (
    <section className="section admin-section" aria-labelledby="font-title">
      <h2 id="font-title">Font</h2>
      <p>
        I bruk: <strong>{font ? font.family : "Roboto (standard)"}</strong>
        {font && <span className="hint"> · kopiert {new Date(font.copiedAt).toLocaleDateString("nb-NO")}</span>}
      </p>
      <p className="hint">
        Skriv navnet på en font fra{" "}
        <a href="https://fonts.google.com/" target="_blank" rel="noreferrer">
          fonts.google.com
        </a>
        , f.eks. «Inter» eller «Source Sans 3». Fonten kopieres én gang til denne løsningen (vekt 400, 500 og 700, latinske
        tegn), så de besøkende aldri kontakter Google.
      </p>
      <form
        className="admin-font field"
        onSubmit={(e) => {
          e.preventDefault();
          void run({ method: "POST", body: JSON.stringify({ family }) }, `Fonten «${family.trim()}» er i bruk.`);
        }}
      >
        <label htmlFor="font-family" className="visually-hidden">
          Fontnavn
        </label>
        <input id="font-family" type="text" value={family} onChange={(e) => setFamily(e.target.value)} maxLength={40} placeholder="Inter" />
        <button className="btn btn--primary" type="submit" disabled={busy || family.trim().length < 2}>
          {busy ? "Henter …" : "Hent og bruk"}
        </button>
        {font && (
          <button className="btn btn--secondary" type="button" disabled={busy} onClick={() => void run({ method: "DELETE" }, "Roboto er i bruk igjen.")}>
            Tilbake til Roboto
          </button>
        )}
      </form>
      {message && <p className={`notice ${message.error ? "notice--error" : ""}`}>{message.text}</p>}
      <p className="admin-font-sample">Æ Ø Å æ ø å – Fjellbris AS søker varemerke i klasse 30 og 43.</p>
    </section>
  );
}

const price = (m: ClaudeModel) =>
  `${m.priceIn.toLocaleString("nb-NO")} / ${m.priceOut.toLocaleString("nb-NO")} USD per million tokens inn / ut`;

type Choice = { provider: ProviderId; model: string };

/** Ett modellvalg: leverandør, så modell. Claude velges fra listen, andre modeller skrives inn. */
function ModelChoice({
  id,
  label,
  help,
  ai,
  value,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  ai: AiInfo;
  value: Choice;
  onChange: (c: Choice) => void;
}) {
  const [listed, setListed] = useState<Partial<Record<ProviderId, string[]>>>({});
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [fetching, setFetching] = useState(false);
  const provider = ai.providers.find((p) => p.id === value.provider);
  const claude = value.provider === "anthropic";
  const chosen = claude ? ai.models.find((m) => m.id === (value.model || ai.defaultModel)) : undefined;

  const fetchModels = async () => {
    setFetching(true);
    setStatus(null);
    const r = await api<{ ok?: boolean; models?: string[] }>(`/api/admin/models?provider=${value.provider}`);
    setFetching(false);
    if (!r.ok || !r.body.ok) return setStatus({ text: r.body.error ?? "Fikk ikke hentet modellisten.", error: true });
    const models = r.body.models ?? [];
    setListed((l) => ({ ...l, [value.provider]: models }));
    setStatus({ text: models.length ? `Tilkoblingen virker. ${models.length} modeller funnet.` : "Tilkoblingen virker, men listen er tom." });
  };

  return (
    <fieldset className="field admin-model">
      <legend>{label}</legend>
      <p className="hint">{help}</p>
      <div className="admin-model-row">
        <label htmlFor={`${id}-provider`}>Leverandør</label>
        <select
          id={`${id}-provider`}
          value={value.provider}
          onChange={(e) => {
            onChange({ provider: e.target.value as ProviderId, model: "" });
            setStatus(null);
          }}
        >
          {ai.providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
              {p.configured ? "" : " (ikke satt opp)"}
            </option>
          ))}
        </select>
      </div>
      <div className="admin-model-row">
        <label htmlFor={`${id}-model`}>Modell</label>
        {claude ? (
          <select id={`${id}-model`} value={value.model} onChange={(e) => onChange({ ...value, model: e.target.value })}>
            <option value="">Standard ({ai.models.find((m) => m.id === ai.defaultModel)?.label ?? ai.defaultModel})</option>
            {ai.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        ) : (
          <>
            <input
              id={`${id}-model`}
              type="text"
              list={`${id}-list`}
              value={value.model}
              maxLength={100}
              placeholder="Modellnavn hos leverandøren"
              onChange={(e) => onChange({ ...value, model: e.target.value.trim() })}
            />
            <datalist id={`${id}-list`}>
              {(listed[value.provider] ?? []).map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            <button type="button" className="btn btn--secondary" onClick={fetchModels} disabled={fetching || !provider?.configured}>
              {fetching ? "Henter …" : "Hent modelliste"}
            </button>
          </>
        )}
      </div>
      {provider && !provider.configured && (
        <p className="notice notice--error">
          {provider.label} er ikke satt opp. Sett {[provider.baseUrlEnv, provider.keyEnv].filter(Boolean).join(" og ")} i
          miljøvariablene{provider.id === "local" ? " (nøkkelen trengs bare hvis serveren krever den)" : ""}. Til da brukes
          regelbasert vurdering.
        </p>
      )}
      {chosen && (
        <p className="hint">
          {chosen.note} Pris: {price(chosen)}.
          {!chosen.serverFallback && " Har ikke automatisk reservemodell hvis forespørselen avslås."}
        </p>
      )}
      {!claude && provider && (
        <p className="hint">
          {provider.note} Navnesøket er bygget og testet for Claude. Andre modeller kan følge instruksjonene og bruke
          verktøyene dårligere; den regelbaserte vurderingen gjelder uansett som nedre grense.
        </p>
      )}
      {status && <p className={`hint ${status.error ? "admin-error" : ""}`} role="status">{status.text}</p>}
    </fieldset>
  );
}

function Models({ loaded, ai, onSaved }: { loaded: Loaded; ai: AiInfo; onSaved: (l: Loaded) => void }) {
  const saved = loaded.settings.ai ?? {};
  const savedSearch: Choice = { provider: saved.searchProvider ?? "anthropic", model: saved.searchModel ?? "" };
  const savedClasses: Choice = { provider: saved.classProvider ?? "anthropic", model: saved.classModel ?? "" };
  const [search, setSearch] = useState<Choice>(savedSearch);
  const [classes, setClasses] = useState<Choice>(savedClasses);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const same = (a: Choice, b: Choice) => a.provider === b.provider && a.model === b.model;
  const dirty = !same(search, savedSearch) || !same(classes, savedClasses);
  // Andre leverandører enn Anthropic har ingen standardmodell: et modellnavn må fylles inn.
  const missing = [search, classes].some((c) => c.provider !== "anthropic" && !c.model);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    const body = {
      ai: {
        ...(search.model ? { searchProvider: search.provider, searchModel: search.model } : {}),
        ...(classes.model ? { classProvider: classes.provider, classModel: classes.model } : {}),
      },
    };
    const r = await api<Loaded>("/api/admin/settings", { method: "PUT", body: JSON.stringify(body) });
    setBusy(false);
    if (!r.ok) return setMessage(r.body.error ?? "Lagringen feilet.");
    onSaved(r.body);
    setMessage("Modellvalget er lagret. Det gjelder nye søk innen et halvt minutt.");
  };

  const describe = (u: InUse) => {
    const provider = ai.providers.find((p) => p.id === u.provider)?.label ?? u.provider;
    const name = u.provider === "anthropic" ? (ai.models.find((m) => m.id === u.model)?.label ?? u.model) : `${provider}: ${u.model}`;
    return u.available ? name : `${name} (ikke satt opp, regelbasert)`;
  };

  return (
    <section className="section admin-section" aria-labelledby="models-title">
      <h2 id="models-title">AI-modell</h2>
      <p className="hint">
        I bruk nå: søk med {describe(ai.inUse.search)}, klasseforslag med {describe(ai.inUse.classes)}. Svar som allerede
        ligger i hurtigbufferen, gjelder bare for modellen de ble laget med. Nøkler og adresser settes i miljøvariablene,
        ikke her.
      </p>
      <ModelChoice
        id="model-search"
        label="Vurdering av søk"
        help="Søker etter varianter og vurderer forvekslingsfare og særpreg."
        ai={ai}
        value={search}
        onChange={(c) => {
          setSearch(c);
          setMessage(null);
        }}
      />
      <ModelChoice
        id="model-classes"
        label="Klasseforslag"
        help="Foreslår Nice-klasser ut fra beskrivelsen."
        ai={ai}
        value={classes}
        onChange={(c) => {
          setClasses(c);
          setMessage(null);
        }}
      />
      <div className="admin-actions">
        <button type="button" className="btn btn--primary" onClick={save} disabled={busy || !dirty || missing}>
          {busy ? "Lagrer …" : "Lagre modellvalg"}
        </button>
        {missing && <span className="hint">Skriv inn et modellnavn.</span>}
        {message && <span role="status">{message}</span>}
      </div>
    </section>
  );
}
