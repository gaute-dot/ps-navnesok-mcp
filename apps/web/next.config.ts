import type { NextConfig } from "next";

const config: NextConfig = {
  // Arbeidsområdepakkene publiseres som TypeScript-kilde og kompileres av Next.
  transpilePackages: ["@navnesok/core", "@navnesok/engine", "@navnesok/mcp-servers"],
  poweredByHeader: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "search.patentstyret.no" }],
  },
};

export default config;
