import type { Metadata } from "next";
import { RootDocument } from "@/components/RootDocument";

export const metadata: Metadata = {
  title: "Navnesøk – check trademarks, company names and domains",
  description:
    "Search the Norwegian trademark register, the register of companies and the domain registries at once, with an assessment of distinctiveness and likelihood of confusion.",
  alternates: { languages: { nb: "/", en: "/en" } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <RootDocument lang="en">{children}</RootDocument>;
}
