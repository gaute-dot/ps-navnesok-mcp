"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { SOURCE_NAMES, type SourceKey } from "@navnesok/core/labels";
import { ALL_SOURCES, fromSearchParams, toSearchParams } from "@navnesok/core/share";
import type { SearchRequest } from "@navnesok/engine";
import { ClassPicker } from "./ClassPicker";
import { Intro } from "./Intro";
import { Results, type AutoClasses } from "./Results";
import { likelyClasses, MIN_DESCRIPTION, termsOf, useClassSuggestions } from "./useClassSuggestions";
import { useSearch } from "./useSearch";

/** Samme grense som mobilreglene i globals.css. */
const isNarrow = () => window.matchMedia("(max-width: 767px)").matches;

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
  const suggestions = useClassSuggestions();
  /** Klasser søket valgte selv ut fra beskrivelsen (vises som merknad i resultatet). */
  const [autoClasses, setAutoClasses] = useState<AutoClasses | null>(null);

  /** Skjemaet slik det er nå. Lenker gir verdiene direkte, før tilstanden er oppdatert. */
  type Form = { description: string; classes: number[]; sources: Record<SourceKey, boolean>; ai: boolean };

  const run = async (q: string, form: Form = { description, classes, sources, ai }) => {
    if (q.trim().length < 2) return;
    const desc = form.description.trim();
    let niceClasses = form.classes;
    let auto: AutoClasses | null = null;
    // Beskrivelse uten valgte klasser, og «Foreslå klasser» er ikke brukt for denne beskrivelsen:
    // hent forslag først, så søket vurderes mot klassene. Har brukeren fått forslag og fjernet
    // alle klassene, respekteres det.
    if (!form.classes.length && desc.length >= MIN_DESCRIPTION && !suggestions.result) {
      const r = await suggestions.suggest(desc, form.ai);
      if (r) {
        niceClasses = likelyClasses(r).sort((a, b) => a - b);
        setClasses(niceClasses);
        setTerms(termsOf(r));
        auto = { classes: niceClasses, method: r.method };
      } else {
        auto = { classes: [], failed: true };
      }
    }
    setAutoClasses(auto);
    const req: SearchRequest = {
      query: q.trim(),
      description: desc || undefined,
      niceClasses,
      sources: (Object.keys(form.sources) as SourceKey[]).filter((k) => form.sources[k]),
      tlds: DEFAULT_TLDS,
      ai: form.ai,
    };
    void search(req);
  };

  // Et søk fra en lenke (/?q=…) starter med en gang. Ref-en hindrer dobbel start i utviklingsmodus.
  const fromLink = useRef(false);
  useEffect(() => {
    if (fromLink.current) return;
    fromLink.current = true;
    const shared = fromSearchParams(new URLSearchParams(window.location.search));
    if (!shared) return;
    const form: Form = {
      description: shared.description ?? "",
      classes: shared.niceClasses,
      sources: Object.fromEntries((Object.keys(sources) as SourceKey[]).map((k) => [k, shared.sources.includes(k)])) as Record<SourceKey, boolean>,
      ai: shared.ai,
    };
    setQuery(shared.query);
    setDescription(form.description);
    setClasses(form.classes);
    setSources(form.sources);
    setAi(form.ai);
    void run(shared.query, form);
    // Kjøres bare ved første visning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Adressen følger søket som vises, så den kan kopieres eller bokmerkes. replaceState: Tilbake-knappen
  // skal ikke gå gjennom hvert søk.
  useEffect(() => {
    const r = state.request;
    if (!r) return;
    const params = toSearchParams({
      query: r.query,
      description: r.description,
      niceClasses: r.niceClasses ?? [],
      sources: r.sources ?? [...ALL_SOURCES],
      ai: r.ai !== false,
    });
    // Kommaer er lov i adressen og gjør lenken lettere å lese.
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString().replace(/%2C/g, ",")}`);
    // På mobil fyller skjemaet hele skjermen: vis resultatet når søket starter.
    if (isNarrow()) document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [state.request]);

  /** Samme søk med andre klasser, startet fra listen «Alle treff». */
  const searchWithClasses = (cls: number[]) => {
    if (!state.request) return;
    setClasses(cls);
    setAutoClasses(null);
    void search({ ...state.request, niceClasses: cls });
    // På mobil viser effekten over resultatet; på større skjermer går siden opp til søket.
    if (!isNarrow()) document.getElementById("hero-title")?.scrollIntoView({ behavior: "smooth" });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run(query);
  };

  const busy = suggestions.loading || state.phase === "baseline" || state.phase === "ai";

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
                placeholder="Navn, f.eks. Fjellbris"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                maxLength={120}
              />
              <button className="btn btn--special" type="submit" disabled={busy}>
                {suggestions.loading ? "Finner klasser …" : busy ? "Søker …" : "Søk"}
              </button>
            </div>

            <ClassPicker
              suggestions={suggestions}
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

      <main id="results" className="results container" aria-live="polite">
        {state.phase === "idle" ? <Intro /> : <Results state={state} terms={terms} autoClasses={autoClasses} onSearchWithClasses={searchWithClasses} />}
      </main>
    </>
  );
}
