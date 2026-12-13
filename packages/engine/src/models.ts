/**
 * Claude-modellene admin kan velge mellom. Prisene er per million tokens (inn / ut), desember 2026.
 * Opus 5.5 er standard. Modellene uten serverside-fallback får ikke fallbacks-parameteren.
 */
export interface ClaudeModel {
  id: string;
  label: string;
  /** Kort beskrivelse til adminsiden. */
  note: string;
  priceIn: number;
  priceOut: number;
  /** Lesing fra prompt-cachen, per million tokens. */
  priceCacheRead: number;
  /** Støtter fallbacks: "default" (ny modell overtar hvis forespørselen avslås). */
  serverFallback: boolean;
}

export const CLAUDE_MODELS: ClaudeModel[] = [
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    note: "Standard. God juridisk vurdering til moderat pris.",
    priceIn: 4,
    priceOut: 20,
    priceCacheRead: 0.2,
    serverFallback: true,
  },
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    note: "Raskere og halv pris. Litt mindre grundig i vanskelige vurderinger.",
    priceIn: 2,
    priceOut: 10,
    priceCacheRead: 0.1,
    serverFallback: true,
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    note: "Svært billig og rask. Egnet for klasseforslag, svakere på forvekslingsvurdering.",
    priceIn: 0.1,
    priceOut: 0.5,
    // Antatt 10 % av inn-prisen; ikke en publisert pris.
    priceCacheRead: 0.01,
    serverFallback: false,
  },
  {
    id: "claude-fable-5-2",
    label: "Claude Fable 5.2",
    note: "Mest kapabel, men dobbel pris av Opus og lengre svartid.",
    priceIn: 8,
    priceOut: 40,
    priceCacheRead: 0.2,
    serverFallback: true,
  },
];

export const DEFAULT_MODEL = "claude-opus-5-5";

export function claudeModel(id: string | undefined): ClaudeModel | undefined {
  return CLAUDE_MODELS.find((m) => m.id === id);
}

export function isClaudeModel(id: unknown): id is string {
  return typeof id === "string" && CLAUDE_MODELS.some((m) => m.id === id);
}

/**
 * fallbacks-parameteren for modellen. Ukjente modeller (f.eks. satt med NAVNESOK_MODEL) får den
 * bare hvis navnet tilhører en familie som støtter den.
 */
export function supportsServerFallback(id: string): boolean {
  const known = claudeModel(id);
  if (known) return known.serverFallback;
  return !/haiku/.test(id);
}

export interface TokenCounts {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/**
 * Anslått kostnad i USD for en Claude-modell. Skriving til cachen regnes som 1,25 × inn-prisen.
 * Gir undefined for modeller uten kjent pris (andre leverandører).
 */
export function estimateCostUsd(model: string, t: TokenCounts): number | undefined {
  const m = claudeModel(model);
  if (!m) return undefined;
  return (t.input * m.priceIn + t.output * m.priceOut + t.cacheRead * m.priceCacheRead + t.cacheWrite * m.priceIn * 1.25) / 1_000_000;
}
