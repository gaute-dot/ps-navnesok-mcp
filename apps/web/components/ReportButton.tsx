"use client";

import { useState } from "react";
import type { SearchState } from "./useSearch";
import { apiPath, useLang, useT } from "@/lib/i18n";

/** Laster ned søket som PDF. Rapporten lages på serveren av resultatet som allerede vises. */
export function ReportButton({ state, terms }: { state: SearchState; terms: Record<number, string[]> }) {
  const lang = useLang();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  if (state.phase !== "done" || !state.request) return null;
  const request = state.request;

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const conflictIds = new Set(state.analysis?.conflicts.map((c) => c.hitId));
      // Bare treffene rapporten bruker: varemerker og foretak med risiko, og alle domener.
      const hits = [...state.hits.values()]
        .filter((h) => h.source === "norid" || h.source === "domains" || h.risk !== "none" || conflictIds.has(h.id))
        .slice(0, 200)
        .map(({ via: _via, ...h }) => {
          // Varefortegnelsen og bildelenken brukes ikke i rapporten.
          const { goods: _g, imageUrl: _i, ...rest } = h as typeof h & { goods?: unknown; imageUrl?: unknown };
          return rest;
        });
      const res = await fetch(apiPath("/api/report", lang), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: request.query,
          description: request.description,
          classes: request.niceClasses ?? [],
          terms,
          overallRisk: state.overallRisk ?? "none",
          relativeRisk: state.relativeRisk ?? "none",
          absoluteRisk: state.absoluteRisk ?? "none",
          absolute: state.absolute,
          analysis: state.analysis,
          meanings: state.meanings ?? undefined,
          model: state.model,
          hits,
          errors: state.errors.slice(0, 20),
          sources: Object.fromEntries(
            Object.entries(state.sources)
              .filter(([k]) => ["patentstyret", "brreg", "norid", "domains"].includes(k))
              .map(([k, v]) => [k, { ok: v.ok, truncated: v.truncated }]),
          ),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? t.reportFailedCode(res.status));
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "navnesok.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.reportFailed);
    } finally {
      setBusy(false);
    }
  };

  /** Kopierer lenken til søket. Adressen følger alltid søket som vises. */
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(null), 4000);
  };

  return (
    <div className="report-action">
      <button type="button" className="btn btn--secondary btn--small" onClick={download} disabled={busy}>
        {busy ? t.makingReport : t.downloadReport}
      </button>
      <button type="button" className="btn btn--secondary btn--small" onClick={copyLink}>
        {t.copyLink}
      </button>
      <span role="status" className="hint">
        {copied === "ok" ? t.linkCopied : copied === "failed" ? t.linkFailed : ""}
      </span>
      {error && <span className="notice notice--error">{error}</span>}
    </div>
  );
}
