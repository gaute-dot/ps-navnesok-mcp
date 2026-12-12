import { z } from "zod";
import { niceClass, scoreHit, type ScoreContext, type SourceResult } from "@navnesok/core";
import { asSourceResult, emitSource } from "./baseline";
import type { McpHub } from "./hub";
import { runToolLoop, type AgentOptions } from "./toolLoop";
import type { AiUsage, Analysis, Emit, SearchRequest } from "./types";

export { DEFAULT_MODEL, type AgentOptions } from "./toolLoop";
const MAX_TURNS = 8;

/** Systemprompten holdes helt fast, slik at den (og verktøylisten) kan caches. */
export const SYSTEM_PROMPT = `Du er motoren i en norsk navnesøkstjeneste. Brukeren vil vite om et navn er ledig og trygt å ta i bruk som foretaksnavn, varemerke og domene i Norge.

Du har verktøy (MCP-servere) mot:
- Patentstyrets varemerkeregister (varemerker med virkning i Norge)
- Enhetsregisteret i Brønnøysundregistrene (foretaksnavn)
- Norid (.no-domener)
- RDAP for andre toppdomener

Første runde med søk på det eksakte navnet er allerede gjort, og resultatene står i brukermeldingen. Din jobb:
1. Finn varianter som registrene ikke fanger opp med et vanlig tekstsøk: andre stavemåter, lydlike former (c/k, ph/f, z/s, æ/ae, dobbeltkonsonanter), deler av sammensatte ord, oversettelser og navnets kjerne uten beskrivende ord. Søk på de mest relevante variantene (typisk 3–6) i Patentstyret og Enhetsregisteret. Kjør uavhengige søk parallelt.
2. Vurder hvert relevant treff. Varemerker veier tyngst: et aktivt merke som er identisk eller forvekselbart (likt i skrift, lyd eller betydning) i samme eller nærliggende Nice-klasser, er høy risiko. Ulike klasser og bransjer senker risikoen. Utgåtte merker og slettede foretak er lav risiko. Et opptatt .no-domene er ikke en rettslig hindring, men et praktisk problem.
   Når brukeren har oppgitt klasser, har varemerketreffene feltet klasseforhold: same (felles klasse), related (beslektet klasse), weak (svak forbindelse, typisk handel i klasse 35) eller unrelated. Det er et forenklet utgangspunkt; vurder de konkrete varene og tjenestene. Slå opp en klasse med nice__get_nice_class når du er usikker på hva den omfatter.
3. Vurder særpreg: navn som bare beskriver varen eller tjenesten, kan ikke registreres som varemerke.
4. Foreslå 3–5 alternative navn som beholder ideen, men har lavere risiko. Sjekk .no-domenet for forslagene med check_no_domains (ett samlet kall).

Regler:
- Ikke gjenta søk som allerede er gjort.
- Bygg vurderingen bare på treff fra verktøyene. Hvis en kilde ikke svarte, si det i oppsummeringen i stedet for å gjette.
- Bruk hitId-verdiene nøyaktig slik verktøyene oppgir dem (feltet id), og ta bare med treff som faktisk betyr noe for vurderingen.
- Dette er en veiledende vurdering, ikke juridisk rådgivning. Ved høy risiko bør nestestegene nevne at en fagperson kan gjøre en grundigere vurdering.
- Skriv på norsk bokmål, kort og konkret.

Når du er ferdig, svar med JSON etter skjemaet.`;

const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "overallRisk", "distinctiveness", "conflicts", "variantsSearched", "suggestions", "nextSteps"],
  properties: {
    summary: { type: "string", description: "2–4 setninger: er navnet trygt å bruke, og hvorfor." },
    overallRisk: { type: "string", enum: ["high", "medium", "low"] },
    distinctiveness: { type: "string", description: "Kort vurdering av navnets særpreg som varemerke." },
    conflicts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["hitId", "risk", "reason"],
        properties: {
          hitId: { type: "string" },
          risk: { type: "string", enum: ["high", "medium", "low"] },
          reason: { type: "string" },
        },
      },
    },
    variantsSearched: { type: "array", items: { type: "string" } },
    suggestions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "rationale", "noDomain"],
        properties: {
          name: { type: "string" },
          rationale: { type: "string" },
          noDomain: { type: "string", enum: ["available", "taken", "unknown", "unchecked"] },
        },
      },
    },
    nextSteps: { type: "array", items: { type: "string" } },
  },
} as const;

