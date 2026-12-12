import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import "./globals.css";

// Patentstyret.no bruker Roboto (variabel vekt 100–900). next/font lagrer fonten lokalt,
// så brukerne ikke sendes til Google ved sidevisning.
const roboto = Roboto({
  subsets: ["latin", "latin-ext"],
  weight: "variable",
  display: "swap",
  variable: "--font-roboto",
});

export const metadata: Metadata = {
  title: "Navnesøk – sjekk varemerker, foretaksnavn og domener",
  description:
    "Søk i Patentstyrets varemerkeregister, Enhetsregisteret og domeneregistrene samtidig, med AI-vurdering av risiko og forslag til alternative navn.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nb" className={roboto.variable}>
      <head>
        {/* Farger og font fra adminsiden. Tom når ingenting er endret. */}
        <link rel="stylesheet" href="/api/theme.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
