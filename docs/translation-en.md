# English version: texts for proofreading

This file lists every text a visitor sees on the search page and in the PDF report, in Norwegian with a proposed English version. The admin page stays in Norwegian and is not included.

**How to proofread:** change the English column directly. Write `?` in front of a line to flag it for discussion. Section 0 has the decisions made before the code is written (decided 13 December 2026); the proposed option is marked in **bold**, and the last column has the decision.

**Implemented** in the English version at `/en`. One change from the decisions: class chips show the full heading cut to one line, with the full heading on hover and for screen readers, because headings up to 871 characters (class 9) do not fit in a chip. Menus, class suggestions, the application panel and the PDF show the full heading. The date in «Prices retrieved» is written out (12 December 2026).

Spelling is British English (colour, licence, organisation), as used by EUIPO and WIPO. `{name}`, `{n}` and similar are filled in by the code.

---

## 0. Decisions before implementation

| # | Question | Options | Decision |
|---|---|---|---|
| 0.1 | Name of the service in English | **Keep «Navnesøk» as the brand name, with the subtitle "name search"** · translate to "Name Search" | As proposed |
| 0.2 | Language switch label | **«English» on Norwegian pages, «Norsk» on English pages**, top right in the header · a globe icon with both | As proposed |
| 0.3 | Register names | **English name at first mention, then the short form**: "the Norwegian Industrial Property Office (Patentstyret)", "the Central Coordinating Register for Legal Entities (Enhetsregisteret)", "Brønnøysund Register Centre". After that: "Patentstyret", "Enhetsregisteret". · Use only the Norwegian names | As proposed (English name at first mention, then the short form) |
| 0.4 | Draft list of goods and services («Utkast til vare- og tjenestefortegnelse») and the terms from the official class list (the class headings themselves use WIPO's English text, see section 5) | **Stay in Norwegian.** The terms come from Patentstyret's Norwegian edition of the Nice list, and the application in Altinn is filed in Norwegian. The English page explains this in one line. · Fetch WIPO's English Nice list as well (more work, and the terms would then not match the Norwegian application) | As proposed |
| 0.5 | Class suggestions from an English description | Without the extended assessment, suggestions are found by matching words in the description against the Norwegian class list, so an English description finds few or no classes. **Proposal: on English pages, always use the extended assessment for class suggestions (it understands English), and tell the visitor to choose classes manually when it is unavailable.** · Add an English keyword list (more work) | As proposed |
| 0.6 | Check for descriptive words (distinctiveness) | The rule-based check knows Norwegian words only. **Proposal: keep it as is, and add a line on English pages that English descriptive words are only assessed in the extended assessment.** Patentstyret also refuses English descriptive words, so the extended assessment is told to check both languages. | As proposed |
| 0.7 | Data from the registers | **Shown as the register gives it** (owner, company type, industry, municipality). Only labels around it are translated. | As proposed |
| 0.8 | Assessment text and next steps written by the extended assessment | **Written in English on English pages** (an instruction to the assessment). | As proposed |
| 0.9 | Links to Patentstyret and Brreg | **Point to their English pages where these exist** (to be checked during implementation); otherwise the Norwegian page. | As proposed |
| 0.10 | Example name «Fjellbris» | **Keep it** (a Norwegian example fits a Norwegian register) · change to an English example | Keep «Fjellbris» |
| 0.11 | How to show WIPO's class headings in chips, menus and the class list, where the Norwegian pages use short labels | **The official heading cut after its first part (up to the first semicolon), with the full heading on hover and in the class suggestions**, e.g. "25 · Clothing, footwear, headwear" and "35 · Advertising" · always the full heading · class number only | **Full official heading** everywhere |

---

## 1. Page frame

| Where | Norwegian | English |
|---|---|---|
| Browser tab title | Navnesøk – sjekk varemerker, foretaksnavn og domener | Navnesøk – check trademarks, company names and domains |
| Description for search engines | Søk i Patentstyrets varemerkeregister, Enhetsregisteret og domeneregistrene samtidig, med vurdering av særpreg og forvekslingsfare. | Search the Norwegian trademark register, the register of companies and the domain registries at once, with an assessment of distinctiveness and likelihood of confusion. |
| Skip link | Hopp til hovedinnholdet | Skip to main content |
| Header menu (screen readers) | Hovednavigasjon | Main navigation |
| Header link | Om varemerker | About trademarks |
| Header link | Brønnøysundregistrene | Brønnøysund Register Centre |
| Header link | Norid | Norid |
| Language switch | English | Norsk |
| Footer | Data fra Patentstyret (NLOD 2.0), Brønnøysundregistrene (NLOD 2.0), Norid og IANA RDAP. Søket bruker MCP-servere mot hvert register. | Data from Patentstyret (NLOD 2.0), the Brønnøysund Register Centre (NLOD 2.0), Norid and IANA RDAP. The search uses an MCP server for each register. |

## 2. Search form

| Where | Norwegian | English |
|---|---|---|
| Heading | Er navnet ledig? | Is the name available? |
| Introduction | Søk i varemerkeregisteret, Enhetsregisteret og domeneregistrene samtidig. Vi ser etter stavevarianter og lydlike navn og vurderer både om navnet kan registreres og om det kolliderer med andres rettigheter. | Search the trademark register, the register of companies and the domain registries at once. We look for spelling variants and names that sound alike, and assess both whether the name can be registered and whether it clashes with other people's rights. |
| Search field (screen readers) | Navn du vil undersøke | Name to check |
| Search field placeholder | Navn, f.eks. {name} | Name, e.g. {name} |
| Button | Søk | Search |
| Button while busy | Søker … | Searching … |
| Button while finding classes | Finner klasser … | Finding classes … |
| Description label | Hva skal navnet brukes til? | What will the name be used for? |
| Description placeholder | F.eks. {description} | E.g. {description} |
| Example pairs | 25 navn med beskrivelse, ett tilfeldig par per besøk (`apps/web/lib/examples.ts`) | The same 25 names, with English descriptions |
| Button | Foreslå klasser | Suggest classes |
| Hint | Beskriv varene og tjenestene med vanlige ord. Klassene avgjør hvilke varemerker som faktisk er i konflikt. | Describe the goods and services in plain words. The classes decide which trademarks are actually in conflict. |
| Options panel | Kilder og vurdering | Sources and assessment |
| Group label | Kilder | Sources |
| Source option | Varemerker (Patentstyret) | Trademarks (Patentstyret) |
| Source option | Foretaksnavn (Enhetsregisteret) | Company names (Enhetsregisteret) |
| Source option | .no-domener (Norid) | .no domains (Norid) |
| Source option | Andre toppdomener (.com, .se, .eu …) | Other top-level domains (.com, .se, .eu …) |
| Option | Utvidet vurdering (varianter og helhetsvurdering) | Extended assessment (variants and overall assessment) |

## 3. How it works (shown before the first search)

| Where | Norwegian | English |
|---|---|---|
| Heading | Slik fungerer navnesøket | How the name search works |
| Step 1 heading | 1. Søk i alle registre | 1. Search every register |
| Step 1 text | Navnet slås opp i Patentstyrets varemerkeregister, Enhetsregisteret, Norid og andre domeneregistre samtidig. | The name is looked up in Patentstyret's trademark register, Enhetsregisteret, Norid and other domain registries at once. |
| Step 2 heading | 2. Vi finner det tekstsøk overser | 2. We find what a text search misses |
| Step 2 text | Stavevarianter, lydlike navn og deler av sammensatte ord søkes opp automatisk, slik at «Fjelbriz» også fanger «Fjellbris». | Spelling variants, names that sound alike and parts of compound words are searched automatically, so "Fjelbriz" also finds "Fjellbris". |
| Step 3 heading | 3. Vurdering av navnet | 3. Assessment of the name |
| Step 3 text | Du får en veiledende vurdering av om navnet har nok særpreg til å registreres, og om det kan forveksles med eldre varemerker og foretaksnavn, faktor for faktor. | You get guidance on whether the name is distinctive enough to be registered, and whether it could be confused with earlier trademarks and company names, factor by factor. |

## 4. Class suggestions

| Where | Norwegian | English |
|---|---|---|
| Confidence tag | Trengs | Needed |
| Confidence tag | Trengs trolig | Probably needed |
| Confidence tag | Avhenger av planene | Depends on your plans |
| Class line | Klasse {n} · {label} | Class {n} · {label} |
| Heading before extra classes | Vurder også: | Also consider: |
| Source line | Vurdert forslag ut fra {Nice list}. Patentstyret avgjør klassifiseringen. | Assessed suggestion based on {Nice list}. Patentstyret decides the classification. |
| Source line (rule-based) | Regelbasert forslag ut fra {Nice list}. Patentstyret avgjør klassifiseringen. | Rule-based suggestion based on {Nice list}. Patentstyret decides the classification. |
| Name of the Nice list | Nice-klassifikasjonen, trettende utgave (versjon 2026.01.01), norsk utgave | the Nice Classification, 13th edition (version 2026.01.01), Norwegian edition by Patentstyret; English class headings from WIPO |
| None found | Fant ingen klasser for beskrivelsen. Prøv å nevne konkrete varer eller tjenester. | No classes found for the description. Try naming specific goods or services. |
| Screen reader status | Fant forslag til {n} klasser. Klassene er listet under. | Found suggestions for {n} classes. They are listed below. |
| Screen reader status | Fant ingen klasser for beskrivelsen. | No classes found for the description. |
| Selected classes label | Valgte klasser: | Selected classes: |
| No classes | ingen (alle varemerker vurderes likt) | none (all trademarks are assessed the same way) |
| Remove chip (hover) | Fjern klassen | Remove the class |
| Remove chip (screen readers) | Fjern klasse {n}, {label} | Remove class {n}, {label} |
| Add menu | + Legg til klasse | + Add class |
| Draft heading | Utkast til vare- og tjenestefortegnelse | Draft list of goods and services |
| Draft line | Klasse {n}: {terms}. | Class {n}: {terms}. *(terms stay Norwegian, see 0.4)* |
| Button | Kopier / Kopiert | Copy / Copied |
| Draft hint | Betegnelsene er hentet fra den offisielle listen. Gå gjennom dem før du søker hos Patentstyret. | The terms are taken from the official list. Review them before you apply to Patentstyret. |
| Draft hint (English only, new) | – | The terms are in Norwegian because the application to Patentstyret is filed in Norwegian. |
| Rule-based reason | Du nevner salg: butikk- eller nettbutikkvirksomhet hører til klasse 35. | You mention selling: shop or online shop activity belongs in class 35. |
| Rule-based reason | Beslektet med klasse {n}: {reason}. | Related to class {n}: {reason}. |
| Rule-based reason | Ord i beskrivelsen finnes i klassen, for eksempel «{term}». | Words in the description appear in the class, for example "{term}". |
| Error | Beskriv kort hva navnet skal brukes til (minst noen få ord). | Briefly describe what the name will be used for (at least a few words). |
| Error | Klasseforslaget feilet. / Klasseforslaget feilet. Prøv igjen. | The class suggestion failed. / The class suggestion failed. Try again. |
| Quota notice | Dagens kvote for utvidede klasseforslag er brukt opp. Forslagene er regelbaserte. | Today's quota for extended class suggestions is used up. The suggestions are rule-based. |

## 5. Class names (official WIPO headings, not translated)

The English column is the official class heading from WIPO, copied word for word from the Nice Classification, 13th edition, version 2026 (in force 1 January 2026). Source: WIPO's download area, file `ncl-20260101-en-classification_texts-20250610.xml`, checked against WIPO's published MD5 checksums. These lines are not for proofreading; they are WIPO's text.

The Norwegian column is the short label used on the Norwegian pages today. WIPO has no short labels, so the English pages need a decision (0.11).

| Class | Norwegian short label (today) | Official WIPO heading (English) |
|---|---|---|
| 1 | Kjemikalier | Chemicals for use in industry, science and photography, as well as in agriculture, horticulture and forestry; unprocessed artificial resins, unprocessed plastics; fire extinguishing and fire prevention compositions; tempering and soldering preparations; substances for tanning animal skins and hides; adhesives for use in industry; compost, manures, fertilizers; biological preparations for use in industry and science. |
| 2 | Maling og fargestoffer | Paints, varnishes, lacquers; preservatives against rust and against deterioration of wood; colorants, dyes; inks for printing, marking and engraving; raw natural resins; metals in foil and powder form for use in painting, decorating, printing and art. |
| 3 | Kosmetikk og rengjøringsmidler | Non-medicated cosmetics and toiletry preparations; non-medicated dentifrices; perfumes; bleaching preparations and other substances for laundry use; cleaning, polishing and abrasive preparations. |
| 4 | Oljer, smøremidler og brensel | Industrial oils and greases, wax; lubricants; dust absorbing, wetting and binding compositions; fuels and illuminants; candles and wicks for lighting. |
| 5 | Legemidler og kosttilskudd | Pharmaceuticals, medical and veterinary preparations; sanitary preparations for medical purposes; dietetic food and substances adapted for medical or veterinary purposes, food for babies; dietary supplements for human beings and animals; adhesive plasters, materials for dressings; material for filling teeth, dental wax; disinfectants; preparations for destroying vermin; fungicides, herbicides. |
| 6 | Metaller og metallvarer | Common metals and their alloys, ores; metal materials for building and construction; transportable buildings of metal; non-electric cables and wires of common metal; small items of metal hardware; metal containers for storage or transport; safes. |
| 7 | Maskiner og motorer | Machines, machine tools, power-operated tools; motors and engines, except for land vehicles; machine coupling and transmission components, except for land vehicles; agricultural implements, other than hand-operated hand tools; incubators for eggs; automatic vending machines. |
| 8 | Håndverktøy og bestikk | Hand-operated hand tools and implements; cutlery; side arms, except firearms; razors. |
| 9 | Elektronikk og programvare | Scientific, research, navigation, surveying, photographic, cinematographic, audiovisual, optical, weighing, measuring, signalling, detecting, testing, inspecting, life-saving and teaching apparatus and instruments; apparatus and instruments for conducting, switching, transforming, accumulating, regulating or controlling the distribution or use of electricity; apparatus and instruments for recording, transmitting, reproducing or processing sound, images or data; recorded and downloadable multimedia files, computer software, blank digital or analogue recording and storage media; mechanisms for coin-operated apparatus; cash registers, calculating devices; computers and computer peripheral devices; diving suits, divers' masks, ear plugs for divers, nose clips for divers, gloves for divers, breathing apparatus for underwater swimming; fire-extinguishing apparatus. |
| 10 | Medisinsk utstyr | Surgical, medical, dental and veterinary apparatus and instruments; artificial limbs, eyes and teeth; spectacles, contact lenses and sunglasses; orthopaedic articles; suture materials; therapeutic and assistive devices adapted for persons with disabilities; massage apparatus; apparatus, devices and articles for nursing infants; sexual activity apparatus, devices and articles. |
| 11 | Belysning, oppvarming og ventilasjon | Apparatus and installations for lighting, heating, cooling, steam generating, cooking, drying, ventilating, water supply and sanitary purposes. |
| 12 | Kjøretøyer | Vehicles; apparatus for locomotion by land, air or water. |
| 13 | Skytevåpen og fyrverkeri | Firearms; ammunition and projectiles; explosives; fireworks. |
| 14 | Smykker og ur | Precious metals and their alloys; jewellery, precious and semi-precious stones; horological and chronometric instruments. |
| 15 | Musikkinstrumenter | Musical instruments; music stands and stands for musical instruments; conductors' batons. |
| 16 | Papir og trykksaker | Paper and cardboard; printed matter; bookbinding material; photographs; stationery and office requisites, except furniture; adhesives for stationery or household purposes; drawing materials and materials for artists; paintbrushes; instructional and teaching materials; plastic sheets, films and bags for wrapping and packaging; printers' type, printing blocks. |
| 17 | Gummi, plast og isolasjon | Unprocessed and semi-processed rubber, gutta-percha, gum, asbestos, mica and substitutes for all these materials; plastics and resins in extruded form for use in manufacture; packing, stopping and insulating materials; flexible pipes, tubes and hoses, not of metal. |
| 18 | Lær, vesker og bagasje | Leather and imitations of leather; animal skins and hides; luggage and carrying bags; umbrellas and parasols; walking sticks; whips, harness and saddlery; collars, leashes and clothing for animals. |
| 19 | Byggematerialer, ikke av metall | Materials, not of metal, for building and construction; rigid pipes, not of metal, for building; asphalt, pitch, tar and bitumen; transportable buildings, not of metal; monuments, not of metal. |
| 20 | Møbler og interiør | Furniture, mirrors, picture frames; containers, not of metal, for storage or transport; unworked or semi-worked bone, horn, whalebone or mother-of-pearl; shells; meerschaum; yellow amber. |
| 21 | Kjøkken- og husholdningsartikler | Household or kitchen utensils and containers; cookware and tableware, except forks, knives and spoons; combs and sponges; brushes, except paintbrushes; brush-making materials; articles for cleaning purposes; unworked or semi-worked glass, except building glass; glassware, porcelain and earthenware. |
| 22 | Tau, telt og seil | Ropes and string; nets; tents and tarpaulins; awnings of textile or synthetic materials; sails; sacks for the transport and storage of materials in bulk; padding, cushioning and stuffing materials, except of paper, cardboard, rubber or plastics; raw fibrous textile materials and substitutes therefor. |
| 23 | Garn og tråd | Yarns and threads for textile use. |
| 24 | Tekstiler og lintøy | Textiles and substitutes for textiles; household linen; curtains of textile or plastic. |
| 25 | Klær og fottøy | Clothing, footwear, headwear. |
| 26 | Sytilbehør og pynt | Lace and embroidery, and haberdashery ribbons and bows; buttons, hooks and eyes, pins and needles; artificial flowers; hair decorations; false hair. |
| 27 | Gulvbelegg og tapet | Carpets, rugs, mats and matting, linoleum and other materials for covering existing floors; wall hangings, not of textile. |
| 28 | Leker, spill og sportsutstyr | Games, toys and playthings; video game apparatus; gymnastic and sporting articles; decorations for Christmas trees. |
| 29 | Kjøtt, fisk, meieri og ferdigmat | Meat, fish, poultry and game; meat extracts for culinary purposes; preserved, frozen, dried and cooked fruits, vegetables and seaweeds; jellies, jams, compotes; eggs; milk, cheese, butter, yogurt and other milk products; oils and fats for food. |
| 30 | Kaffe, bakevarer og søtsaker | Coffee, tea, cocoa and substitutes therefor; rice, pasta and noodles; tapioca and sago; flour and preparations made from cereals; bread, pastries and confectionery; chocolate; ice cream, sorbets and other edible ices; sugar, honey, treacle; yeast, baking-powder; salt, seasonings, spices, preserved herbs; vinegar, sauces and other condiments; ice (frozen water). |
| 31 | Landbruksprodukter, planter og dyrefôr | Raw and unprocessed agricultural, aquacultural, horticultural and forestry products; raw and unprocessed grains and seeds; fresh fruits and vegetables, fresh herbs; natural plants and flowers; bulbs, seedlings and seeds for planting; live animals; foodstuffs and beverages for animals; malt. |
| 32 | Øl og alkoholfrie drikker | Beers; non-alcoholic beverages; mineral and aerated waters; fruit beverages and fruit juices; syrups and other preparations for making non-alcoholic beverages. |
| 33 | Alkoholholdige drikker | Alcoholic beverages, except beers; alcoholic preparations for making beverages. |
| 34 | Tobakk og e-sigaretter | Tobacco and tobacco substitutes; cigarettes and cigars; electronic cigarettes and oral vaporizers for smokers; smokers' articles; matches. |
| 35 | Reklame, forretningstjenester og handel | Advertising; business management, organization and administration; office functions. |
| 36 | Finans, forsikring og eiendom | Financial, monetary and banking services; insurance services; real estate services. |
| 37 | Bygg, reparasjon og installasjon | Construction services; installation and repair services; mining extraction, oil and gas drilling. |
| 38 | Telekommunikasjon | Telecommunications services. |
| 39 | Transport, lagring og reiser | Transport; packaging and storage of goods; travel arrangement. |
| 40 | Bearbeiding av materialer og trykk | Treatment of materials; recycling of waste and trash; air purification and treatment of water; printing services; food and drink preservation. |
| 41 | Utdanning, underholdning og sport | Education; providing of training; entertainment; sporting and cultural activities. |
| 42 | IT, programvare og forskning | Scientific and technological services and research and design relating thereto; industrial analysis, industrial research and industrial design services; quality control and authentication services; design and development of computer hardware and software. |
| 43 | Servering og overnatting | Services for providing food and drink; temporary accommodation. |
| 44 | Helse, skjønnhetspleie og landbrukstjenester | Medical services; veterinary services; hygienic and beauty care for human beings or animals; agriculture, aquaculture, horticulture and forestry services. |
| 45 | Juridiske, sikkerhets- og personlige tjenester | Legal services; security services for the physical protection of tangible property and individuals; dating services, online social networking services; funerary services; babysitting. |

## 6. Related classes (reasons shown in class suggestions)

| Classes | Norwegian | English |
|---|---|---|
| 3 + 5 | Kosmetikk og hygieniske eller medisinske preparater selges ofte i de samme kanalene | Cosmetics and hygienic or medical preparations are often sold through the same channels |
| 3 + 21 | Kosmetikk og kosmetiske redskaper | Cosmetics and cosmetic utensils |
| 3 + 44 | Kosmetikk og skjønnhetspleie | Cosmetics and beauty care |
| 5 + 10 | Legemidler og medisinsk utstyr | Pharmaceuticals and medical equipment |
| 5 + 29 | Kosttilskudd og næringsmidler | Dietary supplements and foodstuffs |
| 5 + 44 | Legemidler og medisinske tjenester | Pharmaceuticals and medical services |
| 6 + 37 | Byggematerialer av metall og byggevirksomhet | Metal building materials and construction |
| 7 + 8 | Maskiner og håndverktøy | Machines and hand tools |
| 7 + 37 | Maskiner og installasjon eller reparasjon av dem | Machines and their installation or repair |
| 8 + 21 | Bestikk og kjøkkenredskaper | Cutlery and kitchen utensils |
| 9 + 28 | Dataspill og spillapparater | Video games and gaming devices |
| 9 + 38 | Elektronikk og telekommunikasjon | Electronics and telecommunications |
| 9 + 41 | Digitalt innhold og underholdning eller undervisning | Digital content and entertainment or education |
| 9 + 42 | Programvare og IT-tjenester (for eksempel SaaS) | Software and IT services (for example SaaS) |
| 10 + 44 | Medisinsk utstyr og medisinske tjenester | Medical equipment and medical services |
| 11 + 37 | Varme-, VVS- og ventilasjonsutstyr og installasjon av det | Heating, plumbing and ventilation equipment and its installation |
| 12 + 37 | Kjøretøyer og reparasjon av dem | Vehicles and their repair |
| 12 + 39 | Kjøretøyer og transporttjenester | Vehicles and transport services |
| 14 + 18 | Smykker og vesker er motetilbehør som selges sammen | Jewellery and bags are fashion accessories sold together |
| 14 + 25 | Smykker, ur og klær selges ofte sammen | Jewellery, watches and clothing are often sold together |
| 16 + 41 | Trykksaker og undervisning eller underholdning | Printed matter and education or entertainment |
| 18 + 25 | Vesker og klær er motevarer som selges sammen | Bags and clothing are fashion goods sold together |
| 19 + 37 | Byggematerialer og byggevirksomhet | Building materials and construction |
| 20 + 21 | Møbler og husholdningsartikler (interiør) | Furniture and household articles (interiors) |
| 25 + 28 | Sportsklær og sportsutstyr | Sportswear and sporting goods |
| 28 + 41 | Leker og sportsutstyr og underholdning eller sport | Toys and sporting goods, and entertainment or sport |
| 29 + 30 | Næringsmidler | Foodstuffs |
| 29 + 31, 30 + 31 | Næringsmidler og råvarer | Foodstuffs and raw products |
| 29 + 43, 30 + 43 | Mat og servering | Food and food services |
| 30 + 32 | Drikkevarer (kaffe og te og andre drikker) | Drinks (coffee and tea and other drinks) |
| 31 + 44 | Planter og dyr og landbruks- eller veterinærtjenester | Plants and animals, and agricultural or veterinary services |
| 32 + 33 | Drikkevarer | Drinks |
| 32 + 43, 33 + 43 | Drikke og servering | Drinks and food and drink services |
| 38 + 42 | Telekommunikasjon og IT-tjenester | Telecommunications and IT services |
| 39 + 43 | Reiser og overnatting | Travel and accommodation |
| 41 + 43 | Arrangementer og servering | Events and catering |
| 35 + goods | Handel med varene (klasse 35) kan være likeartet med varene selv | Retail of the goods (class 35) can be similar to the goods themselves |

## 7. Search progress and messages

| Where | Norwegian | English |
|---|---|---|
| Progress (screen readers) | Fremdrift | Progress |
| Progress step | Søker i registrene | Searching the registers |
| Progress step | Behandler søkeresultater | Processing search results |
| Progress step | Ferdig | Done |
| Activity line | Behandler søkeresultatene … | Processing the search results … |
| Status | Søker i Patentstyret, Enhetsregisteret og domeneregistrene … | Searching Patentstyret, Enhetsregisteret and the domain registries … |
| Status | Søker etter varianter og vurderer treffene … | Searching for variants and assessing the results … |
| Activity | Søker i varemerkeregisteret: «{x}» | Searching the trademark register: "{x}" |
| Activity | Søker i Enhetsregisteret: «{x}» | Searching Enhetsregisteret: "{x}" |
| Activity | Henter foretak: «{x}» | Fetching company: "{x}" |
| Activity | Sjekker .no-domener: «{x}» | Checking .no domains: "{x}" |
| Activity | Sjekker andre toppdomener: «{x}» | Checking other top-level domains: "{x}" |
| Activity | Sjekker særpreg: «{x}» | Checking distinctiveness: "{x}" |
| Activity | Slår opp klasse: «{x}» | Looking up class: "{x}" |
| Activity | Søker i varer og tjenester: «{x}» | Searching goods and services: "{x}" |
| Activity (unknown tool) | Kaller {tool} | Calling {tool} |
| Screen reader | Søker i registrene … | Searching the registers … |
| Screen reader | Vurderer treffene … | Assessing the results … |
| Screen reader | Søket er ferdig. Samlet vurdering: {risk}. {n} treff i varemerker og foretak. | The search is complete. Overall assessment: {risk}. {n} results in trademarks and companies. |
| Error | Søket feilet. | The search failed. |
| Error | Søket feilet ({code}) | The search failed ({code}) |
| Error | Søket feilet uventet. Prøv igjen. | The search failed unexpectedly. Try again. |
| Error | Den utvidede vurderingen er ikke tilgjengelig. Viser regelbasert vurdering. | The extended assessment is not available. Showing the rule-based assessment. |
| Error | Dagens kvote for utvidede vurderinger er brukt opp. Viser regelbasert vurdering. | Today's quota for extended assessments is used up. Showing the rule-based assessment. |
| Error | Du har brukt opp dagens utvidede vurderinger. Viser regelbasert vurdering. | You have used up today's extended assessments. Showing the rule-based assessment. |
| Error | For mange søk på kort tid. Vent litt og prøv igjen. | Too many searches in a short time. Wait a moment and try again. |
| Error | For mange forespørsler på kort tid. Vent litt og prøv igjen. | Too many requests in a short time. Wait a moment and try again. |
| Error | Forespørselen er for stor. | The request is too large. |
| Error | Ugyldig forespørsel | Invalid request |

## 8. Notices about automatically chosen classes

| Where | Norwegian | English |
|---|---|---|
| Failed | Klasser kunne ikke foreslås ut fra beskrivelsen. Søket er gjort uten klasser. | Classes could not be suggested from the description. The search was run without classes. |
| None found | Beskrivelsen ga ingen klare klasser. Søket er gjort uten klasser. Velg klasser under «Hva skal navnet brukes til?» for en sikrere vurdering. | The description did not point to any clear classes. The search was run without classes. Choose classes under "What will the name be used for?" for a more reliable assessment. |
| Chosen | {Klasse / Klassene} {list} er valgt automatisk ut fra beskrivelsen. Klassene kan endres under «Hva skal navnet brukes til?» eller i listen «Alle treff». | {Class / Classes} {list} {was / were} chosen automatically from the description. You can change them under "What will the name be used for?" or in the "All results" list. |

## 9. Overall assessment

| Where | Norwegian | English |
|---|---|---|
| Heading | Samlet vurdering | Overall assessment |
| While waiting | Vurderer … | Assessing … |
| Variants line | Varianter vi søkte på: | Variants we searched for: |
| While assessing | Søker etter stavevarianter og lydlike navn og vurderer treffene. Treffene fra første søk vises nedenfor. | Searching for spelling variants and names that sound alike, and assessing the results. Results from the first search are shown below. |
| Rule-based | Vurderingen er regelbasert: den bygger på hvor likt navnet er registrerte varemerker og foretaksnavn, klassene og bransjene, og om rettighetene fortsatt er aktive. | The assessment is rule-based: it looks at how similar the name is to registered trademarks and company names, the classes and industries, and whether the rights are still active. |
| Before results | Søker i registrene … | Searching the registers … |
| Part A heading | Kan navnet registreres? | Can the name be registered? |
| Part A tag | Godt særpreg | Distinctive |
| Part A while waiting | Vurderer særpreg … | Assessing distinctiveness … |
| Part B heading | Kolliderer det med eldre rettigheter? | Does it clash with earlier rights? |
| Part B with classes | Varemerker er vurdert mot klasse {list}, foretak mot bransjen. Se de viktigste treffene nedenfor. | Trademarks were assessed against class {list}, companies against their industry. See the most important results below. |
| Part B without classes | Ingen klasser valgt: alle varemerker er vurdert som om de gjaldt de samme varene. Velg klasser for en sikrere vurdering. Se de viktigste treffene nedenfor. | No classes chosen: all trademarks were assessed as if they covered the same goods. Choose classes for a more reliable assessment. See the most important results below. |

### Risk levels

| Norwegian | English |
|---|---|
| Høy risiko | High risk |
| Middels risiko | Medium risk |
| Lav risiko | Low risk |
| Ingen kjente hindringer | No known obstacles |

### Distinctiveness findings (rule-based)

| Where | Norwegian | English |
|---|---|---|
| Issue | Beskrivende | Descriptive |
| Issue | Rosende | Laudatory |
| Issue | Generelt | Generic |
| Issue | Geografisk | Geographical |
| Issue | For kort | Too short |
| Issue | Kan villede | Potentially misleading |
| Issue | Annet | Other |
| Finding | Én eller to bokstaver har normalt for lite særpreg alene. | One or two letters are normally not distinctive enough on their own. |
| Finding | Bare tall har normalt for lite særpreg alene. | Numbers alone are normally not distinctive enough. |
| Finding | Rosende ord som andre også må kunne bruke om sine varer. | A laudatory word that others must also be free to use about their goods. |
| Finding | Kan oppfattes som angivelse av geografisk opprinnelse. | May be seen as an indication of geographical origin. |
| Finding | Generelt ord for virksomhet eller selskap, uten særpreg. | A generic word for a business or company, not distinctive. |
| Finding | Beskriver varene eller tjenestene, jf. «{term}». | Describes the goods or services, cf. "{term}". |
| Finding | Del av «{word}» som beskriver varene eller tjenestene, jf. «{term}». | Part of "{word}" that describes the goods or services, cf. "{term}". |
| Finding | Del av «{word}» uten særpreg ({rosende / geografisk / generelt} ord). | Part of "{word}" that is not distinctive (a {laudatory / geographical / generic} word). |
| Summary, high | Navnet ser ut til å mangle særpreg {for klasse {list} / uten valgte klasser}: det består bare av ord som beskriver, roser eller er generelle. Slike navn blir normalt nektet registrert. | The name appears to lack distinctiveness {for class {list} / without chosen classes}: it consists only of words that describe, praise or are generic. Such names are normally refused registration. |
| Summary, medium | Deler av navnet har svakt særpreg ({words}). Andre kan fortsatt bruke disse ordene; vernet vil i praksis ligge i de andre delene av navnet og i helheten. | Parts of the name have weak distinctiveness ({words}). Others remain free to use these words; in practice, protection will lie in the other parts of the name and in the name as a whole. |
| Summary, low with classes | Fant ingen ord i navnet som beskriver varene eller tjenestene for klasse {list}, eller som er rosende eller generelle. | Found no words in the name that describe the goods or services in class {list}, or that are laudatory or generic. |
| Summary, low without classes | Fant ingen rosende eller generelle ord. Velg klasser for å sjekke om navnet beskriver varene eller tjenestene. | Found no laudatory or generic words. Choose classes to check whether the name describes the goods or services. |
| New line (English only, see 0.6) | – | The rule-based check knows Norwegian words only. English descriptive words are assessed in the extended assessment. |

### Source status

| Where | Norwegian | English |
|---|---|---|
| Label (screen readers) | Kildestatus | Source status |
| Status | {source}: svarte | {source}: responded |
| Status | {source}: svarte, flere treff finnes | {source}: responded, more results exist |
| Status | {source}: ikke tilgjengelig | {source}: unavailable |
| Notice | {source} svarte ikke: {error} | {source} did not respond: {error} |
| Source name | RDAP | RDAP |
| Note | Viser {n} av {total} foretak fra Enhetsregisteret, de mest relevante først. | Showing {n} of {total} companies from Enhetsregisteret, most relevant first. |
| Note | Viser de første {n} treffene fra Patentstyret. Registeret har flere. | Showing the first {n} results from Patentstyret. The register has more. |
| Note | Ikke alle sider fra Patentstyret kunne hentes ({error}). Treff kan mangle. | Not all pages from Patentstyret could be fetched ({error}). Results may be missing. |
| Error | Ingen gyldige .no-domenenavn | No valid .no domain names |
| Error | Ugyldig domenenavn | Invalid domain name |
| Domain note | Registeret begrenser antall oppslag (rate limit). Prøv igjen om litt. | The registry limits the number of lookups (rate limit). Try again shortly. |
| Domain note | RDAP svarte {code} | RDAP responded {code} |
| Domain note | Kunne ikke avgjøre: toppdomenet har ikke RDAP, og DNS er ikke tilgjengelig fra serveren. | Could not determine: the top-level domain has no RDAP, and DNS is not available from the server. |
| Domain note | Ingen DNS-oppføring. Trolig ledig, men bekreft hos en registrar. | No DNS record. Probably available, but confirm with a registrar. |
| Domain note | DNS-oppslag feilet ({code}) | DNS lookup failed ({code}) |

### Report and link buttons

| Where | Norwegian | English |
|---|---|---|
| Button | Last ned rapport (PDF) | Download report (PDF) |
| Button while busy | Lager rapport … | Creating report … |
| Button | Kopier lenke til søket | Copy link to this search |
| Confirmation | Lenken er kopiert. | Link copied. |
| Failure | Kunne ikke kopiere. Kopier adressen fra adressefeltet. | Could not copy. Copy the address from the address bar. |
| Error | Rapporten feilet. / Rapporten feilet ({code}) | The report failed. / The report failed ({code}) |
| Error | Rapporten kunne ikke lages. Prøv igjen. | The report could not be created. Try again. |
| Error | Rapporten kunne ikke lages: ugyldige data i «{field}». | The report could not be created: invalid data in "{field}". |
| Error | Rapportdataene er for store. | The report data is too large. |

### Unwanted meanings in other languages (language check)

Added after the English version was built. The AI writes the summary and the meanings in the page's language.

| Where | Norwegian | English |
|---|---|---|
| Heading | Betyr navnet noe uheldig på andre språk? | Does the name have unwanted meanings in other languages? |
| Rating | Høy risiko / Middels risiko / Lav risiko / Ingen funn | High risk / Medium risk / Low risk / Nothing found |
| Category | Vulgært / Støtende / Slang eller uttrykk / Negativ assosiasjon / Uheldig eller tabu | Vulgar / Offensive / Slang or idiom / Negative association / Unlucky or taboo |
| Confidence | sikkert / trolig / usikkert | certain / likely / uncertain |
| Checking | Sjekker betydninger på 15 språk … | Checking meanings in 15 languages … |
| Failed | Språksjekken kunne ikke fullføres. Resten av vurderingen gjelder som vanlig. | The language check could not be completed. The rest of the assessment applies as usual. |
| Without AI | Språksjekken krever den utvidede vurderingen og er ikke gjort. | The language check needs the extended assessment and has not been done. |
| Not run | Språksjekken ble ikke kjørt for dette søket. Søk på nytt for å få den med. | The language check was not run for this search. Search again to include it. |
| What was checked | Sjekket på {språk}: banning og støtende ord, slang og uttrykk, negative assosiasjoner og uheldige tall eller tabuer. | Checked in {languages}: swear words and offensive terms, slang and idioms, negative associations, and unlucky numbers or taboos. |
| Caveat | Sjekken bygger på KI-ens kunnskap om språkene, ikke på en ordbok, og kan både overse og feiltolke betydninger. Sjekk viktige markeder med noen som har språket som morsmål. | The check is based on the AI's knowledge of the languages, not on a dictionary, and can both miss and misread meanings. Check important markets with a native speaker. |
| PDF heading | C. Uheldige betydninger på andre språk | C. Unwanted meanings in other languages |
| PDF conclusion | Uheldige betydninger på andre språk (omdømme, teller ikke i samlet risiko) | Unwanted meanings in other languages (reputation, not part of the overall risk) |

## 10. Most important results and result cards

| Where | Norwegian | English |
|---|---|---|
| Heading | Viktigste treff | Most important results |
| Subtitle (extended) | Valgt og begrunnet i vurderingen, sortert etter risiko. | Selected and explained in the assessment, sorted by risk. |
| Subtitle (rule-based) | Sortert etter risiko og likhet. | Sorted by risk and similarity. |
| None | Ingen treff som ser ut til å være i konflikt med navnet. | No results appear to conflict with the name. |
| Waiting | Venter på treff … | Waiting for results … |
| Card tag | Varemerke | Trademark |
| Card tag | Foretak / Underenhet | Company / Sub-entity |
| Card tag | Domene | Domain |
| Card tag | Fra variantsøk | From variant search |
| Card tag | Samme klasse / Beslektet klasse / Svakt beslektet klasse / Andre klasser / Klasse ikke vurdert | Same class / Related class / Weakly related class / Other classes / Class not assessed |
| Card tag | Samme bransje / Beslektet bransje / Annen bransje | Same industry / Related industry / Other industry |
| Fact | Status: {status} | Status: {status} |
| Fact | Klasse {list} | Class {list} |
| Fact | Innehaver: {owner} | Owner: {owner} |
| Fact | Søknadsnr. {n} | Application no. {n} |
| Fact | Org.nr. {n} | Org. no. {n} |
| Link | Se saken hos Patentstyret | View the case at Patentstyret |
| Link | Hør lydmerket hos Patentstyret | Listen to the sound mark at Patentstyret |
| Link | Se i Brønnøysundregistrene | View in the Brønnøysund Register Centre |
| Image text | Merkebilde for {name} | Mark image for {name} |
| Factors (screen readers) | Forvekslingsvurdering | Likelihood of confusion |
| Factor | Skrift | Visual |
| Factor | Lyd | Aural |
| Factor | Betydning | Conceptual |
| Factor | Varer og tjenester | Goods and services |
| Factor | Det eldre merket | Earlier mark |

### Mark types

| Norwegian | English |
|---|---|
| Ordmerke | Word mark |
| Figurmerke | Figurative mark |
| Kombinert merke | Combined mark |
| Formmerke | Shape mark |
| Fargemerke | Colour mark |
| Lydmerke | Sound mark |
| Posisjonsmerke | Position mark |
| Mønstermerke | Pattern mark |
| Bevegelsesmerke | Motion mark |
| Multimediemerke | Multimedia mark |
| Hologrammerke | Hologram mark |
| Annen merketype | Other mark type |

### Trademark status

| Norwegian | English |
|---|---|
| Registrert | Registered |
| Under behandling | Pending |
| Søknad levert | Filed |
| Behandlet | Examined |
| Kunngjort | Published |
| Innsigelse | Opposed |
| Avsluttet | Ended |
| Utløpt | Expired |
| Avslått | Refused |
| Trukket | Withdrawn |
| Slettet | Cancelled |
| Oppgitt | Surrendered |
| Bortfalt | Lapsed |

Company status comes from Enhetsregisteret (aktiv, konkurs, under avvikling, slettet). Proposal: Active, Bankrupt, Being wound up, Deleted.

### How similar the names are

| Norwegian | English |
|---|---|
| Identisk | Identical |
| Lyder likt | Sounds alike |
| Ligner | Similar |
| Inneholder navnet | Contains the name |
| Ulikt | Different |
| Identisk navn | Identical name |
| Uttales likt | Pronounced the same |
| 1 bokstav forskjell / {n} bokstaver forskjell | 1 letter different / {n} letters different |
| Ligner i lyd | Sounds similar |
| Inneholder det søkte navnet | Contains the searched name |
| Er en del av det søkte navnet | Is part of the searched name |
| Inneholder samme bokstavrekke | Contains the same sequence of letters |
| Ulikt navn | Different name |
| Ingen sammenlignbar tekst | No comparable text |
| Bare felles ord uten særpreg | Only common words without distinctiveness |
| Felles ord uten særpreg teller lite; resten av navnet er ulikt | Common words without distinctiveness count for little; the rest of the name is different |

### Factor levels

| Norwegian | English |
|---|---|
| identisk / høy / middels / lav / ingen / ikke vurdert | identical / high / medium / low / none / not assessed |
| Goods: identiske / like / svakt like / ulike / ukjent | identical / similar / slightly similar / dissimilar / unknown |
| Earlier mark: sterkt (vid beskyttelse) / normalt / svakt (smal beskyttelse) / ukjent | strong (broad protection) / normal / weak (narrow protection) / unknown |

### Notes on a trademark

| Norwegian | English |
|---|---|
| Søknad under behandling. Den gir en eldre rett fra søknadsdatoen hvis den blir registrert. | Application pending. If registered, it gives an earlier right from the filing date. |
| Nylig registrert: innsigelsesfristen (3 måneder) kan fortsatt løpe. | Recently registered: the opposition period (3 months) may still be running. |
| Registrert for over fem år siden. Er merket ikke brukt for disse varene, kan det kreves slettet for manglende bruk. | Registered more than five years ago. If the mark has not been used for these goods, its cancellation can be requested for non-use. |
| Registreringen utløp {date}. Den kan fornyes i en kort periode etter utløp. | The registration expired on {date}. It can be renewed for a short period after expiry. |
| Utløper {date} hvis den ikke fornyes. | Expires on {date} unless renewed. |
| Internasjonal registrering med virkning i Norge. | International registration with effect in Norway. |
| Lydmerke: vernet gjelder lyden. Det kan kollidere med navnet hvis lyden inneholder navnet, sagt eller sunget. Lytt til merket hos Patentstyret. | Sound mark: protection covers the sound. It can clash with the name if the sound contains the name, spoken or sung. Listen to the mark at Patentstyret. |
| Registrert på grunnlag av innarbeidelse: merket var i utgangspunktet beskrivende. | Registered on the basis of acquired distinctiveness: the mark was originally descriptive. |

## 11. Domains

| Where | Norwegian | English |
|---|---|---|
| Heading | Domener | Domains |
| Subtitle | .no sjekkes hos Norid, andre toppdomener via RDAP. | .no is checked with Norid, other top-level domains via RDAP. |
| Waiting | Venter på domenesjekk … | Waiting for the domain check … |
| Status | Ledig / Opptatt / Ukjent | Available / Taken / Unknown |
| Screen readers | , registrar {name} | , registrar {name} |

## 12. All results

| Where | Norwegian | English |
|---|---|---|
| Heading | Alle treff | All results |
| Subtitle | Treff fra både første søk og variantsøkene, gruppert etter klasse og status. | Results from both the first search and the variant searches, grouped by class and status. |
| Tab | Varemerker ({n}) | Trademarks ({n}) |
| Tab | Foretaksnavn ({n}) | Company names ({n}) |
| Tabs (screen readers) | Treff per register | Results by register |
| Class label (trademarks) | Klasser i listen: | Classes in the list: |
| Class label (companies) | Bransjer vurdert mot klasse: | Industries assessed against class: |
| No classes | ingen (legg til klasser for å skille ut de relevante treffene) | none (add classes to separate out the relevant results) |
| Remove chip (hover) | Fjern klassen fra listen | Remove the class from the list |
| Remove chip (screen readers) | Fjern klasse {n}, {label}, fra listen | Remove class {n}, {label}, from the list |
| Add menu (screen readers) | Legg til klasse i listen | Add class to the list |
| Button | Tilbake til klassene i søket | Back to the classes in the search |
| Notice | Listen er sortert etter {klasse {list} / ingen klasser}, og risikoen i listen er vurdert på nytt etter reglene. Den samlede vurderingen og «Viktigste treff» gjelder fortsatt søket {med klasse {list} / uten klasser}. | The list is sorted by {class {list} / no classes}, and the risk in the list has been reassessed using the rules. The overall assessment and "Most important results" still apply to the search {with class {list} / without classes}. |
| Button | Søk på nytt med {klasse {list}} | Search again with {class {list}} |
| Filter | Bare aktive | Active only |
| Filter | Skjul navn som er helt ulike | Hide completely different names |
| None | Ingen treff med disse filtrene. | No results with these filters. |
| Group (trademarks) | Aktive i samme klasse | Active in the same class |
| Group | Aktive i beslektet klasse | Active in a related class |
| Group | Aktive uten klasseopplysninger | Active without class information |
| Group | Aktive | Active |
| Group | Aktive i andre klasser | Active in other classes |
| Group | Ikke aktive | Not active |
| Group (companies) | Aktive i samme bransje | Active in the same industry |
| Group | Aktive i beslektet bransje | Active in a related industry |
| Group | Aktive med ukjent bransje | Active, industry unknown |
| Group | Aktive i andre bransjer | Active in other industries |
| Group | Ikke aktive (slettet, konkurs eller under avvikling) | Not active (deleted, bankrupt or being wound up) |
| Collapsed hint (companies) | Foretak i andre bransjer er sjelden et hinder for et varemerke, men et identisk foretaksnavn kan likevel hindre registrering av foretaket. | Companies in other industries are rarely an obstacle to a trademark, but an identical company name can still prevent the company from being registered. |
| Collapsed hint (trademarks) | Vises fordi et kjent merke kan være vernet også utenfor sine klasser, og fordi klassene bare er en grov inndeling: om varene ligner, avgjøres av varene selv. | Shown because a well-known mark can be protected outside its own classes, and because classes are only a rough grouping: whether goods are similar depends on the goods themselves. |

## 13. Next steps, Nordic countries and applying

| Where | Norwegian | English |
|---|---|---|
| Heading | Neste steg | Next steps |
| Heading | Skal navnet brukes i Sverige, Danmark eller Finland? | Will the name be used in Sweden, Denmark or Finland? |
| Text | Navnesøket sjekker bare norske registre. Varemerker i Sverige, Danmark og Finland, og EU-varemerker, som gjelder i disse landene, er **ikke sjekket**. Kopier navnet og søk selv i registrene under. | This search only checks Norwegian registers. Trademarks in Sweden, Denmark and Finland, and EU trademarks, which apply in those countries, have **not been checked**. Copy the name and search the registers below yourself. |
| Button | Kopier navnet / Kopiert | Copy the name / Copied |
| Region | Sverige / Danmark / Finland / EU / Flere land | Sweden / Denmark / Finland / EU / Several countries |
| Note (SE) | Svenske varemerker og internasjonale registreringer som gjelder i Sverige. | Swedish trademarks and international registrations that apply in Sweden. |
| Note (DK) | Danske varemerker og internasjonale registreringer som gjelder i Danmark. | Danish trademarks and international registrations that apply in Denmark. |
| Note (FI) | Finske varemerker og internasjonale registreringer som gjelder i Finland. Bare grunnopplysninger. | Finnish trademarks and international registrations that apply in Finland. Basic information only. |
| Note (EU) | EU-varemerker. De gjelder i Sverige, Danmark og Finland, men ikke i Norge. | EU trademarks. They apply in Sweden, Denmark and Finland, but not in Norway. |
| Note (TMview) | Søk i mange registre samtidig, blant annet de nordiske og EU. Velg kontorene SE, DK, FI og EM. | Search many registers at once, including the Nordic ones and the EU. Choose the offices SE, DK, FI and EM. |
| Heading | Klar til å søke? | Ready to apply? |
| Text | Søknaden sendes til Patentstyret i Altinn. Skjemaet krever innlogging og kan ikke fylles ut herfra, men alt under kan kopieres rett inn. | The application is sent to Patentstyret through Altinn. The form requires login and cannot be filled in from here, but everything below can be copied straight in. |
| Text (English only, new) | – | The Altinn form is in Norwegian. |
| Warning, high | Søket fant høy risiko. Vurder navnet på nytt eller få råd før du betaler søknadsgebyret. | The search found a high risk. Reconsider the name or get advice before you pay the application fee. |
| Warning, medium | Søket fant middels risiko. Se gjennom treffene over før du søker. | The search found a medium risk. Review the results above before you apply. |
| Field | Merketekst | Mark text |
| Field | Klasser og varer/tjenester | Classes and goods/services |
| No classes | Ingen klasser valgt. Velg klasser over og søk på nytt, eller velg dem i søknaden. | No classes chosen. Choose classes above and search again, or choose them in the application. |
| No terms | Ingen betegnelser foreslått. Velg varer og tjenester i søknaden. | No terms suggested. Choose goods and services in the application. |
| Field | Søknadsgebyr | Application fee |
| Fee | {total} ({base} med én klasse + {n} × {extra}). / {total} med én klasse. | {total} ({base} with one class + {n} × {extra}). / {total} with one class. |
| Fee source | Priser hentet {date}. | Prices retrieved {date}. |
| Currency format | kr 3 800 | NOK 3,800 |
| Button | Kopier / Kopier alt / Kopiert | Copy / Copy all / Copied |
| Button | Gå til søknadsskjemaet | Go to the application form |
| Button | Slik forbereder du søknaden | How to prepare your application |
| Copied text | Merketekst (ordmerke): {name} / Klasser: {list} / Varer og tjenester: / Klasse {n}: … / (velg varer og tjenester i søknaden) | **Stays in Norwegian**: it is pasted into the Norwegian form (see 0.4). |

## 14. Disclaimer

Shown under the search form (before a search), next to the overall assessment, at the bottom of the results and in the PDF. The link goes to the application form in Altinn.

| Where | Norwegian | English |
|---|---|---|
| With the extended assessment | **Vurderingen er laget automatisk med kunstig intelligens (KI).** Den er bare veiledende og ikke bindende. For en gyldig vurdering, ta kontakt med en profesjonell rådgiver, for eksempel en varemerkefullmektig, eller send en søknad om registrering til Patentstyret. | **This assessment was made automatically using artificial intelligence (AI).** It is for guidance only and is not binding. For a valid assessment, contact a professional adviser, such as a trademark attorney, or file an application for registration with Patentstyret. |
| Rule-based only | **Vurderingen er laget automatisk ut fra faste regler.** (rest as above) | **This assessment was made automatically using fixed rules.** (rest as above) |
| Front page, extended assessment chosen | **Vurderingen lages automatisk med kunstig intelligens (KI).** (rest as above) | **The assessment is made automatically using artificial intelligence (AI).** (rest as above) |
| Front page, extended assessment off | **Vurderingen lages automatisk ut fra faste regler.** (rest as above) | **The assessment is made automatically using fixed rules.** (rest as above) |
| Link text | send en søknad om registrering til Patentstyret | file an application for registration with Patentstyret |
| Bottom of the results, after the disclaimer | Varemerkerett kan også oppstå ved innarbeidelse uten registrering. EU-varemerker gjelder ikke i Norge, men internasjonale registreringer som utpeker Norge, gjør det og er med i søket. | Trademark rights can also arise through use without registration. EU trademarks do not apply in Norway, but international registrations designating Norway do, and they are included in the search. |
| Søket tok {s} s. | The search took {s} s. |
| Resultatet er hentet fra et nylig identisk søk. | The result comes from a recent identical search. |

## 15. PDF report

| Where | Norwegian | English |
|---|---|---|
| File title | Navnesøk: {name} | Navnesøk: {name} |
| File subject | Rapport fra navnesøk mot varemerker, foretaksnavn og domener | Name search report on trademarks, company names and domains |
| Page footer | Navnesøk for «{name}», laget {date}. Automatisk vurdering, bare veiledende og ikke bindende. / Side {n} | Name search for "{name}", created {date}. Automated assessment, for guidance only and not binding. / Page {n} |
| Under the conclusion | (the disclaimer from section 14) / Søknadsskjema: {url} | (the disclaimer from section 14) / Application form: {url} |
| Top line | Navnesøk – rapport | Navnesøk – report |
| Field | Laget | Created |
| Field | Søket gjort | Search run |
| Field | Klasser / ingen valgt | Classes / none chosen |
| Field | Bruk | Intended use |
| Field | Vurdering | Assessment |
| Value | Utvidet vurdering og regelbasert analyse / Regelbasert analyse | Extended assessment and rule-based analysis / Rule-based analysis |
| Heading | Konklusjon | Conclusion |
| Field | Kan navnet registreres (absolutte hindre) | Can the name be registered (absolute grounds) |
| Field | Konflikt med eldre rettigheter (relative hindre) | Conflict with earlier rights (relative grounds) |
| Warning | {sources} hadde flere treff enn søket hentet. Treff kan mangle. | {sources} had more results than the search fetched. Results may be missing. |
| Warning | Svarte ikke: {sources}. Treff derfra mangler, og vurderingen er ufullstendig. | Did not respond: {sources}. Results from there are missing, and the assessment is incomplete. |
| Prefix | Merk: {error} | Note: {error} |
| Heading | A. Kan navnet registreres? | A. Can the name be registered? |
| Text | Ingen funn. | No findings. |
| Text | Ingen klasser er valgt, så beskrivende ord er ikke sjekket mot varene og tjenestene. | No classes were chosen, so descriptive words were not checked against the goods and services. |
| Heading | B. Konflikt med eldre rettigheter | B. Conflict with earlier rights |
| Field | Varianter søkt | Variants searched |
| Subheading | Varemerker ({n}) | Trademarks ({n}) |
| Text | Patentstyret svarte ikke på alle søk, så varemerker kan mangle. | Patentstyret did not respond to every search, so trademarks may be missing. |
| Text | Ingen varemerker med risiko ble funnet. | No trademarks with a risk were found. |
| Hit line | reg.nr. {n} · søknadsnr. {n} · eier: {owner} · klasse {list} · internasjonal registrering | reg. no. {n} · application no. {n} · owner: {owner} · class {list} · international registration |
| Factor line | Skrift {x} · lyd {x} · betydning {x} · varer/tjenester {x} · eldre merke {x} | Visual {x} · aural {x} · conceptual {x} · goods/services {x} · earlier mark {x} |
| More | … og {n} til. | … and {n} more. |
| Subheading | Foretaksnavn ({n}) | Company names ({n}) |
| Text | Enhetsregisteret svarte ikke på alle søk, så foretaksnavn kan mangle. | Enhetsregisteret did not respond to every search, so company names may be missing. |
| Text | Ingen foretaksnavn med risiko ble funnet. | No company names with a risk were found. |
| Hit line | org.nr. {n} · bransje: {relation} | org. no. {n} · industry: {relation} |
| Heading | Domener | Domains |
| Field | Ledig / Opptatt / Ukjent | Available / Taken / Unknown |
| Text | Et opptatt domene hindrer ikke registrering av varemerket, men kan være et praktisk problem. | A taken domain does not prevent registration of the trademark, but can be a practical problem. |
| Heading | Neste steg | Next steps |
| Heading | Ikke sjekket: Sverige, Danmark, Finland og EU | Not checked: Sweden, Denmark, Finland and the EU |
| Text | Søket gjelder bare norske registre. Skal navnet brukes i Sverige, Danmark eller Finland, må varemerkene der og EU-varemerker (som gjelder i disse landene, men ikke i Norge) sjekkes i registrene under. | The search covers Norwegian registers only. If the name will be used in Sweden, Denmark or Finland, the trademarks there and EU trademarks (which apply in those countries but not in Norway) must be checked in the registers below. |
| Heading | Klar til å søke? | Ready to apply? |
| Field | Merketekst (ordmerke) | Mark text (word mark) |
| Field | Søknadsgebyr / priser hentet {date} | Application fee / prices retrieved {date} |
| Links | Søknadsskjema (Altinn) / Forbered søknaden | Application form (Altinn) / Prepare the application |
| Heading | Om rapporten | About this report |
| Text | (the disclaimer and the bottom text from section 14) | (section 14) |
| Text | Kilder: Patentstyrets varemerkeregister, Enhetsregisteret (Brønnøysundregistrene), Norid og RDAP for andre toppdomener. Registrene kan endre seg etter at søket ble gjort. | Sources: Patentstyret's trademark register, Enhetsregisteret (Brønnøysund Register Centre), Norid and RDAP for other top-level domains. The registers may change after the search was run. |
| File name | navnesok-{name}.pdf | navnesok-{name}-en.pdf |
| Dates | 13.12.2026 | 13 December 2026 |

---

## 16. Terms used throughout

For consistency, the same English term is used everywhere for each legal concept:

| Norwegian | English |
|---|---|
| særpreg | distinctiveness / distinctive |
| forvekslingsfare | likelihood of confusion |
| absolutte registreringshindre | absolute grounds for refusal |
| relative registreringshindre | relative grounds for refusal |
| eldre rettigheter | earlier rights |
| innsigelse / innsigelsesfrist | opposition / opposition period |
| innarbeidelse | acquired distinctiveness (registration) / use without registration (rights) |
| varefortegnelse | list of goods and services |
| klasse (Nice) | class (Nice) |
| innehaver | owner |
| foretaksnavn | company name |
| treff | result(s) |
| utvidet vurdering | extended assessment |
| regelbasert vurdering | rule-based assessment |
| forundersøkelse | clearance search |
