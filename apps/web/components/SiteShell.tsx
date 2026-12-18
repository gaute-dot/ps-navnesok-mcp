import type { Lang } from "@navnesok/core/i18n";
import { DICT } from "@/lib/dict";
import { LangProvider } from "@/lib/i18n";
import { McpAddress } from "./McpAddress";
import { LangSwitch } from "./LangSwitch";

/**
 * Topp og bunn for alle offentlige sider. `paths` er samme side på hvert språk, til språkbryteren.
 * `skipTo` er id-en snarveilenken hopper til.
 */
export function SiteShell({
  lang,
  paths = { nb: "/", en: "/en" },
  skipTo = "results",
  children,
}: {
  lang: Lang;
  paths?: { nb: string; en: string };
  skipTo?: string;
  children: React.ReactNode;
}) {
  const t = DICT[lang];
  const home = lang === "en" ? "/en" : "/";
  return (
    <LangProvider lang={lang}>
      <a className="skip-link" href={`#${skipTo}`}>
        {t.skipLink}
      </a>
      <header className="site-header">
        <div className="container">
          <a href={home} className="wordmark">
            Navne<span>søk</span>
          </a>
          <nav aria-label={t.mainNav}>
            <a href={t.aiPath}>{t.aiNav}</a>
            <a href={t.aboutTrademarksUrl} target="_blank" rel="noreferrer">
              {t.aboutTrademarks}
            </a>
            <a href="https://www.brreg.no/" target="_blank" rel="noreferrer">
              {t.brreg}
            </a>
            <a href="https://www.norid.no/" target="_blank" rel="noreferrer">
              Norid
            </a>
            <LangSwitch paths={paths} />
          </nav>
        </div>
      </header>
      {children}
      <footer className="site-footer">
        <div className="container">
          <p>{t.footer}</p>
          <div className="footer-ai">
            <p>
              {t.footerAi} <a href={t.aiPath}>{t.footerAiMore}</a>
            </p>
            <McpAddress id="footer-mcp-url" label={t.aiNav} />
          </div>
        </div>
      </footer>
    </LangProvider>
  );
}
