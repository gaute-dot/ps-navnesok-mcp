import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Samme alias som Next-appen, så route-handlerne kan testes direkte.
    alias: { "@": fileURLToPath(new URL("./apps/web", import.meta.url)) },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["packages/*/src/**/*.ts", "apps/web/app/api/**/*.ts", "apps/web/lib/**/*.ts"],
      exclude: ["**/*.d.ts", "packages/*/src/bin.ts"],
      reporter: ["text-summary", "text", "html"],
    },
  },
});
