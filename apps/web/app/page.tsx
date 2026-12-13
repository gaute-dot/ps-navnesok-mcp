import { SearchApp } from "@/components/SearchApp";

export default function Page() {
  return (
    <>
      <a className="skip-link" href="#results">
        Hopp til hovedinnholdet
      </a>
      <header className="site-header">
        <div className="container">
          <a href="/" className="wordmark">
            Navne<span>søk</span>
          </a>
          <nav aria-label="Hovednavigasjon">
            <a href="https://www.patentstyret.no/varemerke" target="_blank" rel="noreferrer">
              Om varemerker
            </a>
            <a href="https://www.brreg.no/" target="_blank" rel="noreferrer">
              Brønnøysundregistrene
            </a>
            <a href="https://www.norid.no/" target="_blank" rel="noreferrer">
              Norid
            </a>
          </nav>
        </div>
      </header>
      <SearchApp />
      <footer className="site-footer">
        <div className="container">
          Data fra Patentstyret (NLOD 2.0), Brønnøysundregistrene (NLOD 2.0), Norid og IANA RDAP. Søket bruker MCP-servere
          mot hvert register.
        </div>
      </footer>
    </>
  );
}
