import path from "node:path";
import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://127.0.0.1:4000";

const config: NextConfig = {
  // The Docker image sets NEXT_OUTPUT=standalone for a small self-contained server.
  ...(process.env.NEXT_OUTPUT === "standalone"
    ? { output: "standalone", outputFileTracingRoot: path.join(import.meta.dirname, "../..") }
    : {}),
  transpilePackages: ["@sheelam/core", "@sheelam/ui", "@sheelam/validators"],
  // The browser only talks to this origin; /api/* is proxied to the Hono API,
  // so auth cookies stay first-party.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default config;
