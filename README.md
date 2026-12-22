# Navnesøk (MCP + AI)

A replacement for navnesok.no. It checks a proposed name against the **Patentstyret trademark register**, **Enhetsregisteret** (Brønnøysundregistrene), **Norid (.no)** and **other top-level domains** in one search. AI then searches spelling and sound-alike variants and assesses, factor by factor, whether the name can be registered and whether it clashes with earlier rights.

The engine reaches each register through its own **MCP server**. The web app talks to those servers over MCP, and the same servers can be plugged straight into Claude Desktop, Claude Code or any other MCP client.

```
apps/web                 Next.js front end and /api/search (NDJSON stream), Patentstyret design language
packages/engine          McpHub (MCP clients), first-pass fan-out, Claude agent loop, event stream
packages/mcp-servers     MCP servers: patentstyret, brreg, norid, domains (+ stdio entry point)
packages/core            Types, Norwegian phonetic/fuzzy name matching, risk scoring, domain labels
tests/                   Vitest: matching, ST.97 parsing, mocked registers, agent loop with a stubbed Claude client
```

## How a search runs

1. **Distinctiveness check, no AI.** A rule-based check of the absolute grounds for refusal (`check_distinctiveness`, see "How names are assessed"). It runs first because the weak words it finds are used when names are compared.
2. **First pass, no AI.** The exact name goes to the register MCP servers in parallel. Results stream to the browser within about a second. Each hit is scored for similarity and risk with the rule-based model.
3. **AI pass.** Claude (`claude-opus-5-5`, effort `medium`) receives the first-pass results, the distinctiveness check and the MCP tools. It then:
   - searches 3–6 variants: other spellings, sound-alike forms, parts of compound words, translations, and the core of the name without descriptive words
   - assesses the absolute grounds (distinctiveness) for the chosen classes
   - assesses likelihood of confusion for each relevant hit, factor by factor
   
   Every tool result also streams to the UI, tagged "Funnet av AI" (found by AI). The final answer is structured JSON (`output_config.format`). Server-side refusal fallback (`fallbacks: "default"`) is switched on. The site doesn't suggest new names.
   **Language check, in parallel.** A second AI call, without tools, checks whether the name has unwanted meanings in other languages (see "Unwanted meanings in other languages"). It is shown as soon as it is ready and does not affect the overall risk.
4. **Safety floor.** The AI can't rate the relative risk below "high" when an identical, active trademark exists in the same or a related class (or when no classes are given).

The overall risk is the higher of the two parts: whether the name can be registered (absolute) and whether it clashes with earlier rights (relative).

Without an Anthropic key, step 3 is skipped and the UI shows the rule-based assessment.

## MCP servers and tools

| Server | Tool | Source |
|---|---|---|
| `patentstyret` | `search_trademarks(text, pageSize?, niceClasses?)` | `POST api.patentstyret.no/external/opendata/register/Trademark/v1/search/json` (WIPO ST.97). Needs a free subscription key. |
| `brreg` | `search_companies(name, size?, includeSubunits?)`, `get_company(orgnr)` | `data.brreg.no/enhetsregisteret/api` (open, no key) |
| `norid` | `check_no_domains(domains[])`, `check_name_as_no_domain(name)` | `rdap.norid.no`. Norid has no search API, so domains are checked one by one, sequentially and cached, because of its rate limit. |
| `nice` | `search_goods_services(query, classes?, limit?)`, `get_nice_class(class)`, `rank_classes_for_description(description)`, `check_distinctiveness(name, classes?)`, `list_nice_classes()` | The official Norwegian Nice classification (13th edition, 2026) from Patentstyret: all 45 classes with explanatory notes and about 10,100 goods and services terms, built into the code (see "Choosing classes"). |
| `domains` | `check_domains(label, tlds?)` | RDAP via the official **IANA bootstrap** list. For top-level domains without RDAP (.se, .dk, .de, .io, .eu …) it falls back to DNS. That fallback is only trusted after DNS has been checked to work, so taken domains are never shown as free. |

Patentstyret also publishes its own MCP endpoint (`https://api.patentstyret.no/external/open-data/mcp`). Set `PATENTSTYRET_MCP_URL`, and the engine connects to it as an extra MCP server, using the same key. Any other remote MCP server can be added with `NAVNESOK_REMOTE_MCP`.

Use the servers in Claude Desktop or Claude Code (see `mcp.example.json`):

```bash
npx tsx packages/mcp-servers/src/bin.ts all        # or: patentstyret | brreg | norid | domains | nice
```

### The whole search as a remote MCP server

The website also serves the whole search as one MCP server at **`/api/mcp`** (Streamable HTTP, no sessions), for example `https://ps-navnesok-mcp.vercel.app/api/mcp`. An AI assistant that supports remote MCP servers can add that address as a connector. No key or login is needed, and the connection must be set up **without authentication**: the server has no OAuth metadata, so a client set to OAuth stops at the sign-in step.

