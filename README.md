# Navnesøk (MCP + AI)

A replacement for navnesok.no. It checks a proposed name against the **Patentstyret trademark register**, **Enhetsregisteret** (Brønnøysundregistrene), **Norid (.no)** and **other top-level domains** in one search. AI then searches spelling and sound-alike variants, judges the conflicts and suggests alternative names.

The engine reaches each register through its own **MCP server**. The web app talks to those servers over MCP, and the same servers can be plugged straight into Claude Desktop, Claude Code or any other MCP client.

```
apps/web                 Next.js front end and /api/search (NDJSON stream), Patentstyret design language
packages/engine          McpHub (MCP clients), first-pass fan-out, Claude agent loop, event stream
packages/mcp-servers     MCP servers: patentstyret, brreg, norid, domains (+ stdio entry point)
packages/core            Types, Norwegian phonetic/fuzzy name matching, risk scoring, domain labels
tests/                   Vitest: matching, ST.97 parsing, mocked registers, agent loop with a stubbed Claude client
```

## How a search runs

1. **First pass, no AI.** The exact name goes to all four MCP servers in parallel. Results stream to the browser within about a second. Each hit is scored for similarity (identical, sounds alike, similar, contains) and risk.
2. **AI pass.** Claude (`claude-opus-5-5`, effort `medium`) receives the first-pass results and the MCP tools. It then:
   - searches 3–6 variants: other spellings, sound-alike forms, parts of compound words, and the core of the name without descriptive words
   - weighs trademarks by Nice class and status
   - assesses distinctiveness
   - suggests alternative names and checks their .no domains
   
   Every tool result also streams to the UI, tagged "Funnet av AI" (found by AI). The final answer is structured JSON (`output_config.format`). Server-side refusal fallback (`fallbacks: "default"`) is switched on.
3. **Safety floor.** The AI can't rate the overall risk below "high" when an identical, active trademark exists.

Without an Anthropic key, step 2 is skipped and the UI shows the rule-based assessment.

## MCP servers and tools

| Server | Tool | Source |
|---|---|---|
| `patentstyret` | `search_trademarks(text, pageSize?, niceClasses?)` | `POST api.patentstyret.no/external/opendata/register/Trademark/v1/search/json` (WIPO ST.97). Needs a free subscription key. |
| `brreg` | `search_companies(name, size?, includeSubunits?)`, `get_company(orgnr)` | `data.brreg.no/enhetsregisteret/api` (open, no key) |
| `norid` | `check_no_domains(domains[])`, `check_name_as_no_domain(name)` | `rdap.norid.no`. Norid has no search API, so domains are checked one by one, sequentially and cached, because of its rate limit. |
| `domains` | `check_domains(label, tlds?)` | RDAP via the official **IANA bootstrap** list. For top-level domains without RDAP (.se, .dk, .de, .io, .eu …) it falls back to DNS. That fallback is only trusted after DNS has been checked to work, so taken domains are never shown as free. |

Patentstyret also publishes its own MCP endpoint (`https://api.patentstyret.no/external/open-data/mcp`). Set `PATENTSTYRET_MCP_URL`, and the engine connects to it as an extra MCP server, using the same key. Any other remote MCP server can be added with `NAVNESOK_REMOTE_MCP`.

Use the servers in Claude Desktop or Claude Code (see `mcp.example.json`):

```bash
npx tsx packages/mcp-servers/src/bin.ts all        # or: patentstyret | brreg | norid | domains
```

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
npm run smoke -- "Fjellbris"   # real search from the command line
```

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
| `RATE_LIMIT_PER_MINUTE`, `AI_SEARCHES_PER_IP_PER_DAY`, `SEARCH_CACHE_TTL_SECONDS`, `NAVNESOK_EFFORT` | Optional | See `.env.example` |

Scope the keys to **Production** (and Preview if you want AI on preview URLs). Redeploy after changing variables.

### 5. Domain
Under **Settings → Domains**, add the domain (for example `navnesok.no` or a subdomain). Vercel shows the DNS records to set at your DNS provider, and issues HTTPS automatically.

### 6. Check that it's working
- `https://<domain>/api/health` should show `"ai": true`, `"patentstyretKey": true` and `"store": "redis"`.
- `https://<domain>/api/health?deep=1` also checks that the MCP servers and Redis answer. Use this URL in an uptime monitor.
- Logs (**Project → Logs**) have one JSON line per search: duration, sources, AI tokens, outcome. They never contain the search term, the description or the IP address.

