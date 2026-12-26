import type { NextConfig } from "next";

// When the API lives on another https origin (e.g. a separate Vercel project), the browser
// talks to /backend on this site and Next proxies it. Same-origin requests need no CORS
// preflight, so a firewall challenge on OPTIONS can't knock the Studio offline.
const API = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const PROXY = API.startsWith("https://") && process.env.NEXT_PUBLIC_API_PROXY !== "0";

const nextConfig: NextConfig = {
  // Docker builds set NEXT_OUTPUT=standalone; Vercel and `next start` use the default output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
  poweredByHeader: false,
  async rewrites() {
    return PROXY ? [{ source: "/backend/:path*", destination: `${API}/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
