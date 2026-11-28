import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // react-pdf and prisma must stay as native node externals in route handlers.
  serverExternalPackages: ["@react-pdf/renderer", "@prisma/client", "prisma"],
  // Keep local-only Postgres binaries and data dir out of Vercel serverless bundles.
  outputFileTracingExcludes: {
    "*": ["./.pgdata/**", "./node_modules/@embedded-postgres/**", "./node_modules/embedded-postgres/**"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
