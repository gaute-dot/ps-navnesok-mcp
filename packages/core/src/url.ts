/**
 * Lenker fra eksterne kilder (registrene, og via cachen og rapporten tilbake fra nettleseren)
 * brukes bare hvis de er https og peker til en vertsnavn vi forventer.
 */
export function safeHttpsUrl(value: unknown, allowedHosts: RegExp): string | undefined {
  if (typeof value !== "string" || value.length > 2000) return undefined;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) return undefined;
    return allowedHosts.test(u.hostname) ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Patentstyrets egne nettsteder (search., services., www. osv.). */
export const PATENTSTYRET_HOSTS = /^([a-z0-9-]+\.)*patentstyret\.no$/i;
/** Brønnøysundregistrene. */
export const BRREG_HOSTS = /^([a-z0-9-]+\.)*brreg\.no$/i;
