"use client";

import { LANG_COOKIE } from "@/lib/langCookie";
import { useLang, useT } from "@/lib/i18n";

/**
 * Bytter språk. Valget lagres i en informasjonskapsel, så det går foran nettleserens språk
 * neste gang. Søket i adressen følger med, så det samme søket vises på det andre språket.
 */
export function LangSwitch() {
  const lang = useLang();
  const t = useT();
  const other = lang === "en" ? "nb" : "en";
  const path = other === "en" ? "/en" : "/";
  return (
    <a
      href={path}
      hrefLang={other}
      lang={other}
      className="lang-switch"
      aria-label={t.switchToLabel}
      onClick={(e) => {
        e.preventDefault();
        document.cookie = `${LANG_COOKIE}=${other}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
        window.location.assign(`${path}${window.location.search}`);
      }}
    >
      {t.switchTo}
    </a>
  );
}
