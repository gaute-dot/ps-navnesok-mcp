"use client";

import { FILING_LINKS } from "@navnesok/core/filing";
import { disclaimerBeforeSearch, disclaimerParts } from "@navnesok/core/labels";
import { useLang } from "@/lib/i18n";

/**
 * Forbeholdet: automatisk vurdering (KI eller faste regler), veiledende og ikke bindende.
 * `before`: på forsiden, før søket er kjørt.
 */
export function Disclaimer({ ai, before = false, className = "ai-disclaimer" }: { ai: boolean; before?: boolean; className?: string }) {
  const lang = useLang();
  const p = before ? disclaimerBeforeSearch(ai, lang) : disclaimerParts(ai, lang);
  return (
    <p className={className}>
      <strong>{p.lead}</strong> {p.body}{" "}
      <a href={FILING_LINKS.altinnForm} target="_blank" rel="noreferrer">
        {p.link}
      </a>
      {p.end}
    </p>
  );
}
