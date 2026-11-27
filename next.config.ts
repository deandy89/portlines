import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // react-pdf and prisma must stay as native node externals in route handlers.
  serverExternalPackages: ["@react-pdf/renderer", "@prisma/client", "prisma"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
