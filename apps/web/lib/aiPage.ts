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
    description: "Sjekk navn mot varemerker, foretaksnavn og domener rett fra Claude, ChatGPT, Mistral og andre KI-assistenter.",
    heading: "Bruk Navnesøk i KI-assistenten din",
    ingress:
      "Du kan sjekke navn rett fra Claude, ChatGPT, Mistral og andre KI-assistenter. Assistenten søker i varemerkeregisteret, Enhetsregisteret og domeneregistrene, og gir deg en lenke hit for hele vurderingen.",
    addressTitle: "Adressen",
    addressText:
      "Lim inn adressen der assistenten lar deg legge til en tilkobling (ofte kalt «connector» eller «MCP-server»). Du trenger ingen nøkkel eller innlogging.",
    setupTitle: "Slik legger du den til",
    apps: [
      {
        name: "Claude",
        steps: [
          "Åpne claude.ai eller Claude-appen og gå til tilkoblingene (claude.ai/customize/connectors).",
          "Velg «+ Add» → «Add custom connector», gi den navnet Navnesøk og lim inn adressen.",
          "Velg «No sign-in» som innloggingsmåte, og legg den til.",
          "Slå på Navnesøk under verktøyene i en samtale, og spør om et navn.",
        ],
        note: "I Team og Enterprise legger en eier den til under «Organization settings» → «Connectors». Gratisbrukere kan ha én egen tilkobling.",
      },
      {
        name: "ChatGPT",
        steps: [
          "Åpne ChatGPT i nettleseren og gå til «Plugins».",
          "Velg plussknappen og «Add custom MCP server», gi den navnet Navnesøk og lim inn adressen under «Server URL».",
          "Velg «No authentication» under autentisering. Velger du OAuth, stopper tilkoblingen, fordi Navnesøk ikke bruker innlogging.",
          "Kryss av for «I understand and want to continue», velg «Create as a plugin», og spør om et navn i en samtale.",
        ],
        note: "Egne MCP-servere finnes i ChatGPT Business, Enterprise og Edu. Administratoren kan måtte gi deg tilgang.",
      },
      {
        name: "Mistral Vibe (tidligere Le Chat)",
        steps: [
          "Åpne Mistral Vibe i nettleseren (chat.mistral.ai/work) og gå til «Connectors» i sidemenyen.",
          "Velg «+ Add Connector» og fanen «Custom MCP Connector». Gi den navnet Navnesok (uten mellomrom eller spesialtegn) og lim inn adressen under «Server URL».",
          "Velg «Connect». Vibe finner selv ut at Navnesøk ikke bruker innlogging.",
          "I en samtale velger du + (eller skriver /) → «Tools», slår på Navnesok og spør om et navn.",
        ],
        note: "Bare en administrator kan legge til egne tilkoblinger. I gratisversjonen og Pro er det eieren av kontoen.",
      },
      {
        name: "Andre assistenter",
        steps: [
          "Se etter «MCP», «connector» eller «tilkobling» i innstillingene, og lim inn adressen. Adressen følger standarden Model Context Protocol (MCP).",
          "Velg ingen innlogging eller autentisering der du får valget.",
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
      "Det er gratis og krever ingen innlogging. Velg alltid «ingen innlogging» eller «no authentication» når du legger til tilkoblingen.",
      "Assistenten søker på navnet slik det er skrevet. Her på siden ser vi også etter stavevarianter og navn som høres like ut, og gir en grundigere vurdering. Bruk lenken assistenten gir deg.",
      "Du kan gjøre inntil 10 søk i minuttet.",
      "Det du skriver til assistenten, behandles av selskapet bak assistenten, etter deres vilkår.",
      "Vurderingen er veiledende og ikke et juridisk råd.",
    ],
    devTitle: "For utviklere",
    dev: [
      "Verktøy: search_name(name, classes?, description?, lang?) og suggest_classes(description, lang?).",
      "Protokoll: MCP over Streamable HTTP, uten sesjoner. Svarene er JSON.",
      "Autentisering: ingen. Serveren har ikke OAuth-metadata (/.well-known/oauth-protected-resource), så klienter må settes opp uten autentisering.",
      "Grense: 10 søk i minuttet per IP-adresse. Over grensen gir verktøyet en feil med retryAfterSeconds.",
    ],
    backToSearch: "Til søket",
  },
  en: {
    title: "Use Navnesøk in your AI assistant – Navnesøk",
    description: "Check names against trademarks, company names and domains from Claude, ChatGPT, Mistral and other AI assistants.",
    heading: "Use Navnesøk in your AI assistant",
    ingress:
      "You can check names from Claude, ChatGPT, Mistral and other AI assistants. The assistant searches the trademark register, the register of companies and the domain registries, and gives you a link here for the full assessment.",
    addressTitle: "The address",
    addressText:
      "Paste the address where your assistant lets you add a connection (often called a «connector» or an «MCP server»). No key or login is needed.",
    setupTitle: "How to add it",
    apps: [
      {
        name: "Claude",
        steps: [
          "Open claude.ai or the Claude app and go to the connectors (claude.ai/customize/connectors).",
          "Choose «+ Add» → «Add custom connector», name it Navnesøk and paste the address.",
          "Choose «No sign-in» as the sign-in method, and add it.",
          "Turn on Navnesøk in the tools of a chat, and ask about a name.",
        ],
        note: "On Team and Enterprise, an owner adds it under «Organization settings» → «Connectors». Free users can have one custom connector.",
      },
      {
        name: "ChatGPT",
        steps: [
          "Open ChatGPT in your browser and go to «Plugins».",
          "Choose the plus button and «Add custom MCP server», name it Navnesøk and paste the address under «Server URL».",
          "Choose «No authentication». If you choose OAuth, the connection stops, because Navnesøk doesn't use sign-in.",
          "Tick «I understand and want to continue», choose «Create as a plugin», and ask about a name in a chat.",
        ],
        note: "Custom MCP servers are available on ChatGPT Business, Enterprise and Edu. Your admin may need to give you access.",
      },
      {
        name: "Mistral Vibe (formerly Le Chat)",
        steps: [
          "Open Mistral Vibe in your browser (chat.mistral.ai/work) and go to «Connectors» in the sidebar.",
          "Choose «+ Add Connector» and the «Custom MCP Connector» tab. Name it Navnesok (no spaces or special characters) and paste the address under «Server URL».",
          "Choose «Connect». Vibe detects on its own that Navnesøk doesn't use sign-in.",
          "In a chat, choose + (or type /) → «Tools», turn on Navnesok and ask about a name.",
        ],
        note: "Only an administrator can add custom connectors. On the free plan and Pro, that is the account owner.",
      },
      {
        name: "Other assistants",
        steps: [
          "Look for «MCP», «connector» or «connection» in the settings, and paste the address. It follows the Model Context Protocol (MCP) standard.",
          "Choose no sign-in or no authentication where you are asked.",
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
      "It's free and needs no login. Always choose «no sign-in» or «no authentication» when you add the connection.",
      "The assistant searches for the name as it is written. This site also looks for spelling variants and names that sound alike, and gives a fuller assessment. Use the link the assistant gives you.",
      "You can make up to 10 searches a minute.",
      "What you write to the assistant is handled by the company behind it, under its terms.",
      "The assessment is guidance, not legal advice.",
    ],
    devTitle: "For developers",
    dev: [
      "Tools: search_name(name, classes?, description?, lang?) and suggest_classes(description, lang?).",
      "Protocol: MCP over Streamable HTTP, without sessions. Responses are JSON.",
      "Authentication: none. The server has no OAuth metadata (/.well-known/oauth-protected-resource), so clients must be set up without authentication.",
      "Limit: 10 searches a minute per IP address. Over the limit, the tool returns an error with retryAfterSeconds.",
    ],
    backToSearch: "Back to the search",
  },
};
