import type { NextConfig } from "next";

/**
 * Sikkerhetshoder for alle sider og API-er.
 * Next.js setter inn små inline-skript ved oppstart av siden, derfor 'unsafe-inline' for skript;
 * all annen innlasting er begrenset til eget domene (og merkebilder fra Patentstyret).
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://search.patentstyret.no",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const config: NextConfig = {
  // Arbeidsområdepakkene publiseres som TypeScript-kilde og kompileres av Next.
  transpilePackages: ["@navnesok/core", "@navnesok/engine", "@navnesok/mcp-servers"],
  poweredByHeader: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "search.patentstyret.no" }],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
