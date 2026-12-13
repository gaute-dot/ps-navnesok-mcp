import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contrastProblems, contrastRatio, isFontFamily, resolveColors } from "@navnesok/core/theme";
import { MemoryStore } from "@navnesok/engine";
import { createSession, passwordMatches, sessionValid } from "@/lib/admin";
import { copyGoogleFont, FontCopyError, parseGoogleCss, readFontFile } from "@/lib/fonts";
import { cleanColors, parseSettings, themeCss } from "@/lib/settings";

const PASSWORD = "riktig-hemmelig-passord";
const env = { ADMIN_PASSWORD: PASSWORD } as NodeJS.ProcessEnv;

describe("tema", () => {
  it("regner kontrast etter WCAG", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBe(1);
  });
  it("standardfargene har nok kontrast", () => {
    expect(contrastProblems()).toEqual([]);
  });
  it("finner fargepar med for lav kontrast", () => {
    const p = contrastProblems({ "ps-black": "#eeeeee" });
    expect(p.map((x) => x.where)).toContain("Brødtekst på bakgrunnen");
  });
  it("bruker standard for ugyldige verdier", () => {
    expect(resolveColors({ "ps-bg": "red" })["ps-bg"]).toBe("#fffef5");
  });
  it("godtar bare enkle fontnavn", () => {
    expect(isFontFamily("Source Sans 3")).toBe(true);
    expect(isFontFamily('Inter";}body{display:none')).toBe(false);
    expect(isFontFamily("")).toBe(false);
  });
});

describe("innstillinger", () => {
  it("lagrer bare kjente, gyldige farger som avviker fra standard", () => {
    expect(cleanColors({ "ps-bg": "#FFFFFF", "ps-black": "#212121", ukjent: "#000000", "ps-rust": "rød" })).toEqual({
      "ps-bg": "#ffffff",
    });
  });
  it("forkaster ugyldig font og ødelagt JSON", () => {
    expect(parseSettings("{ikke json")).toEqual({ colors: {} });
    const bad = parseSettings(
      JSON.stringify({ colors: {}, font: { family: "x;}", id: "0123456789abcdef", faces: [{ weight: "400", style: "normal", index: 0 }] } }),
    );
    expect(bad.font).toBeUndefined();
    const face = parseSettings(
      JSON.stringify({
        colors: {},
        font: {
          family: "Inter",
          id: "0123456789abcdef",
          copiedAt: "2026-12-12",
          faces: [
            { weight: "400", style: "normal", index: 0, unicodeRange: "U+0000-00FF" },
            { weight: "400;}", style: "normal", index: 1 },
            { weight: "700", style: "normal", index: 2, unicodeRange: "U+0000;}body{}" },
          ],
        },
      }),
    );
    expect(face.font?.faces).toHaveLength(1);
  });
  it("lager CSS med farger og @font-face", () => {
    const css = themeCss({
      colors: { "ps-bg": "#ffffff" },
      font: { family: "Inter", id: "0123456789abcdef", copiedAt: "", faces: [{ weight: "400", style: "normal", index: 0, unicodeRange: "U+0000-00FF" }] },
    });
    expect(css).toContain("html:root{--ps-bg:#ffffff;");
    expect(css).toContain('--font:"Inter",var(--font-roboto)');
    expect(css).toContain("src:url(/api/font/0123456789abcdef/0)");
    expect(themeCss({ colors: {} })).not.toContain("html:root");
  });
});

const GOOGLE_CSS = `/* cyrillic */
@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: 400;
  src: url(https://fonts.gstatic.com/s/inter/cyr.woff2) format('woff2');
  unicode-range: U+0400-045F;
}
/* latin-ext */
@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: 400;
  src: url(https://fonts.gstatic.com/s/inter/ext.woff2) format('woff2');
  unicode-range: U+0100-02BA;
}
/* latin */
@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: 400;
  src: url(https://fonts.gstatic.com/s/inter/lat.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}
/* latin */
@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: 700;
  src: url(https://fonts.gstatic.com/s/inter/lat.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}
/* latin */
@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: 500;
  src: url(https://evil.example/lat.woff2) format('woff2');
}`;

