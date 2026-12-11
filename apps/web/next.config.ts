import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://127.0.0.1:4000";

const config: NextConfig = {
  transpilePackages: ["@sheelam/core", "@sheelam/ui", "@sheelam/validators"],
  // The browser only talks to this origin; /api/* is proxied to the Hono API,
  // so auth cookies stay first-party.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default config;
