export function Intro() {
  return (
    <section className="section" style={{ marginTop: 0 }}>
      <h2>Slik fungerer navnesøket</h2>
      <div className="suggestions" style={{ marginTop: 24 }}>
        <div className="suggestion">
          <h3>1. Søk i alle registre</h3>
          <p>Navnet slås opp i Patentstyrets varemerkeregister, Enhetsregisteret, Norid og andre domeneregistre samtidig.</p>
        </div>
        <div className="suggestion">
          <h3>2. Vi finner det tekstsøk overser</h3>
          <p>Stavevarianter, lydlike navn og deler av sammensatte ord søkes opp automatisk, slik at «Fjelbriz» også fanger «Fjellbris».</p>
        </div>
        <div className="suggestion">
          <h3>3. Juridisk vurdering</h3>
          <p>
            Du får vite om navnet har nok særpreg til å registreres, og om det kan forveksles med eldre varemerker og
            foretaksnavn, vurdert faktor for faktor.
          </p>
        </div>
      </div>
    </section>
  );
}
