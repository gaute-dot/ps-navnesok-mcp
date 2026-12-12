"use client";

import { useCallback, useRef, useState } from "react";
import type { RiskLevel, ScoredHit } from "@navnesok/core";
import type { AbsoluteAssessment, Analysis, SearchEvent, SearchRequest } from "@navnesok/engine";

/** Et treff slik siden viser det: med hvilket søk som fant det. */
export type Hit = ScoredHit & { via: "baseline" | "ai" };

export interface SourceState {
  ok: boolean;
  error?: string;
  queries: string[];
  /** Minst ett søk mot kilden ga flere treff enn som ble hentet. */
  truncated?: boolean;
  /** Merknader fra kilden, f.eks. at bare de første treffene vises. */
  notes?: string[];
}

export interface SearchState {
  phase: "idle" | "baseline" | "ai" | "done" | "error";
  request?: SearchRequest;
  hits: Map<string, Hit>;
  sources: Record<string, SourceState>;
  activity: string[];
  analysis?: Analysis;
  /** Regelbasert særpregssjekk (absolutte hindre). */
  absolute?: AbsoluteAssessment;
  model?: string;
  overallRisk?: RiskLevel;
  relativeRisk?: RiskLevel;
  absoluteRisk?: RiskLevel;
  aiUsed?: boolean;
  errors: string[];
  durationMs?: number;
  cached?: boolean;
}

const initial = (): SearchState => ({ phase: "idle", hits: new Map(), sources: {}, activity: [], errors: [] });

const TOOL_LABELS: Record<string, string> = {
  search_trademarks: "Søker i varemerkeregisteret",
  search_companies: "Søker i Enhetsregisteret",
  get_company: "Henter foretak",
  check_no_domains: "Sjekker .no-domener",
  check_name_as_no_domain: "Sjekker .no-domener",
  check_domains: "Sjekker andre toppdomener",
  check_distinctiveness: "Sjekker særpreg",
  get_nice_class: "Slår opp klasse",
  search_goods_services: "Søker i varer og tjenester",
};

function describeTool(tool: string, input: Record<string, unknown>): string {
  const name = tool.split("__").pop() ?? tool;
  const label = TOOL_LABELS[name] ?? `Kaller ${name}`;
  const arg =
    input.text ?? input.name ?? input.label ?? input.query ?? input.class ?? (Array.isArray(input.domains) ? input.domains.join(", ") : "");
  return arg ? `${label}: «${String(arg)}»` : label;
}

function reduce(state: SearchState, e: SearchEvent): SearchState {
  switch (e.type) {
    case "status":
      return { ...state, phase: e.phase === "done" ? state.phase : e.phase };
    case "source": {
      const hits = new Map(state.hits);
      for (const h of e.hits) {
        const prev = hits.get(h.id);
        if (!prev || h.similarity.score > prev.similarity.score) hits.set(h.id, { ...h, via: prev?.via ?? e.via });
      }
      const prevSource = state.sources[e.source];
      const ok = (prevSource?.ok ?? false) || e.ok;
      const sources = {
        ...state.sources,
        [e.source]: {
          ok,
          // Vis feilen bare hvis kilden ikke har svart på noen av søkene.
          error: ok ? undefined : (e.error ?? prevSource?.error),
          queries: [...(prevSource?.queries ?? []), e.query],
          truncated: Boolean(prevSource?.truncated || e.truncated),
          notes: e.note
            ? [...new Set([...(prevSource?.notes ?? []), e.via === "baseline" ? e.note : `«${e.query}»: ${e.note}`])].slice(0, 5)
            : prevSource?.notes,
        },
      };
      return { ...state, hits, sources };
    }
    case "tool":
      return { ...state, activity: [...state.activity, describeTool(e.tool, e.input)] };
    case "absolute":
      return { ...state, absolute: e.assessment };
    case "analysis":
      return { ...state, analysis: e.analysis, model: e.model };
    case "error":
      return { ...state, errors: [...state.errors, e.message], phase: e.recoverable ? state.phase : "error" };
    case "done":
      return {
        ...state,
        phase: "done",
        overallRisk: e.overallRisk,
        relativeRisk: e.relativeRisk,
        absoluteRisk: e.absoluteRisk,
        aiUsed: e.aiUsed,
        durationMs: e.durationMs,
        cached: e.cached,
      };
  }
}

export function useSearch() {
  const [state, setState] = useState<SearchState>(initial);
  const abortRef = useRef<AbortController | null>(null);

  const search = useCallback(async (request: SearchRequest) => {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    setState({ ...initial(), phase: "baseline", request });

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal: abort.signal,
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Søket feilet (${res.status})`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        const events = lines.filter(Boolean).map((l) => JSON.parse(l) as SearchEvent);
        if (events.length) setState((s) => events.reduce(reduce, s));
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setState((s) => ({ ...s, phase: "error", errors: [...s.errors, (e as Error).message] }));
    }
  }, []);

  return { state, search };
}
