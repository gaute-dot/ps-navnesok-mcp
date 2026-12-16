"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@navnesok/core/i18n";

/**
 * Eksempler i søkefeltet og beskrivelsesfeltet. Et tilfeldig par velges per sidevisning,
 * og det samme paret brukes i begge feltene. Navnene er oppdiktet som eksempler; de er
 * ikke sjekket mot registrene.
 */
export const EXAMPLES: { name: string; nb: string; en: string }[] = [
  { name: "Fjellbris", nb: "vi selger vegansk iskrem fra en matbil og i nettbutikk", en: "we sell vegan ice cream from a food truck and online" },
  { name: "Havtorn", nb: "vi lager hudpleie av naturlige ingredienser", en: "we make skincare from natural ingredients" },
  { name: "Bølgeblikk", nb: "vi driver surfeskole og leier ut utstyr", en: "we run a surf school and rent out equipment" },
  { name: "Lyngtopp", nb: "vi brygger øl i et lite bryggeri", en: "we brew beer in a small brewery" },
  { name: "Snøfnugg", nb: "vi syr barneklær i ull", en: "we make children's clothes in wool" },
  { name: "Kvistvik", nb: "vi bygger og leier ut hytter", en: "we build and rent out cabins" },
  { name: "Myrull", nb: "vi selger garn og strikkeoppskrifter på nett", en: "we sell yarn and knitting patterns online" },
  { name: "Tindra", nb: "vi lager en app for å planlegge fjellturer", en: "we make an app for planning mountain hikes" },
  { name: "Solgløtt", nb: "vi driver kafé med hjemmebakst", en: "we run a café with home baking" },
  { name: "Grannlys", nb: "vi installerer solcellepaneler på bolighus", en: "we install solar panels on homes" },
  { name: "Fyrlykt", nb: "vi tilbyr regnskap for små bedrifter", en: "we offer accounting for small businesses" },
  { name: "Elvesus", nb: "vi brenner kaffe og selger den i butikker", en: "we roast coffee and sell it in shops" },
  { name: "Steinkjerne", nb: "vi lager smykker i sølv", en: "we make silver jewellery" },
  { name: "Bjørkely", nb: "vi driver barnehage", en: "we run a kindergarten" },
  { name: "Kystkjøkken", nb: "vi leverer middagskasser hjem", en: "we deliver meal kits to people's homes" },
  { name: "Nordglimt", nb: "vi arrangerer konserter og festivaler", en: "we organise concerts and festivals" },
  { name: "Pilefløyte", nb: "vi selger musikkinstrumenter og gir undervisning", en: "we sell musical instruments and give lessons" },
  { name: "Frostrøyk", nb: "vi lager ullsokker og votter", en: "we make wool socks and mittens" },
  { name: "Vindkast", nb: "vi produserer sportsklær for løping", en: "we make sportswear for running" },
  { name: "Hjortekløver", nb: "vi lager hundefôr av norske råvarer", en: "we make dog food from Norwegian ingredients" },
  { name: "Skjærgårdsro", nb: "vi tilbyr båtturer for turister", en: "we offer boat trips for tourists" },
  { name: "Malmfunn", nb: "vi utvikler programvare for gruveindustrien", en: "we develop software for the mining industry" },
  { name: "Lysning", nb: "vi tilbyr samtaleterapi på nett", en: "we offer online talk therapy" },
  { name: "Rimfrost", nb: "vi lager leppepomade og håndkrem", en: "we make lip balm and hand cream" },
  { name: "Furufot", nb: "vi lager sko og tøfler i lær", en: "we make leather shoes and slippers" },
];

let picked: number | undefined;

/**
 * Eksempelet for denne sidevisningen. Serveren og første tegning bruker det første paret,
 * så HTML-en stemmer; deretter byttes det til et tilfeldig par.
 */
export function useExample(lang: Lang): { name: string; description: string } {
  const [i, setI] = useState(picked ?? 0);
  useEffect(() => {
    picked ??= Math.floor(Math.random() * EXAMPLES.length);
    setI(picked);
  }, []);
  const e = EXAMPLES[i] ?? EXAMPLES[0]!;
  return { name: e.name, description: lang === "en" ? e.en : e.nb };
}
