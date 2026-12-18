"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";

/** En adresse som kan markeres og kopieres med én knapp. */
export function CopyField({ value, label, id }: { value: string; label: string; id: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Uten tilgang til utklippstavlen kan adressen markeres i feltet.
      (document.getElementById(id) as HTMLInputElement | null)?.select();
    }
  };
  return (
    <div className="copy-field">
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <input id={id} type="text" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn btn--secondary btn--small" onClick={copy}>
        {copied ? t.copied : t.copyAddress}
      </button>
      <span role="status" className="visually-hidden">
        {copied ? t.copied : ""}
      </span>
    </div>
  );
}
