// Tilgjengelighet (WCAG 2.1 AA, og 2.2 AA der axe kan sjekke det) med axe-core i Chromium.
// Sjekker forsiden (med klasseforslag og «Kilder og vurdering» åpne), resultatsiden (begge fanene
// i «Alle treff»), siden om KI-assistenter og adminsiden, på mobil og stor skjerm.
//
// Bruk: start appen, så
//   BASE_URL=http://localhost:3000 ADMIN_PASSWORD=… node scripts/check-a11y.mjs
// Uten ADMIN_PASSWORD hoppes adminsiden over.
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const failures = [];

async function audit(page, label) {
  await page.addScriptTag({ path: axePath });
  const result = await page.evaluate(async (tags) => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"] });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")}: ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`),
      count: v.nodes.length,
    }));
  }, TAGS);
  console.log(`${label}: ${result.length ? `${result.length} brudd` : "ok"}`);
  for (const v of result) failures.push({ label, ...v });
}

const browser = await chromium.launch();
try {
  for (const [name, viewport] of [["mobil", { width: 360, height: 800 }], ["stor skjerm", { width: 1280, height: 900 }]]) {
    // Norsk nettleser, så forsiden ikke sendes videre til /en.
    const page = await browser.newPage({ viewport, locale: "nb-NO" });
    await page.goto(`${base}/`);
    await audit(page, `${name}, forside`);

    await page.fill("textarea", "kafé som selger kaffe og kaker");
    await page.getByRole("button", { name: "Foreslå klasser" }).click();
    // Musen bort fra knappen, så axe ikke måler fargen midt i overgangen til hover.
    await page.mouse.move(0, 0);
    await page.locator(".class-suggestions").waitFor({ timeout: 30_000 });
    await page.locator("details.advanced summary").click();
    await audit(page, `${name}, forside med klasseforslag`);

    await page.goto(`${base}/?q=Fjellbris&klasser=30,43&kilder=brreg,norid,domains&ai=0`);
    await page.getByText("Kopier lenke til søket").waitFor({ timeout: 90_000 });
    await audit(page, `${name}, resultat`);
    const tab = page.getByRole("tab", { name: /Foretaksnavn/ });
    if (await tab.count()) {
      await tab.click();
      await audit(page, `${name}, resultat, fanen Foretaksnavn`);
    }

    // Engelsk side. Klasse 9 har den lengste overskriften fra WIPO.
    await page.goto(`${base}/en`);
    await audit(page, `${name}, engelsk forside`);
    await page.goto(`${base}/en?q=Fjellbris&klasser=9,30&kilder=brreg,norid,domains&ai=0`);
    await page.getByText("Copy link to this search").waitFor({ timeout: 90_000 });
    await audit(page, `${name}, engelsk resultat`);

    // Siden om KI-assistenter (MCP), på begge språk.
    await page.goto(`${base}/ki-assistent`);
    await audit(page, `${name}, KI-assistent`);
    await page.goto(`${base}/en/ai-assistant`);
    await audit(page, `${name}, engelsk KI-assistent`);

    if (process.env.ADMIN_PASSWORD) {
      await page.goto(`${base}/admin`);
      await audit(page, `${name}, admin, innlogging`);
      await page.fill('input[type="password"]', process.env.ADMIN_PASSWORD);
      await page.keyboard.press("Enter");
      await page.locator("#models-title").waitFor();
      await page.locator("details.admin-usage-days summary").click().catch(() => undefined);
      await audit(page, `${name}, admin`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error("");
  for (const f of failures) {
    console.error(`[${f.impact}] ${f.label}: ${f.id}: ${f.help} (${f.count} steder)`);
    for (const n of f.nodes) console.error(`    ${n}`);
  }
  process.exit(1);
}
