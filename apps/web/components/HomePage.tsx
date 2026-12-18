import type { Lang } from "@navnesok/core/i18n";
import { SearchApp } from "./SearchApp";
import { SiteShell } from "./SiteShell";

/** Søkesiden. Samme side på norsk (/) og engelsk (/en). */
export function HomePage({ lang }: { lang: Lang }) {
  return (
    <SiteShell lang={lang}>
      <SearchApp />
    </SiteShell>
  );
}
