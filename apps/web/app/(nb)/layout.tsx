import type { Metadata } from "next";
import { RootDocument } from "@/components/RootDocument";

export const metadata: Metadata = {
  title: "Navnesøk – sjekk varemerker, foretaksnavn og domener",
  description:
    "Søk i Patentstyrets varemerkeregister, Enhetsregisteret og domeneregistrene samtidig, med vurdering av særpreg og forvekslingsfare.",
  alternates: { languages: { nb: "/", en: "/en" } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <RootDocument lang="nb">{children}</RootDocument>;
}
