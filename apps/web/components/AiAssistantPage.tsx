import type { Lang } from "@navnesok/core/i18n";
import { AI_PAGE } from "@/lib/aiPage";
import { DICT } from "@/lib/dict";
import { McpAddress } from "./McpAddress";
import { SiteShell } from "./SiteShell";

/** Siden om å bruke Navnesøk i en KI-assistent (MCP-tilkoblingen på /api/mcp). */
export function AiAssistantPage({ lang }: { lang: Lang }) {
  const p = AI_PAGE[lang];
  return (
    <SiteShell lang={lang} paths={{ nb: DICT.nb.aiPath, en: DICT.en.aiPath }} skipTo="main">
      <section className="hero hero--page" aria-labelledby="ai-title">
        <div className="container">
          <h1 id="ai-title">{p.heading}</h1>
          <p className="ingress">{p.ingress}</p>
        </div>
      </section>
      <main id="main" tabIndex={-1} className="container page">
        <section className="section" aria-labelledby="ai-address">
          <h2 id="ai-address">{p.addressTitle}</h2>
          <McpAddress id="ai-mcp-url" label={p.addressTitle} />
          <p>{p.addressText}</p>
        </section>

        <section className="section" aria-labelledby="ai-setup">
          <h2 id="ai-setup">{p.setupTitle}</h2>
          <div className="ai-apps">
            {p.apps.map((app) => (
              <div key={app.name} className="ai-app">
                <h3>{app.name}</h3>
                {app.steps.length > 1 ? (
                  <ol>
                    {app.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                ) : (
                  <p>{app.steps[0]}</p>
                )}
                {app.note && <p className="hint">{app.note}</p>}
              </div>
            ))}
          </div>
          <p className="hint">{p.menusChange}</p>
        </section>

        <section className="section" aria-labelledby="ai-examples">
          <h2 id="ai-examples">{p.exampleTitle}</h2>
          <ul className="ai-examples">
            {p.examples.map((e) => (
              <li key={e}>«{e}»</li>
            ))}
          </ul>
        </section>

        <section className="section" aria-labelledby="ai-gets">
          <h2 id="ai-gets">{p.getsTitle}</h2>
          <ul>
            {p.gets.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </section>

        <section className="section" aria-labelledby="ai-good">
          <h2 id="ai-good">{p.goodToKnowTitle}</h2>
          <ul>
            {p.goodToKnow.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </section>

        <section className="section" aria-labelledby="ai-dev">
          <h2 id="ai-dev">{p.devTitle}</h2>
          <ul className="ai-dev">
            {p.dev.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </section>

        <p className="section">
          <a className="btn btn--secondary" href={lang === "en" ? "/en" : "/"}>
            {p.backToSearch}
          </a>
        </p>
      </main>
    </SiteShell>
  );
}
