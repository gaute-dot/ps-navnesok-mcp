"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { contrastProblems, isHexColor, resolveColors, THEME_COLORS, type ThemeColor } from "@navnesok/core/theme";
import type { ClaudeModel } from "@navnesok/engine";
import type { SiteSettings } from "@/lib/settings";

type Status = "loading" | "login" | "disabled" | "ready";
type AiInfo = { configured: boolean; models: ClaudeModel[]; defaultModel: string; inUse: { search: string; classes: string } };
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
      <Colors loaded={loaded} onSaved={save} />
      <Font loaded={loaded} onSaved={save} />
      {loaded.ai && <Models loaded={loaded} ai={loaded.ai} onSaved={save} />}
    </>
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

function Models({ loaded, ai, onSaved }: { loaded: Loaded; ai: AiInfo; onSaved: (l: Loaded) => void }) {
  const saved = loaded.settings.ai ?? {};
  const [search, setSearch] = useState(saved.searchModel ?? "");
  const [classes, setClasses] = useState(saved.classModel ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const dirty = search !== (saved.searchModel ?? "") || classes !== (saved.classModel ?? "");
  const byId = (id: string) => ai.models.find((m) => m.id === id);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    const body = { ai: { ...(search ? { searchModel: search } : {}), ...(classes ? { classModel: classes } : {}) } };
    const r = await api<Loaded>("/api/admin/settings", { method: "PUT", body: JSON.stringify(body) });
    setBusy(false);
    if (!r.ok) return setMessage(r.body.error ?? "Lagringen feilet.");
    onSaved(r.body);
    setMessage("Modellvalget er lagret. Det gjelder nye søk innen et halvt minutt.");
  };

  const field = (id: string, label: string, help: string, value: string, set: (v: string) => void) => {
    const chosen = byId(value || ai.defaultModel);
    return (
      <div className="field admin-model">
        <label htmlFor={id}>{label}</label>
        <p className="hint">{help}</p>
        <select id={id} value={value} onChange={(e) => set(e.target.value)}>
          <option value="">Standard ({byId(ai.defaultModel)?.label ?? ai.defaultModel})</option>
          {ai.models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        {chosen && (
          <p className="hint">
            {chosen.note} Pris: {price(chosen)}.
            {!chosen.serverFallback && " Har ikke automatisk reservemodell hvis forespørselen avslås."}
          </p>
        )}
      </div>
    );
  };

  return (
    <section className="section admin-section" aria-labelledby="models-title">
      <h2 id="models-title">AI-modell</h2>
      {!ai.configured && (
        <p className="notice notice--error">
          ANTHROPIC_API_KEY er ikke satt. Søkene bruker bare regelbasert vurdering, uansett modellvalg.
        </p>
      )}
      <p className="hint">
        I bruk nå: søk med {byId(ai.inUse.search)?.label ?? ai.inUse.search}, klasseforslag med{" "}
        {byId(ai.inUse.classes)?.label ?? ai.inUse.classes}. Svar som allerede ligger i hurtigbufferen, gjelder bare for
        modellen de ble laget med.
      </p>
      {field("model-search", "Vurdering av søk", "Søker etter varianter og vurderer forvekslingsfare og særpreg.", search, setSearch)}
      {field("model-classes", "Klasseforslag", "Foreslår Nice-klasser ut fra beskrivelsen.", classes, setClasses)}
      <div className="admin-actions">
        <button type="button" className="btn btn--primary" onClick={save} disabled={busy || !dirty}>
          {busy ? "Lagrer …" : "Lagre modellvalg"}
        </button>
        {message && <span role="status">{message}</span>}
      </div>
    </section>
  );
}
