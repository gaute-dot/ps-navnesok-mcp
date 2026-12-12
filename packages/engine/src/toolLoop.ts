import Anthropic from "@anthropic-ai/sdk";
import type { HubTool, McpHub, ToolCallOutcome } from "./hub";
import type { AiUsage } from "./types";

type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaTool = Anthropic.Beta.Messages.BetaTool;
type BetaContentBlock = Anthropic.Beta.Messages.BetaContentBlock;
type BetaToolUseBlock = Anthropic.Beta.Messages.BetaToolUseBlock;
type BetaToolResultBlockParam = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export const DEFAULT_MODEL = "claude-opus-5-5";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface AgentOptions {
  client?: Anthropic;
  model?: string;
  effort?: Effort;
  maxTurns?: number;
  signal?: AbortSignal;
}

export interface ToolLoopParams<T> {
  hub: McpHub;
  system: string;
  userMessage: string;
  /** JSON-skjemaet det endelige svaret skal følge. */
  schema: Record<string, unknown>;
  /** Validerer og tolker det endelige svaret; kaster ved feil format. */
  parse: (value: unknown) => T;
  /** Hvilke av hubens verktøy modellen får bruke. Standard: alle. */
  toolFilter?: (tool: HubTool) => boolean;
  /** Kalles før hvert verktøykall. */
  onToolUse?: (name: string, input: Record<string, unknown>) => void;
  /** Gjør om et verktøysvar til tekst til modellen (og kan sende det videre). Standard: verktøyets tekst. */
  formatResult?: (out: ToolCallOutcome) => string;
  /** Meldingen modellen får når runde-budsjettet er brukt opp. */
  finalPrompt?: string;
  defaultEffort?: Effort;
  defaultMaxTurns?: number;
  opts?: AgentOptions;
  usage: AiUsage;
}

/**
 * Felles tool-use-løkke mot Claude med MCP-verktøyene fra huben.
 * Alle verktøykall i samme tur kjøres parallelt, og alle svarene sendes i én melding.
 * Siste tur tvinger frem et svar (tool_choice: none). Svaret er strukturert JSON etter `schema`.
 */
export async function runToolLoop<T>(p: ToolLoopParams<T>): Promise<{ value: T; model: string }> {
  const opts = p.opts ?? {};
  const client = opts.client ?? new Anthropic();
  const model = opts.model ?? process.env.NAVNESOK_MODEL ?? DEFAULT_MODEL;
  const maxTurns = opts.maxTurns ?? p.defaultMaxTurns ?? 8;
  const effort = opts.effort ?? (process.env.NAVNESOK_EFFORT as Effort | undefined) ?? p.defaultEffort ?? "medium";

  const tools: BetaTool[] = p.hub
    .listTools()
    .filter(p.toolFilter ?? (() => true))
    .map((t) => ({
      name: t.qualifiedName,
      description: t.description,
      input_schema: { ...(t.inputSchema as Record<string, unknown>), type: "object" } as BetaTool["input_schema"],
    }));

  const messages: BetaMessageParam[] = [{ role: "user", content: p.userMessage }];

  for (let turn = 0; turn < maxTurns; turn++) {
    const lastTurn = turn === maxTurns - 1;
    if (lastTurn) {
      messages.push({
        role: "user",
        content: p.finalPrompt ?? "Budsjettet for verktøykall er brukt opp. Gi det endelige svaret nå.",
      });
    }

    const response = await client.beta.messages.create(
      {
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: p.system,
        ...(tools.length ? { tools } : {}),
        ...(lastTurn && tools.length ? { tool_choice: { type: "none" as const } } : {}),
        cache_control: { type: "ephemeral" },
        output_config: { effort, format: { type: "json_schema", schema: p.schema } },
        messages,
      },
      { signal: opts.signal },
    );

    p.usage.turns += 1;
    p.usage.inputTokens += response.usage?.input_tokens ?? 0;
    p.usage.outputTokens += response.usage?.output_tokens ?? 0;
    p.usage.cacheReadTokens += response.usage?.cache_read_input_tokens ?? 0;
    p.usage.cacheCreationTokens += response.usage?.cache_creation_input_tokens ?? 0;

    if (response.stop_reason === "refusal") throw new Error("AI-modellen avslo forespørselen.");
    if (response.stop_reason === "max_tokens") throw new Error("AI-svaret ble avkortet (max_tokens).");

    const toolUses = response.content.filter((b: BetaContentBlock): b is BetaToolUseBlock => b.type === "tool_use");
    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      const text = response.content
        .filter((b: BetaContentBlock): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      return { value: p.parse(safeJson(text)), model: response.model };
    }

    messages.push({ role: "assistant", content: response.content });
    p.usage.toolCalls += toolUses.length;

    const results: BetaToolResultBlockParam[] = await Promise.all(
      toolUses.map(async (use): Promise<BetaToolResultBlockParam> => {
        const input = (use.input ?? {}) as Record<string, unknown>;
        p.onToolUse?.(use.name, input);
        const out = await p.hub.callQualified(use.name, input);
        return {
          type: "tool_result",
          tool_use_id: use.id,
          content: (p.formatResult ?? ((o) => o.text))(out).slice(0, 20_000),
          ...(out.ok ? {} : { is_error: true }),
        };
      }),
    );
    messages.push({ role: "user", content: results });
  }
  throw new Error("AI-analysen ble ikke ferdig innen grensen for antall runder.");
}

export function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
