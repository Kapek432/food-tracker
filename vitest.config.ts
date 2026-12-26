import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "frontend/src") } },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    globalSetup: ["scripts/test-db.mjs"],
    setupFiles: ["tests/setup.ts"],
    restoreMocks: true,
  },
});
