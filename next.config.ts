import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "pdfkit"], // pdfkit reads its font metrics from disk
  poweredByHeader: false,
  devIndicators: false,
  experimental: {
    authInterrupts: true, // enables forbidden() -> real 403 pages for wrong roles
    serverActions: { bodySizeLimit: "26mb" }, // public form uploads: up to 5 files x 5 MB (checked again in the action)
    // Let oversized uploads reach the server whole, so it can reject them with a clear message (F047: 10 MB per document).
    proxyClientMaxBodySize: "26mb",
  },
};

export default nextConfig;
