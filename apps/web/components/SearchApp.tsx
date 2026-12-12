"use client";

import { useState, type FormEvent } from "react";
import { SOURCE_NAMES, type SourceKey } from "@navnesok/core/labels";
import type { SearchRequest } from "@navnesok/engine";
import { ClassPicker } from "./ClassPicker";
import { Intro } from "./Intro";
import { Results } from "./Results";
import { useSearch } from "./useSearch";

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

  /** Samme søk med andre klasser, startet fra listen «Alle treff». */
  const searchWithClasses = (cls: number[]) => {
    if (!state.request) return;
    setClasses(cls);
    void search({ ...state.request, niceClasses: cls });
    document.getElementById("hero-title")?.scrollIntoView({ behavior: "smooth" });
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
        {state.phase === "idle" ? <Intro /> : <Results state={state} terms={terms} onSearchWithClasses={searchWithClasses} />}
      </main>
    </>
  );
}
