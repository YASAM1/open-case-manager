import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  poweredByHeader: false,
  devIndicators: false,
  experimental: { authInterrupts: true }, // enables forbidden() -> real 403 pages for wrong roles
};

export default nextConfig;