### What the protection does
- **Per-IP rate limit.** More than `RATE_LIMIT_PER_MINUTE` searches a minute gets HTTP 429.
- **Daily AI quota per IP.** Beyond it, searches still run, but without AI, and the user is told why.
- **Global daily AI cap** (optional), on all users together.
- **Cache.** An identical search within `SEARCH_CACHE_TTL_SECONDS` is replayed from Redis, with no register or AI calls. Results are cached only when no source failed temporarily, so a Norid rate limit is never stored. Cache keys are hashes. The cached value does contain the search and its results, so keep the TTL short.
- **IP addresses** are stored only as salted SHA-256 hashes, and only for the limit periods (one minute and one day).

### Alternative: Docker
For a host other than Vercel, use `docker compose up --build`. The same environment variables apply.

## How results are listed

The UI (`apps/web/components/SearchApp.tsx`) lists results from verdict down to detail:

1. **Overall verdict.** Large risk badge (high, medium or low risk), the AI summary, a distinctiveness assessment, the variants searched, and the status of each source, so a missing source is never hidden.
2. **Most important hits.** At most a handful, across all sources, ranked by risk, each with a one-line reason (from the AI, or from the rule-based matching).
3. **Domains.** A grid with .no first and free/taken/unknown in colour.
4. **All hits.** Tabs for trademarks and business names, with "Bare aktive" (active only) and "Skjul navn som er helt ulike" (hide completely different names) filters.
5. **Alternative name suggestions.** Each shows its .no status and a button that runs a full search on it.
6. **Next steps**, plus a disclaimer that the result is guidance, not legal advice.

## Design language

Tokens are taken from patentstyret.no's own stylesheet (`styles.min.css`) and collected in `apps/web/app/globals.css`:

- **Font:** Roboto (variable 100–900), served locally through `next/font`, so visitors aren't sent to Google
- **Colours:** moss-green `#00342e` (primary), dark green `#004934` (hover), sprout-green `#cef261` (accent), cream `#fffef5` (background), `#212121` (text), plus the secondary palette: rust `#cf4c3b`, light red `#f5cccb`, light green `#d9ffe3` and others
- **Shapes:** pill-shaped buttons (`border-radius: 999px`) and square input fields

Patentstyret's logo is deliberately not copied. The header uses a plain text wordmark.

## Known limitations

- The request body for Patentstyret's search endpoint (`trademarkText`, `pageSize`, `pageNumber`) is not documented publicly. It was taken from an existing integration, so check it against the portal once you have a key. The endpoint is confirmed to exist: it answers 401 without a key. Parsing is tested against Patentstyret's official example file.
- Norid's RDAP is rate-limited, and heavy traffic will give "unknown" status. For production, consider Norid's registrar interface (EPP) through a registrar agreement.
- Enhetsregisteret's name search is a plain text search. Phonetic matching happens in this engine (`packages/core/src/similarity.ts`) and in the AI's variant searches.

## Screenshots

- `docs/screenshots/forside.png`: the front page
- `docs/screenshots/resultat-uten-ai.png`: a live search for «Fjellbris» without an AI key (real data from Brønnøysund, Norid and Verisign)
- `docs/screenshots/resultat-med-ai-eksempeldata.png`: the layout with the AI pass. The AI analysis and the FJELBRIZ trademark are **sample data** (marked EKSEMPEL/SAMPLE), used only to show the layout.
