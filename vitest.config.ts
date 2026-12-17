import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // Server modules build a Convex client at import time; tests never connect.
    env: {
      NEXT_PUBLIC_CONVEX_URL: "https://test.convex.cloud",
      NEXT_PUBLIC_CONVEX_SITE_URL: "https://test.convex.site",
    },
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["node_modules", ".next", "e2e"],
  },
  resolve: {
    alias: {
      "@convex": fileURLToPath(new URL("./convex", import.meta.url)),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
