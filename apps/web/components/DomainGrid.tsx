"use client";

import type { DomainHit } from "@navnesok/core";
import { useT } from "@/lib/i18n";
import type { Hit } from "./useSearch";

export function DomainGrid({ domains }: { domains: (Hit & DomainHit)[] }) {
  const t = useT();
  if (!domains.length) return <p className="empty">{t.waitingDomains}</p>;
  const sorted = [...domains].sort(
    (a, b) => Number(b.tld === "no") - Number(a.tld === "no") || a.domain.localeCompare(b.domain, "nb"),
  );
  return (
    <ul className="domain-grid" aria-label={t.domainsTitle}>
      {sorted.map((d) => (
        <li key={d.id} className={`domain domain--${d.status}`} title={d.registrar ? `Registrar: ${d.registrar}` : undefined}>
          <span className="name">{d.domain}</span>
          <span className="state">
            {t.domainStatus[d.status]}
          </span>
          {d.registrar && <span className="visually-hidden">, {t.registrar} {d.registrar}</span>}
        </li>
      ))}
    </ul>
  );
}
