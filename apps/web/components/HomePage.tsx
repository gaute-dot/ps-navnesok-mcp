import type { Lang } from "@navnesok/core/i18n";
import { DICT } from "@/lib/dict";
import { LangProvider } from "@/lib/i18n";
import { LangSwitch } from "./LangSwitch";
import { SearchApp } from "./SearchApp";

/** Søkesiden. Samme side på norsk (/) og engelsk (/en). */
export function HomePage({ lang }: { lang: Lang }) {
  const t = DICT[lang];
  const home = lang === "en" ? "/en" : "/";
  return (
    <LangProvider lang={lang}>
      <a className="skip-link" href="#results">
        {t.skipLink}
      </a>
      <header className="site-header">
        <div className="container">
          <a href={home} className="wordmark">
            Navne<span>søk</span>
          </a>
          <nav aria-label={t.mainNav}>
            <a href={t.aboutTrademarksUrl} target="_blank" rel="noreferrer">
              {t.aboutTrademarks}
            </a>
            <a href="https://www.brreg.no/" target="_blank" rel="noreferrer">
              {t.brreg}
            </a>
            <a href="https://www.norid.no/" target="_blank" rel="noreferrer">
              Norid
            </a>
            <LangSwitch />
          </nav>
        </div>
      </header>
      <SearchApp />
      <footer className="site-footer">
        <div className="container">{t.footer}</div>
      </footer>
    </LangProvider>
  );
}
