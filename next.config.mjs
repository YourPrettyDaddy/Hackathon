import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: root,
  devIndicators: false,
  // Optional native driver (lib/db.ts falls back to node:sqlite when it is missing).
  serverExternalPackages: ["better-sqlite3"],
  webpack: (config) => {
    config.resolve.alias["@"] = root;
    return config;
  },
};
export default nextConfig;
