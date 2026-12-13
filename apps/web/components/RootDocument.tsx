import { Roboto } from "next/font/google";
import type { Lang } from "@navnesok/core/i18n";
import "@/app/globals.css";

// Patentstyret.no bruker Roboto (variabel vekt 100–900). next/font lagrer fonten lokalt,
// så brukerne ikke sendes til Google ved sidevisning.
const roboto = Roboto({
  subsets: ["latin", "latin-ext"],
  weight: "variable",
  display: "swap",
  variable: "--font-roboto",
});

/** <html> og <body> for begge språk. Norsk og engelsk har hver sin rotlayout, så lang-attributtet blir riktig. */
export function RootDocument({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang === "en" ? "en" : "nb"} className={roboto.variable}>
      <head>
        {/* Farger og font fra adminsiden. Tom når ingenting er endret. */}
        <link rel="stylesheet" href="/api/theme.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
