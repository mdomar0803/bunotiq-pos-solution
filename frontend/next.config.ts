import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

/**
 * The origin of a separately hosted API, when `NEXT_PUBLIC_API_BASE` names
 * one (for example `https://api.example.com/api/v1`). When the base is
 * relative, the API is same-origin and `'self'` already covers it.
 */
function configuredApiOrigin(): string | null {
  const base = process.env.NEXT_PUBLIC_API_BASE?.trim();
  if (!base) return null;
  try {
    const url = new URL(base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

const apiOrigin = configuredApiOrigin();
const apiOriginSource = apiOrigin ? ` ${apiOrigin}` : "";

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
  `img-src 'self' data: blob:${apiOriginSource}`,
  "font-src 'self' data:",
  `connect-src 'self'${isDevelopment ? " ws: wss:" : ""}${apiOriginSource}`,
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
  // In development `next dev` serves the app on its own, so nothing routes
  // `/api/*` to the API and every call would hit the frontend's own 404. This
  // rewrite is that route for local development: the browser still sees one
  // origin, so the session cookie stays first-party and no CORS is involved.
  // A separately hosted API is reached by setting `NEXT_PUBLIC_API_BASE`; the
  // rewrite is then unused. Same-origin production deployments rely on the
  // reverse proxy owning `/api/*` before a request reaches the frontend.
  // `127.0.0.1` rather than `localhost`, because the API binds IPv4.
  ...(isDevelopment
    ? {
        async rewrites() {
          return [
            {
              source: "/api/:path*",
              destination: "http://127.0.0.1:8000/api/:path*",
            },
          ];
        },
      }
    : {}),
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