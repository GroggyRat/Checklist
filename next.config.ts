import type { NextConfig } from "next";

// Cache Components is intentionally left off: every page in this app is behind a
// login and reads the session cookie, so all routes render per request.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@react-pdf/renderer"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