const woff2 = () => new Uint8Array([0x77, 0x4f, 0x46, 0x32, 1, 2, 3]);

describe("kopiering av Google-font", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("leser bare filer fra fonts.gstatic.com", () => {
    const faces = parseGoogleCss(GOOGLE_CSS);
    expect(faces).toHaveLength(4);
    expect(faces.every((f) => f.url.startsWith("https://fonts.gstatic.com/"))).toBe(true);
  });

  it("lagrer latin og latin-ext én gang per fil og prøver færre vekter når fonten mangler noen", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      if (url.includes("400;500;700")) return new Response("", { status: 400 });
      if (url.startsWith("https://fonts.googleapis.com/")) return new Response(GOOGLE_CSS);
      return new Response(woff2());
    });
    const store = new MemoryStore();
    const font = await copyGoogleFont("Inter", store, new Date("2026-12-12T00:00:00Z"));
    expect(calls[1]).toContain("wght@400;700");
    expect(font.faces.map((f) => [f.weight, f.index])).toEqual([
      ["400", 0],
      ["400", 1],
      ["700", 1],
    ]);
    // To ulike filer lastet ned (latin-ext og latin), ikke kyrillisk.
    expect(calls.filter((u) => u.includes("gstatic"))).toHaveLength(2);
    expect((await readFontFile(store, font.id, "1"))?.subarray(0, 4).toString("latin1")).toBe("wOF2");
  });

  it("avviser filer som ikke er woff2 og fonter som ikke finnes", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      url.startsWith("https://fonts.googleapis.com/") ? new Response(GOOGLE_CSS) : new Response("<html>"),
    );
    await expect(copyGoogleFont("Inter", new MemoryStore())).rejects.toBeInstanceOf(FontCopyError);
    vi.stubGlobal("fetch", async () => new Response("", { status: 400 }));
    await expect(copyGoogleFont("Finnes Ikke", new MemoryStore())).rejects.toThrow(/Fant ikke fonten/);
    await expect(copyGoogleFont("x}", new MemoryStore())).rejects.toThrow(/Ugyldig fontnavn/);
  });

  it("leser ikke filer med ugyldig id", async () => {
    expect(await readFontFile(new MemoryStore(), "../settings", "0")).toBeNull();
  });
});

describe("adminøkt", () => {
  it("godtar riktig passord og en gyldig økt", () => {
    expect(passwordMatches(PASSWORD, env)).toBe(true);
    expect(passwordMatches("feil", env)).toBe(false);
    expect(sessionValid(createSession(Date.now(), env), Date.now(), env)).toBe(true);
  });
  it("avviser utløpte, endrede og gamle økter etter passordbytte", () => {
    const token = createSession(0, env);
    expect(sessionValid(token, 9 * 3600 * 1000, env)).toBe(false);
    const fresh = createSession(Date.now(), env);
    const [exp, sig] = fresh.split(".") as [string, string];
    // Første tegn i signaturen bærer alltid ekte biter.
    expect(sessionValid(`${exp}.${sig[0] === "A" ? "B" : "A"}${sig.slice(1)}`, Date.now(), env)).toBe(false);
    // Siste tegn har to ubrukte biter: en annen skrivemåte av de samme bytene avvises også.
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const last = alphabet.indexOf(sig.at(-1)!);
    const sameBytes = `${exp}.${sig.slice(0, -1)}${alphabet[last ^ 1]}`;
    expect(Buffer.from(sameBytes.split(".")[1]!, "base64url").equals(Buffer.from(sig, "base64url"))).toBe(true);
    expect(sessionValid(sameBytes, Date.now(), env)).toBe(false);
    expect(sessionValid(fresh, Date.now(), { ADMIN_PASSWORD: "et-helt-annet-passord" } as NodeJS.ProcessEnv)).toBe(false);
  });
  it("er av når passordet mangler eller er for kort", () => {
    expect(passwordMatches("", {} as NodeJS.ProcessEnv)).toBe(false);
    expect(passwordMatches("kort", { ADMIN_PASSWORD: "kort" } as NodeJS.ProcessEnv)).toBe(false);
  });
});

