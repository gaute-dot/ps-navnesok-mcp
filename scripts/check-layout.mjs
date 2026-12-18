// Sjekker at sidene passer på smale mobilskjermer: ingen side bredere enn skjermen, og ingen
// skjemafelt med tekst under 16 px (da zoomer iPhone inn når feltet trykkes på).
//
// Bruk: start appen (npm run build && npm start -w @navnesok/web), så
//   BASE_URL=http://localhost:3000 ADMIN_PASSWORD=… node scripts/check-layout.mjs
// Uten ADMIN_PASSWORD hoppes adminsiden over. Resultatsiden gjør et ekte søk uten AI mot
// Enhetsregisteret og domeneregistrene.
import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const widths = [320, 360];
const problems = [];

function audit() {
  const vw = document.documentElement.clientWidth;
  const wide = [];
  const small = [];
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (cs.display === "none" || cs.visibility === "hidden" || r.width === 0 || el.closest(".visually-hidden")) continue;
    if (r.right > vw + 1) wide.push(`${el.tagName.toLowerCase()}.${[...el.classList].join(".")} (${Math.round(r.right)} px)`);
    const field = el.matches("select, textarea, input:not([type=checkbox]):not([type=radio]):not([type=color])");
    if (field && parseFloat(cs.fontSize) < 16) small.push(`${el.tagName.toLowerCase()}#${el.id || "?"} (${cs.fontSize})`);
  }
  return { vw, scrollWidth: document.documentElement.scrollWidth, wide: [...new Set(wide)].slice(0, 5), small: [...new Set(small)].slice(0, 5) };
}

const browser = await chromium.launch();
try {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, locale: "nb-NO" });
    const check = async (label) => {
      const a = await page.evaluate(audit);
      if (a.scrollWidth > a.vw) problems.push(`${width}px ${label}: siden er ${a.scrollWidth} px bred. Bredest: ${a.wide.join(", ")}`);
      if (a.small.length) problems.push(`${width}px ${label}: felt under 16 px: ${a.small.join(", ")}`);
      console.log(`${width}px ${label}: ${a.scrollWidth <= a.vw && !a.small.length ? "ok" : "FEIL"}`);
    };

    await page.goto(`${base}/`);
    await check("forside");

    await page.goto(`${base}/?q=Fjellbris&klasser=30,43&kilder=brreg,norid,domains&ai=0`);
    await page.getByText("Kopier lenke til søket").waitFor({ timeout: 90_000 });
    await check("resultat");

    await page.goto(`${base}/en`);
    await check("engelsk forside");
    await page.goto(`${base}/en?q=Fjellbris&klasser=9,30&kilder=brreg,norid,domains&ai=0`);
    await page.getByText("Copy link to this search").waitFor({ timeout: 90_000 });
    await check("engelsk resultat");

    await page.goto(`${base}/ki-assistent`);
    await check("KI-assistent");
    await page.goto(`${base}/en/ai-assistant`);
    await check("engelsk KI-assistent");

    if (process.env.ADMIN_PASSWORD) {
      await page.goto(`${base}/admin`);
      await check("admin, innlogging");
      await page.fill('input[type="password"]', process.env.ADMIN_PASSWORD);
      await page.keyboard.press("Enter");
      await page.locator("#models-title").waitFor();
      await check("admin");
    }
    await page.close();
  }
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
