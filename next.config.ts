import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: { position: "bottom-right" },
  experimental: {
    // Next 16.5 dev validation worker crashes on dynamic client imports
    // (@convex-dev/auth's server provider) — vercel/next.js#98393, fixed by #103127.
    devValidationWorker: false,
  },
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
