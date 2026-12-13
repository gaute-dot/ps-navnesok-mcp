import type { Lang } from "@navnesok/core/i18n";

/**
 * Språket nettleseren foretrekker, ut fra Accept-Language. Engelsk bare når engelsk står
 * høyere enn norsk (nb, nn, no); alt annet, og ingen header, gir norsk.
 */
export function preferredLang(header: string | null | undefined): Lang {
  if (!header) return "nb";
  let en = -1;
  let no = -1;
  for (const part of header.split(",")) {
    const [tag = "", ...params] = part.trim().toLowerCase().split(";");
    const qParam = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    const q = qParam ? Number(qParam.slice(2)) : 1;
    if (!Number.isFinite(q) || q <= 0) continue;
    const base = tag.split("-")[0];
    if (base === "en") en = Math.max(en, q);
    if (base === "nb" || base === "nn" || base === "no") no = Math.max(no, q);
  }
  return en > no ? "en" : "nb";
}
