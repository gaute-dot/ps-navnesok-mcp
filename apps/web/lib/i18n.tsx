"use client";

import { createContext, useContext } from "react";
import type { Lang } from "@navnesok/core/i18n";

import { DICT, type Dict } from "./dict";

export { DICT, type Dict };

const LangContext = createContext<Lang>("nb");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

/** Tekstene på språket siden vises på. */
export function useT(): Dict {
  return DICT[useContext(LangContext)];
}

/** Adressen til API-et med språket, så også feilmeldinger kommer på riktig språk. */
export function apiPath(path: string, lang: Lang): string {
  return lang === "en" ? `${path}?lang=en` : path;
}