const AnalysisSchema = z.object({
  summary: z.string(),
  overallRisk: z.enum(["high", "medium", "low"]),
  distinctiveness: z.string(),
  conflicts: z.array(z.object({ hitId: z.string(), risk: z.enum(["high", "medium", "low"]), reason: z.string() })),
  variantsSearched: z.array(z.string()),
  suggestions: z.array(
    z.object({ name: z.string(), rationale: z.string(), noDomain: z.enum(["available", "taken", "unknown", "unchecked"]) }),
  ),
  nextSteps: z.array(z.string()),
});

/** Kompakt versjon av et kilderesultat til modellen: uten lenker og bilder, med likhetsvurdering. */
export function compactForModel(originalQuery: string, r: SourceResult, ctx: ScoreContext = {}): unknown {
  return {
    source: r.source,
    query: r.query,
    ok: r.ok,
    ...(r.error ? { error: r.error } : {}),
    total: r.total,
    hits: r.hits.slice(0, 40).map((h) => {
      const { url: _u, source: _s, ...rest } = h as unknown as Record<string, unknown>;
      delete rest.imageUrl;
      const scored = scoreHit(originalQuery, h, originalQuery, ctx);
      const sim = scored.similarity;
      return {
        ...rest,
        likhet: `${sim.kind} (${sim.reason})`,
        ...(scored.classRelation && scored.classRelation !== "unknown" ? { klasseforhold: scored.classRelation } : {}),
      };
    }),
  };
}

function buildUserMessage(req: SearchRequest, baseline: SourceResult[]): string {
  const parts = [`Navn som skal vurderes: «${req.query}»`];
  if (req.description) parts.push(`Hva navnet skal brukes til: ${req.description}`);
  if (req.niceClasses?.length) {
    parts.push(
      `Klasser brukeren skal bruke navnet i: ${req.niceClasses.map((c) => `${c} (${niceClass(c)?.label ?? ""})`).join(", ")}`,
    );
  }
  parts.push(
    "Resultater fra første søkerunde (eksakt navn):",
    JSON.stringify(baseline.map((r) => compactForModel(req.query, r, { niceClasses: req.niceClasses }))),
  );
  return parts.join("\n\n");
}

/**
 * Kjører Claude med MCP-verktøyene i en tool-use-løkke og returnerer den
 * strukturerte analysen. Hvert verktøysvar som er et kilderesultat, sendes
 * også til klienten som et `source`-event, slik at variantsøkene vises fortløpende.
 */
export async function runAgent(
  hub: McpHub,
  req: SearchRequest,
  baseline: SourceResult[],
  emit: Emit,
  opts: AgentOptions = {},
  usage: AiUsage = emptyUsage(),
): Promise<{ analysis: Analysis; model: string; usage: AiUsage }> {
  const ctx = { niceClasses: req.niceClasses };
  const { value, model } = await runToolLoop({
    hub,
    system: SYSTEM_PROMPT,
    userMessage: buildUserMessage(req, baseline),
    schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown>,
    parse: (v) => {
      const parsed = AnalysisSchema.safeParse(v);
      if (!parsed.success) throw new Error("AI-svaret hadde ikke forventet format.");
      return parsed.data;
    },
    onToolUse: (tool, input) => emit({ type: "tool", tool, input }),
    formatResult: (out) => {
      const sr = asSourceResult(out.data);
      if (!sr) return out.text;
      emitSource(emit, req.query, sr, "ai", ctx);
      return JSON.stringify(compactForModel(req.query, sr, ctx));
    },
    finalPrompt: "Søkebudsjettet er brukt opp. Gi den endelige vurderingen nå, basert på treffene du har.",
    defaultMaxTurns: MAX_TURNS,
    defaultEffort: "medium",
    opts,
    usage,
  });
  return { analysis: value, model, usage };
}

export function emptyUsage(): AiUsage {
  return { turns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 };
}
