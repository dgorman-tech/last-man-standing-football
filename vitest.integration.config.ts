import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    environment: "node",
    globals: false,
    include: ["src/**/*.integration.test.ts"],
    setupFiles: ["src/test/setup.ts"],
    fileParallelism: false,
    maxConcurrency: 1,
    // Real Neon Postgres round-trips (connection + query) have been observed
    // taking 2-4s on their own from this environment, which can exceed
    // Vitest's 5000ms default on top of actual query work. 20s comfortably
    // absorbs that latency without masking genuine hangs or bugs.
    testTimeout: 20000,
  },
});
