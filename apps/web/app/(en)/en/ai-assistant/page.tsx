import type { Metadata } from "next";
import { AiAssistantPage } from "@/components/AiAssistantPage";
import { AI_PAGE } from "@/lib/aiPage";

export const metadata: Metadata = {
  title: AI_PAGE.en.title,
  description: AI_PAGE.en.description,
  alternates: { languages: { nb: "/ki-assistent", en: "/en/ai-assistant" } },
};

export default function Page() {
  return <AiAssistantPage lang="en" />;
}
