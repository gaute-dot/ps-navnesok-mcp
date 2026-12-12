import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { scoreHit, type SourceResult } from "@navnesok/core";
import { asSourceResult, emitSource } from "./baseline";
import type { McpHub } from "./hub";
import type { AiUsage, Analysis, Emit, SearchRequest } from "./types";

type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaTool = Anthropic.Beta.Messages.BetaTool;
type BetaContentBlock = Anthropic.Beta.Messages.BetaContentBlock;
type BetaToolUseBlock = Anthropic.Beta.Messages.BetaToolUseBlock;
type BetaToolResultBlockParam = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export const DEFAULT_MODEL = "claude-opus-5-5";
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
export function compactForModel(originalQuery: string, r: SourceResult): unknown {
  return {
    source: r.source,
    query: r.query,
    ok: r.ok,
    ...(r.error ? { error: r.error } : {}),
    total: r.total,
    hits: r.hits.slice(0, 40).map((h) => {
      const { url: _u, source: _s, ...rest } = h as unknown as Record<string, unknown>;
      delete rest.imageUrl;
      const sim = scoreHit(originalQuery, h).similarity;
      return { ...rest, likhet: `${sim.kind} (${sim.reason})` };
    }),
  };
}

function buildUserMessage(req: SearchRequest, baseline: SourceResult[]): string {
  const parts = [`Navn som skal vurderes: «${req.query}»`];
  if (req.description) parts.push(`Hva navnet skal brukes til: ${req.description}`);
  if (req.niceClasses?.length) parts.push(`Relevante Nice-klasser: ${req.niceClasses.join(", ")}`);
  parts.push(
    "Resultater fra første søkerunde (eksakt navn):",
    JSON.stringify(baseline.map((r) => compactForModel(req.query, r))),
  );
  return parts.join("\n\n");
}

export interface AgentOptions {
  client?: Anthropic;
  model?: string;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  maxTurns?: number;
  signal?: AbortSignal;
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
  const client = opts.client ?? new Anthropic();
  const model = opts.model ?? process.env.NAVNESOK_MODEL ?? DEFAULT_MODEL;
  const maxTurns = opts.maxTurns ?? MAX_TURNS;

  const tools: BetaTool[] = hub.listTools().map((t) => ({
    name: t.qualifiedName,
    description: t.description,
    input_schema: { ...(t.inputSchema as Record<string, unknown>), type: "object" } as BetaTool["input_schema"],
  }));

  const messages: BetaMessageParam[] = [{ role: "user", content: buildUserMessage(req, baseline) }];

  for (let turn = 0; turn < maxTurns; turn++) {
    const lastTurn = turn === maxTurns - 1;
    if (lastTurn) {
      // Siste runde: be om konklusjon i stedet for flere søk.
      messages.push({
        role: "user",
        content: "Søkebudsjettet er brukt opp. Gi den endelige vurderingen nå, basert på treffene du har.",
      });
    }

    const response = await client.beta.messages.create(
      {
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: SYSTEM_PROMPT,
        tools,
        ...(lastTurn ? { tool_choice: { type: "none" as const } } : {}),
        cache_control: { type: "ephemeral" },
        output_config: {
          effort: opts.effort ?? (process.env.NAVNESOK_EFFORT as AgentOptions["effort"]) ?? "medium",
          format: { type: "json_schema", schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown> },
        },
        messages,
      },
      { signal: opts.signal },
    );

    usage.turns += 1;
    usage.inputTokens += response.usage?.input_tokens ?? 0;
    usage.outputTokens += response.usage?.output_tokens ?? 0;
    usage.cacheReadTokens += response.usage?.cache_read_input_tokens ?? 0;
    usage.cacheCreationTokens += response.usage?.cache_creation_input_tokens ?? 0;

    if (response.stop_reason === "refusal") {
      throw new Error("AI-modellen avslo forespørselen.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new Error("AI-svaret ble avkortet (max_tokens).");
    }

    const toolUses = response.content.filter((b: BetaContentBlock): b is BetaToolUseBlock => b.type === "tool_use");
    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      const text = response.content
        .filter((b: BetaContentBlock): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      const parsed = AnalysisSchema.safeParse(safeJson(text));
      if (!parsed.success) throw new Error("AI-svaret hadde ikke forventet format.");
      return { analysis: parsed.data, model: response.model, usage };
    }

    messages.push({ role: "assistant", content: response.content });
    usage.toolCalls += toolUses.length;

    // Alle verktøykall i samme tur kjøres parallelt, og alle svar sendes i én melding.
    const results: BetaToolResultBlockParam[] = await Promise.all(
      toolUses.map(async (use): Promise<BetaToolResultBlockParam> => {
        const input = (use.input ?? {}) as Record<string, unknown>;
        emit({ type: "tool", tool: use.name, input });
        const out = await hub.callQualified(use.name, input);
        const sr = asSourceResult(out.data);
        if (sr) emitSource(emit, req.query, sr, "ai");
        return {
          type: "tool_result",
          tool_use_id: use.id,
          content: sr ? JSON.stringify(compactForModel(req.query, sr)) : out.text.slice(0, 20_000),
          ...(out.ok ? {} : { is_error: true }),
        };
      }),
    );
    messages.push({ role: "user", content: results });
  }
  throw new Error("AI-analysen ble ikke ferdig innen grensen for antall runder.");
}

export function emptyUsage(): AiUsage {
  return { turns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
