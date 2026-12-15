"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@navnesok/core/i18n";

type SnNames = typeof import("@navnesok/core/sn");

let loaded: SnNames | undefined;

/**
 * Engelske navn på næringskoder og organisasjonsformer (fra SSB). Lastes bare
 * på engelske sider, så norske sider slipper å hente dataene.
 */
export function useSnNames(lang: Lang): SnNames | undefined {
  const [names, setNames] = useState<SnNames | undefined>(lang === "en" ? loaded : undefined);
  useEffect(() => {
    if (lang !== "en") return setNames(undefined);
    if (loaded) return setNames(loaded);
    let live = true;
    import("@navnesok/core/sn").then((m) => {
      loaded = m;
      if (live) setNames(m);
    });
    return () => {
      live = false;
    };
  }, [lang]);
  return names;
}
