import { ProviderHttpError, type ProviderConfig } from "./providers";
import { executeToolCalls, type ToolLoopParams } from "./toolLoop";

/** Meldinger i det OpenAI-kompatible formatet (bare feltene vi bruker). */
type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

interface ChatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface ChatResponse {
  model?: string;
  choices?: { message?: { content?: string | null; tool_calls?: ChatToolCall[] }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/** Tidsgrense per kall. Lokale modeller kan være trege. */
const REQUEST_TIMEOUT_MS = 120_000;

/**
 * Henter JSON-svaret fra modellens tekst. Tåler kodeblokker, tankeblokker (<think>) og tekst rundt.
 * Gir undefined hvis det ikke finnes et JSON-objekt.
 */
export function extractJson(text: string): unknown {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

async function chat(
  cfg: ProviderConfig,
  body: Record<string, unknown>,
  signal: AbortSignal | undefined,
): Promise<ChatResponse> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  // Svarteksten kan inneholde detaljer om kontoen; bare statuskoden går videre.
  if (!res.ok) throw new ProviderHttpError(res.status, cfg.id);
  return (await res.json()) as ChatResponse;
}

/**
 * Samme tool-use-løkke som for Claude, mot et OpenAI-kompatibelt API (OpenAI, Mistral, Groq,
 * OpenRouter, Ollama, LM Studio, vLLM). Skjemaet for svaret står i systemprompten, siden ikke alle
 * leverandører støtter strukturert svar sammen med verktøy. Svaret valideres; er det ugyldig, får
 * modellen ett forsøk til.
 */
export async function runOpenAiToolLoop<T>(
  p: ToolLoopParams<T>,
  cfg: ProviderConfig,
  model: string,
): Promise<{ value: T; model: string }> {
  const opts = p.opts ?? {};
  const maxTurns = opts.maxTurns ?? p.defaultMaxTurns ?? 8;
  const tools = p.hub
    .listTools()
    .filter(p.toolFilter ?? (() => true))
    .map((t) => ({
      type: "function" as const,
      function: {
        name: t.qualifiedName,
        description: t.description,
        parameters: { ...(t.inputSchema as Record<string, unknown>), type: "object" },
      },
    }));

  const system = [
    p.system,
    "Når du er ferdig, svar med ett JSON-objekt som følger dette JSON-skjemaet, uten annen tekst før eller etter:",
    JSON.stringify(p.schema),
  ].join("\n\n");
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: p.userMessage },
  ];
  const budget = { used: 0 };
  let repaired = false;
  let servedBy = model;

  const call = async (withTools: boolean) => {
    const response = await chat(
      cfg,
      {
        model,
        messages,
        max_tokens: 16000,
        ...(withTools && tools.length ? { tools, tool_choice: "auto" } : {}),
      },
      opts.signal,
    );
    p.usage.turns += 1;
    p.usage.inputTokens += response.usage?.prompt_tokens ?? 0;
    p.usage.outputTokens += response.usage?.completion_tokens ?? 0;
    if (response.model) servedBy = response.model;
    const choice = response.choices?.[0];
    if (!choice?.message) throw new Error("Tomt svar fra AI-leverandøren.");
    if (choice.finish_reason === "length") throw new Error("AI-svaret ble avkortet (max_tokens).");
    return choice.message;
  };

  /** Tolker et ferdig svar. Gir verdien, eller feilmeldingen modellen skal få ved nytt forsøk. */
  const tryParse = (text: string): { ok: true; value: T } | { ok: false; error: string } => {
    const json = extractJson(text);
    if (json === undefined) return { ok: false, error: "Svaret inneholdt ikke et JSON-objekt." };
    try {
      return { ok: true, value: p.parse(json) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Svaret fulgte ikke skjemaet." };
    }
  };

  for (let turn = 0; turn < maxTurns; turn++) {
    const lastTurn = turn === maxTurns - 1;
    if (lastTurn) {
      messages.push({
        role: "user",
        content: p.finalPrompt ?? "Budsjettet for verktøykall er brukt opp. Gi det endelige svaret nå.",
      });
    }
    const message = await call(!lastTurn);
    const toolCalls = message.tool_calls ?? [];

    if (!toolCalls.length || lastTurn) {
      const text = message.content ?? "";
      let parsed = tryParse(text);
      if (!parsed.ok && !repaired) {
        // Ett nytt forsøk: modellen får vite hva som var galt.
        repaired = true;
        messages.push({ role: "assistant", content: text });
        messages.push({ role: "user", content: `${parsed.error} Svar bare med JSON-objektet etter skjemaet, uten annen tekst.` });
        parsed = tryParse((await call(false)).content ?? "");
      }
      if (!parsed.ok) throw new Error("AI-svaret hadde ikke forventet format.");
      return { value: parsed.value, model: servedBy };
    }

    messages.push({ role: "assistant", content: message.content ?? null, tool_calls: toolCalls });
    const outcomes = await executeToolCalls(
      p,
      toolCalls.map((c) => ({ id: c.id, name: c.function.name, input: parseArguments(c.function.arguments) })),
      budget,
    );
    for (const o of outcomes) {
      messages.push({ role: "tool", tool_call_id: o.id, content: o.isError ? `Feil: ${o.content}` : o.content });
    }
  }
  throw new Error("AI-analysen ble ikke ferdig innen grensen for antall runder.");
}

/** Verktøyargumentene kommer som en JSON-streng. Ugyldig JSON gir tomme argumenter, så verktøyet svarer med en feil. */
function parseArguments(raw: string | undefined): Record<string, unknown> {
  try {
    const value = JSON.parse(raw || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
