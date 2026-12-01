import type { NextConfig } from "next";

const apiOrigin = process.env.API_ORIGIN || "http://localhost:3002";

const nextConfig: NextConfig = {
  output: "standalone",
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
