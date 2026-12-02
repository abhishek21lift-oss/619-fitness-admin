import type { NextConfig } from "next";

const apiOrigin = process.env.API_ORIGIN || "http://localhost:3002";

if (process.env.VERCEL && !process.env.API_ORIGIN) {
  throw new Error("API_ORIGIN is required on Vercel; set it to the Render API URL.");
}

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  // The repo root has its own lockfile; keep Turbopack rooted in frontend/.
  turbopack: { root: process.cwd() },
  agentRules: false,
  experimental: {
    authInterrupts: true
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }
        ]
      }
    ];
  }
};

export default nextConfig;
