import type { Lang } from "@navnesok/core/i18n";

/** Tekstene på siden om å bruke Navnesøk i en KI-assistent (MCP). */
export interface AiPageText {
  title: string;
  description: string;
  heading: string;
  ingress: string;
  addressTitle: string;
  addressText: string;
  setupTitle: string;
  apps: { name: string; steps: string[]; note?: string }[];
  menusChange: string;
  exampleTitle: string;
  examples: string[];
  getsTitle: string;
  gets: string[];
  goodToKnowTitle: string;
  goodToKnow: string[];
  devTitle: string;
  dev: string[];
  backToSearch: string;
}

export const AI_PAGE: Record<Lang, AiPageText> = {
  nb: {
    title: "Bruk Navnesøk i KI-assistenten din – Navnesøk",
    description: "Sjekk navn mot varemerker, foretaksnavn og domener rett fra Claude, ChatGPT og andre KI-assistenter.",
    heading: "Bruk Navnesøk i KI-assistenten din",
    ingress:
      "Du kan sjekke navn rett fra Claude, ChatGPT og andre KI-assistenter. Assistenten søker i varemerkeregisteret, Enhetsregisteret og domeneregistrene, og gir deg en lenke hit for hele vurderingen.",
    addressTitle: "Adressen",
    addressText:
      "Lim inn adressen der assistenten lar deg legge til en tilkobling (ofte kalt «connector» eller «MCP-server»). Du trenger ingen nøkkel eller innlogging.",
    setupTitle: "Slik legger du den til",
    apps: [
      {
        name: "Claude",
        steps: [
          "Åpne claude.ai eller Claude-appen og gå til «Settings» → «Connectors».",
          "Velg «Add custom connector», gi den navnet Navnesøk og lim inn adressen.",
          "Slå på Navnesøk under verktøyene i en samtale, og spør om et navn.",
        ],
      },
      {
        name: "ChatGPT",
        steps: [
          "Slå på utviklermodus under «Settings» → «Apps & Connectors» → «Advanced settings».",
          "Velg «Create», gi tilkoblingen navnet Navnesøk og lim inn adressen.",
          "Velg Navnesøk i en samtale, og spør om et navn.",
        ],
        note: "Egne tilkoblinger finnes bare i noen ChatGPT-abonnementer.",
      },
      {
        name: "Andre assistenter",
        steps: [
          "Se etter «MCP», «connector» eller «tilkobling» i innstillingene, og lim inn adressen. Adressen følger standarden Model Context Protocol (MCP).",
        ],
      },
    ],
    menusChange: "Menyene i assistentene endres ofte. Finner du dem ikke, se assistentens egen hjelpeside.",
    exampleTitle: "Dette kan du spørre om",
    examples: [
      "Er navnet Fjellbris ledig for en kafé?",
      "Jeg skal selge vegansk iskrem fra en matbil. Hvilke klasser trenger jeg, og er navnet Snøfnugg ledig?",
      "Sjekk om Lyngtopp er ledig som varemerke, firmanavn og .no-domene.",
    ],
    getsTitle: "Dette får assistenten",
    gets: [
      "En samlet risiko for navnet.",
      "De nærmeste treffene i varemerkeregisteret og Enhetsregisteret, med begrunnelse.",
      "Om navnet kan være for beskrivende til å bli registrert.",
      "Hvilke domener som er ledige og opptatt.",
      "Forslag til varemerkeklasser ut fra en beskrivelse.",
      "En lenke til det samme søket her på siden, med hele vurderingen, stavevarianter og PDF-rapport.",
    ],
    goodToKnowTitle: "Godt å vite",
    goodToKnow: [
      "Det er gratis og krever ingen innlogging.",
      "Assistenten søker på navnet slik det er skrevet. Her på siden ser vi også etter stavevarianter og navn som høres like ut, og gir en grundigere vurdering. Bruk lenken assistenten gir deg.",
      "Du kan gjøre inntil 10 søk i minuttet.",
      "Det du skriver til assistenten, behandles av selskapet bak assistenten, etter deres vilkår.",
      "Vurderingen er veiledende og ikke et juridisk råd.",
    ],
    devTitle: "For utviklere",
    dev: [
      "Verktøy: search_name(name, classes?, description?, lang?) og suggest_classes(description, lang?).",
      "Protokoll: MCP over Streamable HTTP, uten sesjoner. Svarene er JSON.",
      "Grense: 10 søk i minuttet per IP-adresse. Over grensen gir verktøyet en feil med retryAfterSeconds.",
    ],
    backToSearch: "Til søket",
  },
  en: {
    title: "Use Navnesøk in your AI assistant – Navnesøk",
    description: "Check names against trademarks, company names and domains from Claude, ChatGPT and other AI assistants.",
    heading: "Use Navnesøk in your AI assistant",
    ingress:
      "You can check names from Claude, ChatGPT and other AI assistants. The assistant searches the trademark register, the register of companies and the domain registries, and gives you a link here for the full assessment.",
    addressTitle: "The address",
    addressText:
      "Paste the address where your assistant lets you add a connection (often called a «connector» or an «MCP server»). No key or login is needed.",
    setupTitle: "How to add it",
    apps: [
      {
        name: "Claude",
        steps: [
          "Open claude.ai or the Claude app and go to «Settings» → «Connectors».",
          "Choose «Add custom connector», name it Navnesøk and paste the address.",
          "Turn on Navnesøk in the tools of a chat, and ask about a name.",
        ],
      },
      {
        name: "ChatGPT",
        steps: [
          "Turn on developer mode under «Settings» → «Apps & Connectors» → «Advanced settings».",
          "Choose «Create», name the connector Navnesøk and paste the address.",
          "Select Navnesøk in a chat, and ask about a name.",
        ],
        note: "Custom connectors are only available on some ChatGPT plans.",
      },
      {
        name: "Other assistants",
        steps: [
          "Look for «MCP», «connector» or «connection» in the settings, and paste the address. It follows the Model Context Protocol (MCP) standard.",
        ],
      },
    ],
    menusChange: "The assistants' menus change often. If you can't find them, see the assistant's own help pages.",
    exampleTitle: "Things you can ask",
    examples: [
      "Is the name Fjellbris free for a café in Norway?",
      "I'm going to sell vegan ice cream from a food truck. Which classes do I need, and is the name Snøfnugg free?",
      "Check whether Lyngtopp is free as a trademark, a company name and a .no domain.",
    ],
    getsTitle: "What the assistant gets",
    gets: [
      "An overall risk for the name.",
      "The closest matches in the trademark register and the register of companies, with reasons.",
      "Whether the name may be too descriptive to be registered.",
      "Which domains are free and which are taken.",
      "Suggested trademark classes from a description.",
      "A link to the same search on this site, with the full assessment, spelling variants and a PDF report.",
    ],
    goodToKnowTitle: "Good to know",
    goodToKnow: [
      "It's free and needs no login.",
      "The assistant searches for the name as it is written. This site also looks for spelling variants and names that sound alike, and gives a fuller assessment. Use the link the assistant gives you.",
      "You can make up to 10 searches a minute.",
      "What you write to the assistant is handled by the company behind it, under its terms.",
      "The assessment is guidance, not legal advice.",
    ],
    devTitle: "For developers",
    dev: [
      "Tools: search_name(name, classes?, description?, lang?) and suggest_classes(description, lang?).",
      "Protocol: MCP over Streamable HTTP, without sessions. Responses are JSON.",
      "Limit: 10 searches a minute per IP address. Over the limit, the tool returns an error with retryAfterSeconds.",
    ],
    backToSearch: "Back to the search",
  },
};
