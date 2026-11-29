import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // react-pdf, pdfkit, and prisma must stay as native node externals in route handlers.
  serverExternalPackages: ["@react-pdf/renderer", "pdfkit", "@prisma/client", "prisma"],
  // Ensure pdfkit's dynamically loaded standard fonts & ICC profile are traced into Vercel serverless bundles.
  outputFileTracingIncludes: {
    "/api/pdf/[id]": [
      "./node_modules/pdfkit/js/standard-fonts/**/*",
      "./node_modules/pdfkit/js/data/**/*",
    ],
  },
  // Keep local-only Postgres binaries and data dir out of Vercel serverless bundles.
  outputFileTracingExcludes: {
    "*": ["./.pgdata/**", "./node_modules/@embedded-postgres/**", "./node_modules/embedded-postgres/**"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
