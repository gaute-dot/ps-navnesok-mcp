import type { DomainHit } from "@navnesok/core";
import type { Hit } from "./useSearch";

export function DomainGrid({ domains }: { domains: (Hit & DomainHit)[] }) {
  if (!domains.length) return <p className="empty">Venter på domenesjekk …</p>;
  const sorted = [...domains].sort(
    (a, b) => Number(b.tld === "no") - Number(a.tld === "no") || a.domain.localeCompare(b.domain, "nb"),
  );
  return (
    <ul className="domain-grid" aria-label="Domener">
      {sorted.map((d) => (
        <li key={d.id} className={`domain domain--${d.status}`} title={d.registrar ? `Registrar: ${d.registrar}` : undefined}>
          <span className="name">{d.domain}</span>
          <span className="state">
            {d.status === "available" ? "Ledig" : d.status === "taken" ? "Opptatt" : "Ukjent"}
          </span>
          {d.registrar && <span className="visually-hidden">, registrar {d.registrar}</span>}
        </li>
      ))}
    </ul>
  );
}