describe("admin-rutene", () => {
  let ip = 0;
  const ORIGIN = "http://x";
  const req = (path: string, init: RequestInit & { cookie?: string; origin?: string | null } = {}) => {
    const headers: Record<string, string> = { "content-type": "application/json", host: "x", "x-real-ip": `198.51.100.${++ip}` };
    if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
    if (init.cookie) headers.cookie = init.cookie;
    return new Request(`${ORIGIN}${path}`, { ...init, headers });
  };

  beforeEach(() => vi.stubEnv("ADMIN_PASSWORD", PASSWORD));
  afterEach(() => vi.unstubAllEnvs());

  async function login() {
    const { POST } = await import("@/app/api/admin/login/route");
    const res = await POST(req("/api/admin/login", { method: "POST", body: JSON.stringify({ password: PASSWORD }) }));
    expect(res.status).toBe(200);
    return res.headers.get("set-cookie")!.split(";")[0]!;
  }

  it("er av uten ADMIN_PASSWORD", async () => {
    vi.stubEnv("ADMIN_PASSWORD", "");
    const { GET } = await import("@/app/api/admin/settings/route");
    expect((await GET(req("/api/admin/settings", { origin: null }))).status).toBe(404);
  });

  it("avviser feil passord og setter HttpOnly-økt ved riktig", async () => {
    const { POST } = await import("@/app/api/admin/login/route");
    expect((await POST(req("/api/admin/login", { method: "POST", body: JSON.stringify({ password: "feil" }) }))).status).toBe(401);
    const res = await POST(req("/api/admin/login", { method: "POST", body: JSON.stringify({ password: PASSWORD }) }));
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Strict/);
  });

  it("begrenser antall innloggingsforsøk per IP", async () => {
    const { POST } = await import("@/app/api/admin/login/route");
    const attempt = () =>
      POST(
        new Request("http://x/api/admin/login", {
          method: "POST",
          body: JSON.stringify({ password: "feil" }),
          headers: { origin: ORIGIN, host: "x", "x-real-ip": "192.0.2.99" },
        }),
      );
    for (let i = 0; i < 10; i++) await attempt();
    expect((await attempt()).status).toBe(429);
  });

  it("krever innlogging og samme opprinnelse for å endre fargene", async () => {
    const { GET, PUT } = await import("@/app/api/admin/settings/route");
    expect((await GET(req("/api/admin/settings", { origin: null }))).status).toBe(401);
    const cookie = await login();
    const body = JSON.stringify({ colors: { "ps-bg": "#ffffff" } });
    expect((await PUT(req("/api/admin/settings", { method: "PUT", body, cookie, origin: "https://angriper.example" }))).status).toBe(403);
    const ok = await PUT(req("/api/admin/settings", { method: "PUT", body, cookie }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).settings.colors).toEqual({ "ps-bg": "#ffffff" });

    const { GET: css } = await import("@/app/api/theme.css/route");
    const sheet = await css();
    expect(sheet.headers.get("content-type")).toMatch(/text\/css/);
    expect(await sheet.text()).toContain("--ps-bg:#ffffff;");

    // Tilbake til standard.
    await PUT(req("/api/admin/settings", { method: "PUT", body: JSON.stringify({ colors: {} }), cookie }));
    expect(await (await css()).text()).not.toContain("--ps-bg");
  });

  it("gir 404 for ukjente fontfiler", async () => {
    const { GET } = await import("@/app/api/font/[id]/[index]/route");
    const res = await GET(new Request("http://x/api/font/0123456789abcdef/0"), { params: Promise.resolve({ id: "0123456789abcdef", index: "0" }) });
    expect(res.status).toBe(404);
  });
});