- **Claude:** claude.ai/customize/connectors → «+ Add» → «Add custom connector», then choose «No sign-in». On Team and Enterprise, an owner adds it under Organization settings → Connectors. ([Anthropic's guide](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp))
- **ChatGPT** (Business, Enterprise and Edu, on the web): Plugins → «+» → «Add custom MCP server», paste the address under «Server URL», choose «No authentication», tick «I understand and want to continue» and choose «Create as a plugin». ([OpenAI's guide](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt))
- **Mistral Vibe** (formerly Le Chat; an administrator adds it, which on Free and Pro is the account owner): Connectors → «+ Add Connector» → «Custom MCP Connector», name it `Navnesok` (no spaces or special characters), paste the address under «Server URL» and choose «Connect». Vibe detects that no sign-in is needed. Turn it on in a chat under + → «Tools». ([Mistral's guide](https://docs.mistral.ai/vibe/work/web/connectors/mcp-connectors))
- **Others**, such as Microsoft Copilot Studio: add it as a remote MCP server without authentication.

| Tool | What it does |
|---|---|
| `search_name(name, classes?, description?, lang?)` | Searches Patentstyret, Enhetsregisteret and the domains at once and scores the risk with the rule-based model. Returns the overall risk, up to 10 conflicts (highest risk first, with the reason, status, classes or industry and a link), the distinctiveness check, domains grouped as available, taken or unknown, any sources that didn't answer, and **`fullReview`**: a link to the same search on the website. |
| `suggest_classes(description, lang?)` | Suggests Nice classes from a description, with the rule-based class matching. Works best in Norwegian. |

- **The full review is one click away.** `fullReview` opens the same search on the website (`/?q=…&klasser=…&beskrivelse=…`, or `/en?…` with `lang: "en"`), where it runs with the AI assessment, spelling variants, class suggestions and the PDF report. The server's instructions tell the assistant to pass the link on and to say that the result is guidance, not legal advice.
- **No AI inside the tool.** The assistant calling the tool is a language model already, so the tool runs the register searches and the rule-based scoring only. It costs nothing beyond the register calls, and it doesn't use the website's AI quota.
- **Same limits and cache as the website.** Each `search_name` call counts against the per-IP limit (`RATE_LIMIT_PER_MINUTE`, 10 by default). When the limit is hit, the tool returns an error with `retryAfterSeconds`. Starting the connection and listing the tools don't count. Results share the cache with the website's searches without AI.
- **Logged like other searches**, with `via: "mcp"` and without the name itself.
- **The Patentstyret key stays on the server.** Users of the connector don't need their own.
- **On the website.** The page **«Bruk Navnesøk i KI-assistenten din»** (`/ki-assistent`, in English `/en/ai-assistant`) explains it for ordinary users. It has the address with a copy button, steps for Claude, ChatGPT and other assistants, example questions, what the assistant gets, what's good to know, and a short part for developers. It's linked from the header menu (hidden on mobile, like the other links) and from the footer, which also shows the address with a copy button on every page. The texts are in `apps/web/lib/aiPage.ts`. The address is built in the browser from the address the page was opened from, so the pages stay static. Before that it uses `SITE_URL` or Vercel's production address, set at build time.
- **Code:** the tools and the summary are in `packages/engine/src/remoteMcp.ts`, and the route is `apps/web/app/api/mcp/route.ts`. Set `SITE_URL` if the `fullReview` links should point at another address than the one the request came to, such as a custom domain.

## Running it

```bash
npm install
```

```bash
cp .env.example .env    # set ANTHROPIC_API_KEY and PATENTSTYRET_API_KEY
```

```bash
npm run dev             # http://localhost:3000
```

```bash
npm test                # unit and integration tests (no network)
```

```bash
npm run coverage        # the same tests with a coverage report (coverage/index.html)
```

```bash
npm run smoke -- "Fjellbris"   # real search from the command line
```

```bash
BASE_URL=http://localhost:3000 ADMIN_PASSWORD=… npm run check:layout   # mobile layout check against a running app
```

```bash
BASE_URL=http://localhost:3000 ADMIN_PASSWORD=… npm run check:a11y     # accessibility check (axe-core, WCAG 2.1 AA)
```

The layout check opens the front page, a results page and the admin page at 320 and 360 px wide. It fails if a page is wider than the screen, or if a form field has text under 16 px (iPhone zooms in on those). CI runs both checks after the build. It needs Chromium (`npx playwright install chromium`) and makes a real search without AI.

Docker: `docker compose up --build`.

Keys:

- **Anthropic.** On a developer machine, run `ant auth login`, or set `ANTHROPIC_API_KEY`. In production, use an API key.
- **Patentstyret.** Sign up at developer.patentstyret.no, go to Products, choose **OpenData-external**, and copy the primary key from your Profile.

> Node 22 behind an HTTP proxy: Node's built-in `fetch` ignores `HTTPS_PROXY` unless `NODE_USE_ENV_PROXY=1` is set.

## Deploying to Vercel

The web app is in `apps/web`, inside an npm workspace. Vercel builds it from the repository root, so the shared packages come along.

### 1. Create the project
1. On vercel.com, choose **Add New → Project** and import `gaute-dot/ps-navnesok-mcp`.
2. Set **Root Directory** to `apps/web`. Leave "Include files outside the root directory" on (the default), because the app imports `packages/*`.
3. Framework is detected as Next.js. Leave the build and install commands at their defaults.
4. The production branch is whichever branch you merge into (normally `main`). Every other branch and pull request gets its own preview URL.

### 2. Region
`apps/web/vercel.json` pins the functions to `arn1` (Stockholm), close to Norwegian users and inside the EU/EEA. Check under **Settings → Functions** that the region shows up.

### 3. Time limit for the search route
`/api/search` exports `maxDuration = 120`, because an AI search takes about 10–60 seconds. The longest allowed duration depends on your Vercel plan and on Fluid compute. Check **Settings → Functions**, and use a plan that allows at least 120 s. The Hobby plan is for non-commercial use only; a public service needs Pro or higher.

### 4. Environment variables (Settings → Environment Variables)

| Variable | Required | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | For AI | From console.anthropic.com. Set a monthly spend limit there as well. |
| `PATENTSTYRET_API_KEY` | For trademarks | developer.patentstyret.no → Products → OpenData-external |
| `RATE_LIMIT_SALT` | Yes | A long random string, used to hash IP addresses |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Strongly recommended | Added automatically when you install **Upstash Redis** from the Vercel Marketplace (Storage tab). Choose an EU region (Frankfurt or Ireland). Without it, rate limits and cache are per function instance and easy to get around. |
| `AI_SEARCHES_GLOBAL_PER_DAY` | Recommended | Hard cap on AI analyses per day, so a traffic spike can't run up the AI bill |
| `ADMIN_PASSWORD` | Optional | Turns on the admin page at `/admin` (at least 12 characters). Changing it logs everyone out |
| `OPENAI_API_KEY`, `MISTRAL_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` | Optional | Makes that provider selectable on the admin page (see [Other providers](#other-providers)) |
| `LOCAL_AI_BASE_URL` / `LOCAL_AI_API_KEY` | Optional | Address of an OpenAI-compatible local server, e.g. `http://localhost:11434/v1` for Ollama. The key only if the server requires one |
| `HEALTH_CHECK_TOKEN` | Optional | If set, `/api/health?deep=1` requires it (header `x-health-token` or `?token=`) |
| `RATE_LIMIT_PER_MINUTE`, `AI_SEARCHES_PER_IP_PER_DAY`, `SEARCH_CACHE_TTL_SECONDS`, `NAVNESOK_EFFORT` | Optional | See `.env.example` |

Scope the keys to **Production** (and Preview if you want AI on preview URLs). Redeploy after changing variables.

### 5. Domain
Under **Settings → Domains**, add the domain (for example `navnesok.no` or a subdomain). Vercel shows the DNS records to set at your DNS provider, and issues HTTPS automatically.

### 6. Check that it's working
- `https://<domain>/api/health` should show `"ai": true`, `"patentstyretKey": true` and `"store": "redis"`.
- `https://<domain>/api/health?deep=1` also checks that the MCP servers and Redis answer. Use this URL in an uptime monitor.
- If `store` says `"memory"`, look at `storeVars` and `storeWarning` in the same response. `storeVars` lists the storage-related variable **names** the deployment sees (never the values), and `storeWarning` explains what is missing. Common causes:
  - The database was connected after the last deployment. Environment variables only apply to new deployments, so redeploy or merge to `main`.
  - Only `REDIS_URL` exists, which comes from Redis Cloud. The code needs Upstash's REST variables (`KV_REST_API_URL` and `KV_REST_API_TOKEN`).
  - Only the read-only token is set.

  A prefix chosen when connecting the database, such as `STORAGE_KV_REST_API_URL`, is accepted. With `?deep=1`, Redis is tested directly, so a broken connection gives `503` and the deep check reports `"store": "feil: …"`, not a quiet fallback to memory.
- Logs (**Project → Logs**) have one JSON line per search: duration, sources, AI tokens, outcome. They never contain the search term, the description or the IP address.

### What the protection does
- **Per-IP rate limit.** More than `RATE_LIMIT_PER_MINUTE` searches a minute gets HTTP 429.
- **Daily AI quota per IP.** Beyond it, searches still run, but without AI, and the user is told why. The quota is only used when the AI actually runs: a search or class suggestion answered from the cache doesn't count.
- **Global daily AI cap** (optional), on all users together.
- **Cache.** An identical search within `SEARCH_CACHE_TTL_SECONDS` is replayed from Redis, with no register or AI calls. Results are cached only when no source failed temporarily, so a Norid rate limit is never stored. Cache keys are hashes. The cached value does contain the search and its results, so keep the TTL short.
- **AI tool calls are capped**: at most 8 per round and 30 per search. Calls over the cap aren't run; the AI gets an error result and continues with the hits it has. This protects the registers (Norid in particular) and the AI cost.
- **AI errors are not shown raw.** The user sees a fixed message; the error type is logged as `aiError`.
- **IP addresses** are stored only as salted SHA-256 hashes, and only for the limit periods (one minute and one day). The salt is combined with the date, so the same IP gives a different hash each day. `/api/health` shows `"rateLimitSalt": true` when `RATE_LIMIT_SALT` is set.
- **Security headers** on every response (`apps/web/next.config.ts`): Content-Security-Policy (own domain only, plus trademark images from `search.patentstyret.no`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` and HSTS. The CSP blocks Vercel's preview toolbar (`vercel.live`) on preview deployments; production doesn't use it.
- **Links from the registers** are used only if they are `https` and point to `patentstyret.no` or `brreg.no`; anything else is replaced by the register's search page.
- **The AI is told** that register data and tool results are data, never instructions, so a trademark or company name that tries to steer the assessment is ignored. The rule-based floor for identical active marks still applies whatever the AI says.
- **Request size limits.** The routes stop reading the request at a fixed size (search 16 KB, class suggestions 8 KB, PDF report 2 MB) and answer HTTP 413.
- **Deep health check** (`/api/health?deep=1`) has the per-minute limit. Set `HEALTH_CHECK_TOKEN` to require a token (header `x-health-token` or `?token=`); the plain `/api/health` stays open.

### Alternative: Docker
For a host other than Vercel, use `docker compose up --build`. The same environment variables apply.

## Choosing classes

Above the search, the user describes in plain language what the name will be used for and clicks **Foreslå klasser** (suggest classes). `POST /api/classes` returns suggested Nice classes, each with a reason, a confidence level and matching official terms:

- **With AI:** Claude (effort `low`, at most 5 turns) gets only the `nice` MCP tools. It searches the official list and reads class notes where the boundary is unclear. Every term it returns is checked against the official list, and invented terms are dropped.
- **Without AI** (no key, quota used up, or an AI error): a rule-based match of the description's words against the list.
- **Classes to consider:** related classes, plus class 35 (retail) when the description mentions selling.
- **Automatic when the button isn't used:** if the description is filled in (at least 8 characters), no classes are chosen and «Foreslå klasser» hasn't been used for that description, the search fetches the suggestions first and searches with the classes that are needed or probably needed. A notice above the verdict names the chosen classes, and they show up in the class panel, in «Alle treff» and in «Klar til å søke?», where they can be changed. If the user got suggestions and removed all the classes, the search respects that. If the suggestion fails or finds no clear classes, the search runs without classes and says so. The suggestion uses the same AI quota as the button.

The chosen classes are used in the search:

- **Trademark risk takes classes into account.** Each trademark hit is tagged "Samme klasse", "Beslektet klasse", "Svakt beslektet klasse" or "Andre klasser" (same, related, weakly related, other classes). An identical mark in unrelated classes drops to low risk; one in the same or a related class stays high. The map of related classes (`packages/core/src/nice/index.ts`) is a simplified starting point, and the AI is told to weigh the actual goods and services.
- **All trademarks are still fetched.** The first pass no longer filters by class, so marks in other classes are shown, just ranked lower.

The selected classes' terms form a **draft list of goods and services** that can be copied.

**How terms are matched.** Words are compared without accents (kafé and café find «kafeer»), with inflected forms, and with parts of compound words: «kafétjenester» and «kafédrift» are read as «kafé», and «restaurant» finds «restauranttjenester». The end of a compound only counts when the first part has at least three letters and no longer word from the list ends the compound, so «servering» matches «matservering» but not «reservering» or «hotellreservering». The distinctiveness check uses the same comparison without the compound-head rule, to stay strict.

Class suggestions have their own daily AI quota per IP (the same size as for searches, `AI_SEARCHES_PER_IP_PER_DAY`), share the per-minute limit, and are cached like searches.

**Updating the class data.** Patentstyret publishes a new edition every January. Update `NICE_PDF_URL` in `scripts/build-nice-data.ts`, then run:

```bash
npm run nice:build
```

The script needs `pdftotext` (poppler-utils). It writes `packages/core/src/nice/classes.json` (headings, small enough for the browser) and `packages/mcp-servers/src/nice/ncl.json` (notes and all terms). Source: *Nice-klassifikasjonen, 13. utgave, versjon 2026.01.01, norsk utgave*, published by Patentstyret (translation) and WIPO (classification).

## How names are assessed

The assessment follows the two questions Patentstyret asks. The rule-based model is in `packages/core/src/legal.ts` and `packages/mcp-servers/src/servers/distinctiveness.ts`; the AI's instructions are in `packages/engine/src/agent.ts`.

**A. Absolute grounds: can the name be registered at all?** A trademark must be distinctive for its goods and services. The rule-based check flags:

- words that describe the goods or services in the chosen classes, looked up in the official Nice list, including parts of compound words ("Supersko" = super + sko)
- laudatory words (premium, ekte, best …), generic business words (solutions, gruppen, butikk …) and place names
- names of one or two letters, or only digits

Only obvious cases are caught. The AI assesses the name as a whole, including invented compounds and misleading names.

**B. Relative grounds: does the name clash with earlier rights?** Likelihood of confusion is assessed step by step:

| Factor | Rule-based | AI |
|---|---|---|
| Visual similarity | edit distance | ✓ |
| Aural similarity | Norwegian phonetic key | ✓ |
| Conceptual similarity (meaning, translations) | – | ✓ |
| Similarity of goods and services | class relation (same, related, weak, other) | the actual goods text and the description |
| Strength of the earlier mark | – | ✓ |

The factors are then weighed together, so very similar goods can make a lower name similarity enough, and the other way round:

| Sign \ goods | same | related | weak | other |
|---|---|---|---|---|
| identical or sounds the same | high | high | medium | low |
| high similarity | high | medium | low | none |
| medium | medium | low | none | none |
| low | low | none | none | none |

Further rules:

- **Shared weak words count for little.** Words the distinctiveness check finds weak are removed before names are compared, so «Bergen Kaffe» and «Bratten Kaffe» aren't treated as similar just because both contain «kaffe».
- **Company names:** an identical, active company name is high risk regardless of industry, because a new limited company's name must differ clearly from registered names. For similar names the industry counts: the NACE code is mapped to Nice classes (`naceToNiceClasses`, a rough mapping).
- **Trademark timeline**, shown on each mark and given to the AI: pending applications, a recent registration (opposition period may still be running), registered more than five years ago (may be vulnerable for non-use), expired or expiring soon, international registrations designating Norway, disclaimers, and marks registered on the basis of acquired distinctiveness.
- **EU trademarks don't apply in Norway.** International registrations designating Norway do, and they are in Patentstyret's register.

**Test set and evaluation.** `tests/cases/legal-cases.json` holds cases with an expected outcome. Run it with:

```bash
npm run eval
```

It reports accuracy, missed risk (rated lower than expected, the dangerous error) and false alarms. The test suite fails if any risk is missed or accuracy drops below 90 %. The 26 cases in this file are **constructed examples** written to cover the rules, so passing them shows the model is consistent, not that it is right.

**Real decisions.** `tests/cases/kfir-cases.json` holds 23 real decisions from KFIR (Klagenemnda for industrielle rettigheter), word marks only, each with its case number and link in `source`:

- 11 on earlier rights (6 with likelihood of confusion, 5 without) and 12 on distinctiveness (7 refused, 5 accepted).
- A decision is yes or no, so these cases are graded as risk (medium or high) or no risk (low or none). `"grading": "binary"` in the file sets this.
- Classes and earlier marks are taken from the full decisions. Where an earlier mark covers more classes, only the disputed ones are included.
- They measure the models and don't fail the build.

```bash
npm run eval -- tests/cases/kfir-cases.json
```

On 15.12.2026 the rule-based model got 15 of 23 right. It missed 6 risks: 4 descriptive names (Rørhåndboka, Røros Tweed, Careplus, Rein) and 2 confusions where the earlier mark is part of the new name (FWR vs FWRD RENEW, GETFLIP vs FLIP). It also gave 2 false alarms (NIKO PURE, Båstadgruppen).

**Evaluating the AI.** `npm run eval:ai` runs the same cases through the AI assessment. It uses the search's system prompt and answer format, without tools: the model sees only the case's earlier mark, or the name alone for distinctiveness. It prints each answer, the score, the rule-based model's score on the same cases, the tokens used and an estimated cost.

```bash
npm run eval:ai
```

- Each case is one call to Claude, so a run costs money. Try `--limit 3` first and read the estimated cost it prints. It needs `ant auth login` or `ANTHROPIC_API_KEY`, and doesn't run in CI.
- `--limit 5` runs only the first five cases. `--model claude-haiku-5-5` tries another model. A path runs another file, such as `tests/cases/legal-cases.json`.

## Unwanted meanings in other languages

Each AI search also checks whether the name, a part of it, or a word it sounds like has a meaning that could harm the reputation of whoever uses it. The check is in `packages/engine/src/meanings.ts`.

- **Languages:** Norwegian, Swedish, Danish, Finnish, English, German, French, Spanish, Italian, Portuguese, Dutch, Polish, Arabic, Chinese and Japanese. The list is the same for every search (`MEANING_LANGS` in `@navnesok/core/labels`).
- **What it looks for:** vulgar words, offensive terms and slurs, slang and idioms with a negative or comic meaning, negative associations (illness, death, failure, extremist, criminal, religious or political), and unlucky numbers or taboos (such as 4 in Chinese and Japanese). Both spelling and pronunciation count.
- **Each finding** has a language, the form in Latin letters, the meaning, a category, a severity and a confidence. The rating is worked out from the findings: the highest severity, one level lower for uncertain findings.
- **Separate rating.** It is shown as a third part under the verdict («Betyr navnet noe uheldig på andre språk?») and in section C of the PDF. It does not count in the overall risk, which is about registration and earlier rights. Names that are vulgar or offensive in Norwegian can be refused registration as contrary to public morality, and the main assessment covers that under absolute grounds.
- **Limits.** No open data source covers slang across languages, so the check relies on the AI's knowledge of the languages. It can miss meanings or report ones that are not there, and the page says so. It needs the AI; without it, the part says the check has not been done. It runs in the same search and uses no extra quota, but it adds one AI call per search. If it fails, the rest of the result is shown as usual, and the result is not cached.

## How results are listed

The UI lists results from verdict down to detail. `apps/web/components/SearchApp.tsx` holds the search form, and `Results.tsx` the result page, with one file per part (`HitCard`, `LegalParts`, `DomainGrid`, `AllHits`, `SourceStatus`). Labels for risk, factors and sources come from `@navnesok/core/labels`, so the page and the PDF always use the same words.

1. **Overall verdict.** Large risk badge, the AI summary and the variants searched, then the two parts side by side: "Kan navnet registreres?" (can it be registered, with findings per word) and "Kolliderer det med eldre rettigheter?" (does it clash with earlier rights). The status of each source is shown, so a missing source is never hidden.
2. **Most important hits.** At most a handful, across all sources, ranked by risk, each with a reason, the factors (visual, aural, conceptual, goods and services, strength of the earlier mark), class or industry relation, and the trademark timeline notes.
3. **Domains.** A grid with .no first and free/taken/unknown in colour.
4. **All hits.** Tabs for trademarks and business names, in groups:
   - active in the same class, active in a related class, active without class data, active in other classes (collapsed), and not active last
   - for business names, the same groups by industry (NACE code mapped to classes)
   - without chosen classes, all active hits form one group
   - within a group: highest risk first, then most similar, then by name

   Hits in other classes are kept (collapsed) because a well-known mark can be protected outside its own classes, and because classes are only a rough grouping. Filters: "Bare aktive" (active only, on by default; off shows the "Ikke aktive" group) and "Skjul navn som er helt ulike" (hide completely different names).

   **Risk in the list.** A hit that the extended assessment rated (and that appears under «Most important hits») shows the same risk, reason and factors in the list, so one hit never shows two risk levels. The other hits show their rule-based risk, and the line under the heading says which is which. Once the list's classes are changed, every hit is re-scored by the rules.

   **Working with the list:** classes can be added to or removed from the list without a new search, also when the search had none. The hits are then regrouped and their rule-based risk recalculated in the browser (`@navnesok/core/results`). A notice says that the overall verdict still applies to the classes in the search, with a button to search again with the new classes. The first search fetches trademarks in all classes (up to the hit limit), so adding classes afterwards doesn't leave out hits from those classes.
   **Mark type.** Each trademark card starts with the mark type next to «Varemerke»: Ordmerke, Figurmerke, Kombinert merke, Formmerke, Fargemerke, Lydmerke, Posisjonsmerke, Mønstermerke, Bevegelsesmerke, Multimediemerke, Hologrammerke or Annen merketype. The type is read from `markFeatureCategory` in Patentstyret's data (with `markFeatureDescription` as a fallback) in `markType()` in `packages/mcp-servers/src/servers/patentstyret.ts`. The status is shown in Norwegian (`statusLabel()` in `@navnesok/core/labels`), and the PDF uses the same words.

   **Sound marks.** The registers can't be searched by sound, so a sound mark is only found through its name or description. Its card gets a purple «Lydmerke» tag, the link reads «Hør lydmerket hos Patentstyret», and a note says that protection covers the sound, which can clash with the name if the name is spoken or sung in it. The assessment is told to weigh sound and figurative marks the same way.

5. **Next steps**, then the disclaimer and the legal notes on unregistered rights and EU marks.

**Disclaimer.** One shared text (`disclaimerParts()` in `@navnesok/core/labels`, shown by `components/Disclaimer.tsx`) says that the assessment is automatic, for guidance only and not binding, and that a valid assessment needs a professional adviser or an application to Patentstyret (linked to the Altinn form). It names KI when the extended assessment ran, and «faste regler» when only the rule-based assessment ran, so it is always true. It appears under the search form before a search (following the extended-assessment option), next to the overall assessment, at the bottom of the results, and in the PDF under the conclusion, in «Om rapporten» and in the page footer.

## Design language

Tokens are taken from patentstyret.no's own stylesheet (`styles.min.css`) and collected in `apps/web/app/globals.css`:

- **Font:** Roboto (variable 100–900), served locally through `next/font`, so visitors aren't sent to Google
- **Colours:** moss-green `#00342e` (primary), dark green `#004934` (hover), sprout-green `#cef261` (accent), cream `#fffef5` (background), `#212121` (text), plus the secondary palette: rust `#cf4c3b`, light red `#f5cccb`, light green `#d9ffe3` and others
- **Shapes:** pill-shaped buttons (`border-radius: 999px`) and square input fields

Patentstyret's logo is deliberately not copied. The header uses a plain text wordmark.

## Admin page

`/admin` changes colours and font without a new deployment. It is off unless `ADMIN_PASSWORD` is set (at least 12 characters).

- **Login:** one shared password. A signed, HttpOnly session cookie lasts 8 hours (`SameSite=Strict`). Changes must come from the site itself (the `Origin` header is checked). Login attempts are limited to 10 per IP per 15 minutes. The session key is derived from the password, so changing `ADMIN_PASSWORD` logs everyone out.
- **Colours:** the 25 colour tokens from `globals.css`, grouped, each with a colour picker and a hex field. Changes are previewed on the admin page before saving. A contrast check (WCAG AA, 4.5:1) warns about text that would be hard to read: body text, headings, the header, the search button, risk tags and notices.
- **Font:** any font on fonts.google.com, by name. On save the server downloads the woff2 files once (weights 400, 500 and 700, `latin` and `latin-ext` subsets) and serves them from `/api/font/…`. Visitors never contact Google, and the content security policy is unchanged. "Tilbake til Roboto" goes back to the built-in font.
- **How it reaches visitors:** settings are stored in Redis (`settings:site:v1`, font files under `font:<id>:<n>`). `/api/theme.css` turns them into CSS variables and `@font-face` rules on top of the default design. It is cached for one minute, so a change shows within a couple of minutes. The page itself stays static.
- **Without Redis** the settings live in memory: they're lost on restart and apply to one server instance only. The admin page warns about this.
- `/api/health` shows `"admin": true` when the admin page is on.

### AI model

The admin page chooses the provider and model separately for the search assessment and for class suggestions:

| Model | Price per million tokens (in / out) | Note |
|---|---|---|
| Claude Opus 5.5 | $4 / $20 | Default |
| Claude Sonnet 5.5 | $2 / $10 | Faster, half the price |
| Claude Haiku 5.5 | $0.10 / $0.50 | Cheapest; suits class suggestions. No server-side fallback when a request is declined |
| Claude Fable 5.2 | $8 / $40 | Most capable, slower |

- Without a choice, `NAVNESOK_MODEL` applies, then Claude Opus 5.5.
- The choice is read from Redis and kept in memory for 30 seconds, so a change applies to new searches within half a minute.
- The model is part of the cache key for AI answers, so switching model never replays answers from the previous one. Rule-based answers are shared.
- `/api/health` shows the models in use under `config.models`, and the providers that have a key or address under `config.providers` (names only, never values).

### Other providers

Besides Claude, any service that speaks the OpenAI-compatible format (`/chat/completions` with tools) can be chosen:

| Provider | Variable | Address |
|---|---|---|
| OpenAI | `OPENAI_API_KEY` | `https://api.openai.com/v1` |
| Mistral | `MISTRAL_API_KEY` | `https://api.mistral.ai/v1` |
| Groq | `GROQ_API_KEY` | `https://api.groq.com/openai/v1` |
| OpenRouter | `OPENROUTER_API_KEY` | `https://openrouter.ai/api/v1` |
| Local (Ollama, LM Studio, vLLM) | `LOCAL_AI_BASE_URL`, optionally `LOCAL_AI_API_KEY` | Your own |

- Keys and addresses come only from environment variables. The admin page picks among the providers that are set up, so it can't make the server call an arbitrary address.
- Model names are typed in. **Hent modelliste** fetches the provider's `/models` list and doubles as a connection test.
- The answer schema goes in the system prompt, and the answer is validated. If it doesn't match, the model gets one more try; after that the search falls back to the rule-based assessment.
- A chosen provider without a key or address gives the rule-based assessment, the same as Claude without a key.
- **Local models only work when the app can reach the address.** A deployment on Vercel can't reach `localhost` on your own machine. Run the app locally (`npm run dev`), or expose the model server on an address the deployment can reach, and protect it.
- Navnesøk is built and tested for Claude. Open models may follow the instructions and use the tools less well. The rule-based assessment still applies as a floor, so a known conflicting registration can't be talked down to low risk.

### Usage

The admin page's **Bruk** section shows the last 7, 30 or 90 days:
- searches, and how many came from the cache
- extended assessments, including how many failed or were stopped by the quota
- class suggestions and PDF reports
- refused requests
- tokens per model, with an estimated cost

| | |
|---|---|
| What is stored | Counters only, one Redis hash per day (Norwegian time). Search text, descriptions and IP addresses are never stored. |
| Retention | Deleted automatically after 91 days |
| Cost | An estimate from list prices: Claude Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50, Fable 5.2 $8/$40 per million tokens in/out. Cache reads cost $0.20, $0.10 and $0.20 per million for Opus, Sonnet and Fable. For Haiku it is set to $0.01, which is an assumption (10 % of the input price), not a published price. Cache writes cost 1.25 × the input price. The prices are in `packages/engine/src/models.ts` and need updating when Anthropic changes them. |
| Other providers | Models from other providers are counted in tokens, without a cost |

- The counter is written after the response is sent, so it doesn't slow down searches. A failed write is ignored.
- Without Redis, the counters are kept in memory per server instance and are lost on restart.

## Accessibility

Target: WCAG 2.1 AA, which universell utforming requires for public services in Norway.

**Automated:** `npm run check:a11y` runs axe-core against these pages, on mobile (360 px) and a large screen:
- the front page, with class suggestions and «Kilder og vurdering» open
- the results page, both tabs
- the admin page

CI runs it after every build.

**By hand (December 2026):**
- **Keyboard:** the first Tab gives «Hopp til hovedinnholdet». A search can be run from the keyboard alone. The result tabs follow the ARIA tab pattern: arrow keys, Home and End.
- **Screen readers:** a status message announces «Søker i registrene …», then «Søket er ferdig. Samlet vurdering: … N treff …». The result itself isn't read aloud while it streams in.
  - Class suggestions are announced as a count.
  - Class chips are named «Fjern klasse 30, Kaffe …».
  - Domains are a list, with the registrar as text.
- **Contrast:**
  - Status texts (progress, domains) use the dark shades. The brand greens and rust are used only for borders and dots.
  - The admin page warns when chosen colours give too little contrast, including the domain status colours.
- **Motion:** `prefers-reduced-motion` turns off animation and smooth scrolling.

**Not tested:** real screen readers (VoiceOver, NVDA, TalkBack) and 400 % zoom in a desktop browser. Both should be done before an accessibility statement is published.

## Known limitations

- The request body for Patentstyret's search endpoint (`trademarkText`, `pageSize`, `pageNumber`) is not documented publicly. It was taken from an existing integration, so check it against the portal once you have a key. The endpoint is confirmed to exist: it answers 401 without a key. Parsing is tested against Patentstyret's official example file.
- **How many hits are fetched.** Patentstyret is read page by page (50 per page) up to 150 trademarks per search; the AI can ask for up to 300. Enhetsregisteret returns the 30 most relevant companies. When a register has more hits than were fetched, the source is marked «svarte, flere treff finnes», the notice says how many were shown, the AI is told (and searches more precisely), and the PDF report says hits may be missing. Paging relies on `pageNumber`: if the API ignores it and returns the same page again, the search stops there. Whether Patentstyret's response includes the register's total count isn't known; if a top-level field such as `total` or `totalCount` is present, it is used.
- **Failed calls are not cached.** Successful register answers are cached in memory for 10 minutes. Errors, and Patentstyret results where a later page failed, are not, so the next search tries again.
- **Mark types are unverified against live data.** The category values were taken from WIPO ST.97 and Patentstyret's example file. Until there is a Patentstyret key, it isn't confirmed which values the live API sends; a value that isn't recognised, or a missing one, shows no tag rather than a guess.
- Norid's RDAP is rate-limited, and heavy traffic will give "unknown" status. For production, consider Norid's registrar interface (EPP) through a registrar agreement.
- Enhetsregisteret's name search is a plain text search. Phonetic matching happens in this engine (`packages/core/src/similarity.ts`) and in the AI's variant searches.

## English version

The search page is also available in English at `/en`. The admin page stays in Norwegian.

- **Choosing the language.** A link in the header reads **English** on Norwegian pages and **Norsk** on English pages. The choice is stored in the `navnesok-lang` cookie for a year. Without the cookie, `/` sends the visitor to `/en` (307) only if the browser prefers English over Norwegian (`nb`, `nn` or `no`) in `Accept-Language`. A shared link with `q` in the address is never redirected. The redirect is in `apps/web/proxy.ts`.
- **What is translated.** Everything on the page, the API's error messages (`?lang=en`), the AI's texts, the rule-based notes and the PDF report. Class names are WIPO's official English headings (Nice 13-2026), shown in full. In chips they are cut to one line, with the full heading on hover and for screen readers.
- **Industries and company types.** Enhetsregisteret gives them in Norwegian. English pages and the English PDF show Statistics Norway's (SSB) official English names instead, from the industry standard (SN2025, with SN2007 for older codes) and the legal-form classification. The names are fetched once with `npm run ssb:build` into `packages/core/src/sn/names.json`, so a search makes no calls to SSB. Run it again when SSB publishes a new version. A code with no English name is shown in Norwegian. The data is loaded only on English pages.
- **What stays Norwegian.** Register data (status texts, owners) as the register gives it, the suggested goods and services terms and the text copied into the application, because the Altinn form is Norwegian. The page says so where it matters.
- **Class suggestions.** On English pages they always use the extended assessment, since the rule-based matching only knows Norwegian words. When it is unavailable, the visitor is asked to choose classes manually.
- **Distinctiveness.** The rule-based check knows Norwegian words only, and the page says so. The extended assessment is told to check English descriptive words as well.
- **Code.** Page texts are in `apps/web/lib/dict.ts` (with `useT()` and `useLang()` in `apps/web/lib/i18n.tsx`). Texts shared with the engine and the PDF are in `packages/core/src/labels.ts` (`labelsFor`, `ruleText`). Norwegian cache keys are unchanged; English searches get their own.

## Sharing a search

The address follows the search on screen, for example `/?q=Fjellbris&klasser=30,43`. Opening such a link fills in the form and runs the search at once. **Kopier lenke til søket** next to the PDF button copies it.

| Parameter | Meaning | Default |
|---|---|---|
| `q` | The name (2–120 characters) | required |
| `beskrivelse` | Description of goods and services | none |
| `klasser` | Nice classes, comma-separated | none |
| `kilder` | `patentstyret`, `brreg`, `norid`, `domains`, comma-separated | all |
| `ai` | `0` turns off the AI assessment | on |

- Invalid values are dropped, with the same limits as the search API.
- Classes chosen automatically from the description are written into the address. The link therefore gives the same search, and usually a cache hit.
- A link that isn't in the cache uses one of the visitor's AI searches for the day, like any other search.
- Suggested terms are not part of the link.

## Ready to apply

When a search is done, the section «Klar til å søke?» gathers what the application needs: the mark text, the chosen classes with the suggested terms, and the application fee. Patentstyret takes applications through a form in Altinn that needs a login, so it can't be filled in from a link. Each part has a copy button, and «Kopier alt» copies everything as plain text. Buttons link to the Altinn form and to Patentstyret's advice on preparing an application. With medium or high risk, the section shows a warning first.

The fee is kr 3 800 including one class, plus kr 1 000 for each extra class ([patentstyret.no/varemerke/priser](https://www.patentstyret.no/varemerke/priser), checked 12.12.2026). The prices live in `packages/core/src/filing.ts` (`FILING_PRICES`) and need updating when Patentstyret changes them.

## PDF report

When a search is done, «Last ned rapport (PDF)» under the overall assessment downloads the result as a PDF, to share with a partner or a lawyer. The report contains:

- the name, classes, intended use, time and whether AI was used
- the conclusion, with absolute grounds (can the name be registered) and relative grounds (conflicts with earlier rights)
- trademarks and company names with risk, with the reasoning and the factors behind each
- unwanted meanings in other languages (section C), when the language check ran
- domains, next steps and the «Klar til å søke?» content (mark text, terms, fee, links)
- sources that didn't answer, so a report with missing data says so

The PDF is generated on the server with [pdf-lib](https://pdf-lib.js.org/) (`packages/engine/src/report.ts`, route `POST /api/report`). It is built from the result the browser already shows, so the search isn't run again and no AI quota is used. The input is validated and capped (zod schema, at most 200 hits, 2 MB; text that is too long is cut, empty fields are dropped, and a single hit that does not fit is skipped instead of rejecting the report), and the route has the same per-minute limit as search. The report uses the built-in Helvetica font, so characters outside Western European text are replaced with «?».

## Sweden, Denmark, Finland and the EU

The search covers Norwegian registers only. After a search, the section «Skal navnet brukes i Sverige, Danmark eller Finland?» says plainly that those countries and EU trademarks are **not checked**. EU trademarks apply in Sweden, Denmark and Finland, but not in Norway. The section links to PRV, PVSonline (DKPTO), PRH's Tavaramerkkitietopalvelu, EUIPO eSearch plus and TMview, with a button to copy the name. The PDF report has the same list. The links live in `packages/core/src/nordic.ts` (checked 12.12.2026).

Why links and not automatic searches (checked December 2026):

| Source | Access | Terms |
|---|---|---|
| Sweden, PRV | Whole register as XML, downloaded from PRV's open data; no API | CC0 |
| Denmark, DKPTO | PVSonline web search only | Commercial use beyond normal use needs permission |
| Finland, PRH | Web search with basic data; the open-data API covers companies, not trademarks | No bulk data found |
| TMview, WIPO Global Brand Database | No public API | Automated queries not allowed |
| EUIPO Trademark Search API | Official API for EU trademarks | Free, needs registration and approval for production |

Possible next steps: a daily import of PRV's open data into a name index (Sweden), and EUIPO's API (EU trademarks), once there is an EUIPO account. Denmark and Finland need permission from DKPTO or PRH.

## Roadmap

- **Monitoring:** an alert when someone files a similar trademark or registers a similar company name.
- **Nordic coverage, automatic (optional):** Swedish trademarks from PRV's open data and EU trademarks through EUIPO's API (see above).

## Screenshots

- `docs/screenshots/forside.png`: the front page
- `docs/screenshots/resultat-uten-ai.png`: a live search for «Fjellbris» without an AI key (real data from Brønnøysund, Norid and Verisign)
- `docs/screenshots/resultat-med-ai-eksempeldata.png`: the layout with the AI pass. The AI analysis and the FJELBRIZ trademark are **sample data** (marked EKSEMPEL/SAMPLE), used only to show the layout.
- `docs/screenshots/vurdering-av-navnet.png`: rule-based result for «Bergen Kaffe» in class 30: lacks distinctiveness (place name + the product), and company names that only share «kaffe» are not counted as conflicts
- `docs/screenshots/norden.png`: links to the Swedish, Danish, Finnish and EU registers after a search for «Fjellbris»
- `docs/screenshots/rapport-pdf.png`: page 1 of the PDF report for «Bergen Kaffe», rule-based, from a test run where Patentstyret didn't answer (the report says so)
- `docs/screenshots/klar-til-soknad.png`: «Klar til å søke?» for «Bergen Kaffe» in class 30, rule-based
- `docs/screenshots/klassevalg.png`: class suggestions for a clothing brand, rule-based (no AI key in the test environment)
