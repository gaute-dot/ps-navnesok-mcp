/**
 * AI-leverandørene navnesøket kan bruke. Claude (Anthropic) er standard. De andre snakker det
 * OpenAI-kompatible formatet (/chat/completions med verktøy).
 *
 * Adresse og nøkkel kommer bare fra miljøvariabler, aldri fra adminsiden: admin velger blant
 * leverandørene som er satt opp, så serveren kan ikke bli bedt om å kalle vilkårlige adresser.
 */

export type ProviderId = "anthropic" | "openai" | "mistral" | "groq" | "openrouter" | "local";

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  /** Miljøvariabelen med API-nøkkelen. */
  keyEnv?: string;
  /** Fast adresse til API-et (OpenAI-kompatibelt, uten /chat/completions). */
  baseUrl?: string;
  /** Miljøvariabelen med adressen, for lokale modeller. */
  baseUrlEnv?: string;
  /** Eksempler på modellnavn, vises som hjelp på adminsiden. */
  examples: string[];
  note: string;
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "anthropic",
    label: "Anthropic (Claude)",
    keyEnv: "ANTHROPIC_API_KEY",
    examples: ["claude-opus-5-5"],
    note: "Standard. Bygget og testet for Claude.",
  },
  {
    id: "openai",
    label: "OpenAI",
    keyEnv: "OPENAI_API_KEY",
    baseUrl: "https://api.openai.com/v1",
    examples: [],
    note: "OpenAIs egne modeller.",
  },
  {
    id: "mistral",
    label: "Mistral",
    keyEnv: "MISTRAL_API_KEY",
    baseUrl: "https://api.mistral.ai/v1",
    examples: [],
    note: "Europeisk leverandør, også åpne modeller.",
  },
  {
    id: "groq",
    label: "Groq",
    keyEnv: "GROQ_API_KEY",
    baseUrl: "https://api.groq.com/openai/v1",
    examples: [],
    note: "Rask kjøring av åpne modeller (Llama, Qwen m.fl.).",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    keyEnv: "OPENROUTER_API_KEY",
    baseUrl: "https://openrouter.ai/api/v1",
    examples: [],
    note: "Én nøkkel til mange leverandører og åpne modeller.",
  },
  {
    id: "local",
    label: "Lokal modell (Ollama, LM Studio, vLLM)",
    keyEnv: "LOCAL_AI_API_KEY",
    baseUrlEnv: "LOCAL_AI_BASE_URL",
    examples: [],
    note: "En modell på din egen maskin eller server. Virker bare når appen kan nå adressen, ikke fra Vercel til localhost.",
  },
];

export interface ProviderConfig {
  id: ProviderId;
  /** Adressen til det OpenAI-kompatible API-et. Tom for Anthropic (SDK-en vet adressen). */
  baseUrl: string;
  apiKey?: string;
}

export interface ModelRef {
  provider: ProviderId;
  model: string;
}

export function providerInfo(id: unknown): ProviderInfo | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

export function isProviderId(id: unknown): id is ProviderId {
  return Boolean(providerInfo(id));
}

/** Modellnavn hos en OpenAI-kompatibel leverandør, f.eks. «gpt-5.1», «llama3.3:70b» eller «qwen/qwen3-32b». */
export function isModelName(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,99}$/.test(value);
}

function anthropicConfigured(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE);
}

/** Adressen til en lokal modell: http(s), uten brukernavn eller passord i adressen. */
function localBaseUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return undefined;
    return url.toString().replace(/\/$/, "");
  } catch {
    return undefined;
  }
}

/** Oppsettet for en leverandør, eller undefined hvis den ikke er satt opp (eller AI er slått av). */
export function providerConfig(id: ProviderId, env: NodeJS.ProcessEnv = process.env): ProviderConfig | undefined {
  if (env.NAVNESOK_DISABLE_AI === "1") return undefined;
  const info = providerInfo(id);
  if (!info) return undefined;
  if (id === "anthropic") return anthropicConfigured(env) ? { id, baseUrl: "" } : undefined;
  const apiKey = info.keyEnv ? env[info.keyEnv] || undefined : undefined;
  if (id === "local") {
    const baseUrl = localBaseUrl(env[info.baseUrlEnv!]);
    return baseUrl ? { id, baseUrl, apiKey } : undefined;
  }
  return apiKey && info.baseUrl ? { id, baseUrl: info.baseUrl, apiKey } : undefined;
}

export function providerAvailable(id: ProviderId, env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(providerConfig(id, env));
}

/** Navnet på en modell i logger, cachenøkler og helsesjekken: Claude-modeller uten prefiks, andre som «leverandør:modell». */
export function modelLabel(ref: ModelRef): string {
  return ref.provider === "anthropic" ? ref.model : `${ref.provider}:${ref.model}`;
}

/** Feil fra en OpenAI-kompatibel leverandør. Bare statuskoden tas vare på, ikke svarteksten. */
export class ProviderHttpError extends Error {
  constructor(
    readonly status: number,
    readonly provider: ProviderId,
  ) {
    super(`${provider} svarte ${status}`);
    this.name = "ProviderHttpError";
  }
}
