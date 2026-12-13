/**
 * Varemerkeregistre i Norden og EU som navnesøket ikke sjekker automatisk.
 *
 * Bare Sverige (PRV) tilbyr registeret som åpne data (CC0, nedlasting uten API).
 * Danmark (PVSonline) og Finland (PRH) har bare nettsøk, og TMview og WIPO tillater
 * ikke automatiske søk. Derfor lenker navnesøket til registrene i stedet.
 * Lenkene kan ikke fylles ut med navnet; brukeren limer inn navnet selv.
 *
 * Kontrollert 12.12.2026. Sjekk lenkene når registrene bytter søketjeneste
 * (PRV lanserte en ny søketjeneste i januar 2026 og har den gamle i en overgangsperiode).
 */
export interface NordicRegister {
  id: "se" | "dk" | "fi" | "eu" | "tmview";
  /** Land eller område registeret gjelder. */
  region: string;
  name: string;
  url: string;
  note: string;
  /** Region og merknad på engelsk. */
  regionEn: string;
  noteEn: string;
}

export const NORDIC_REGISTERS: NordicRegister[] = [
  {
    id: "se",
    region: "Sverige",
    name: "PRV, Sök i PRV:s databaser",
    url: "https://tc.prv.se/spd/search",
    note: "Svenske varemerker og internasjonale registreringer som gjelder i Sverige.",
    regionEn: "Sweden",
    noteEn: "Swedish trademarks and international registrations that apply in Sweden.",
  },
  {
    id: "dk",
    region: "Danmark",
    name: "DKPTO, PVSonline",
    url: "https://onlineweb.dkpto.dk/pvsonline/",
    note: "Danske varemerker og internasjonale registreringer som gjelder i Danmark.",
    regionEn: "Denmark",
    noteEn: "Danish trademarks and international registrations that apply in Denmark.",
  },
  {
    id: "fi",
    region: "Finland",
    name: "PRH, Tavaramerkkitietopalvelu",
    url: "https://tavaramerkkitietopalvelu.prh.fi/",
    note: "Finske varemerker og internasjonale registreringer som gjelder i Finland. Bare grunnopplysninger.",
    regionEn: "Finland",
    noteEn: "Finnish trademarks and international registrations that apply in Finland. Basic information only.",
  },
  {
    id: "eu",
    region: "EU",
    name: "EUIPO, eSearch plus",
    url: "https://euipo.europa.eu/eSearch/",
    note: "EU-varemerker. De gjelder i Sverige, Danmark og Finland, men ikke i Norge.",
    regionEn: "EU",
    noteEn: "EU trademarks. They apply in Sweden, Denmark and Finland, but not in Norway.",
  },
  {
    id: "tmview",
    region: "Flere land",
    name: "TMview",
    url: "https://www.tmdn.org/tmview/",
    note: "Søk i mange registre samtidig, blant annet de nordiske og EU. Velg kontorene SE, DK, FI og EM.",
    regionEn: "Several countries",
    noteEn: "Search many registers at once, including the Nordic ones and the EU. Choose the offices SE, DK, FI and EM.",
  },
];

export const NORDIC_CHECKED = "2026-12-12";
