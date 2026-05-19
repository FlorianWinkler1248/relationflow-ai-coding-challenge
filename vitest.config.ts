import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/setup.ts"]
  },
  resolve: {
    alias: {
      // Decode the file URL to a native path; .pathname stays URL-encoded and
      // fails to resolve on directories whose path contains spaces.
      "@": fileURLToPath(new URL(".", import.meta.url))
    }
  }
});
