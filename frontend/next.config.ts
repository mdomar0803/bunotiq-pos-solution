import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

/**
 * The backend API base, when `NEXT_PUBLIC_API_BASE` names a separately
 * hosted API (for example `https://api.example.com/api/v1`).
 *
 * The browser never calls this origin directly. Next.js proxies `/api/v1/*`
 * to it server-side, so the browser sees a single origin and the session
 * cookie stays first-party (which private/incognito windows require).
 */
function configuredApiBase(): string | null {
  const base = process.env.NEXT_PUBLIC_API_BASE?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.origin}${path || "/api/v1"}`;
  } catch {
    return null;
  }
}

const apiBaseTarget = configuredApiBase();

/**
 * React's development build uses eval() to reconstruct cross-environment
 * callstacks, so `unsafe-eval` is only allowed while running `next dev`.
 * Production builds never need it.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  isDevelopment
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDevelopment ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(process.env.NODE_ENV === "production"
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactCompiler: true,
  // Every browser request stays same-origin under `/api/v1/*`. Next.js
  // proxies it to the separately hosted API when `NEXT_PUBLIC_API_BASE` is
  // set, and to the local API in development. This keeps the session cookie
  // first-party, so it works in private/incognito windows and browsers that
  // block third-party cookies. Same-origin production deployments rely on
  // their reverse proxy owning `/api/*` before a request reaches the frontend.
  async rewrites() {
    if (apiBaseTarget) {
      return [
        {
          source: "/api/v1/:path*",
          destination: `${apiBaseTarget}/:path*`,
        },
      ];
    }
    if (isDevelopment) {
      return [
        {
          source: "/api/v1/:path*",
          // `127.0.0.1` rather than `localhost`, because the API binds IPv4.
          destination: "http://127.0.0.1:8000/api/v1/:path*",
        },
      ];
    }
    return [];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;