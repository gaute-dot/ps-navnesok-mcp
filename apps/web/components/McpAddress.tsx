"use client";

import { useEffect, useState } from "react";
import { CopyField } from "./CopyField";

/**
 * Nettstedets adresse til første tegning: SITE_URL eller Vercels produksjonsadresse, satt ved bygging.
 * Siden kan da forbli statisk.
 */
const BUILD_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? "";

/** MCP-adressen (…/api/mcp) med en kopier-knapp. Bruker adressen siden faktisk ble åpnet fra. */
export function McpAddress({ id, label }: { id: string; label: string }) {
  const [origin, setOrigin] = useState(BUILD_ORIGIN);
  useEffect(() => setOrigin(window.location.origin), []);
  return <CopyField id={id} value={`${origin.replace(/\/+$/, "")}/api/mcp`} label={label} />;
}
