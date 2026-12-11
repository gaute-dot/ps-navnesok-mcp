/**
 * Kjører et ekte navnesøk fra kommandolinjen og skriver hendelsene:
 *   npm run smoke -- "Fjellbris"
 * Bak en proxy på Node 22: NODE_USE_ENV_PROXY=1 npm run smoke -- "Fjellbris"
 */
import { getHub, runSearch, validateRequest } from "@navnesok/engine";

const query = process.argv.slice(2).join(" ") || "Fjellbris";
const hub = await getHub();
await runSearch(validateRequest({ query }), (e) => {
  if (e.type === "source") {
    console.log(`[${e.via}] ${e.source} «${e.query}»: ${e.ok ? `${e.hits.length} treff` : `feil: ${e.error}`}`);
    for (const h of e.hits.filter((x) => x.risk !== "none").slice(0, 5)) {
      console.log(`    ${h.risk.padEnd(6)} ${"name" in h ? h.name : h.domain} (${h.similarity.reason})`);
    }
  } else if (e.type === "analysis") {
    console.log("\nAI-vurdering:", JSON.stringify(e.analysis, null, 2));
  } else if (e.type !== "status") {
    console.log(JSON.stringify(e));
  }
}, { hub });
await hub.close();
