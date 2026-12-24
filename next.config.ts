import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: __dirname },
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The league screen took over from these. Query strings such as ?round=3 carry across.
  redirects: async () => [
    { source: "/c/:id/standings", destination: "/c/:id", permanent: false },
    { source: "/c/:id/results", destination: "/c/:id", permanent: false },
    { source: "/c/:id/entrant/:entrant", destination: "/c/:id", permanent: false },
  ],
};

export default nextConfig;
