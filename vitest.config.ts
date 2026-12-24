import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  // Next.js sets tsconfig `jsx: "preserve"`. Vite 8 transforms with oxc, which
  // would otherwise preserve JSX and break import analysis. Force the automatic
  // runtime so unit tests can import from `.tsx` modules.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    globals: false,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    exclude: ["src/**/*.integration.test.ts", "node_modules/**"],
    setupFiles: ["src/test/setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/server/**", "src/lib/**"],
      exclude: ["src/lib/auth.ts", "src/lib/db.ts"],
    },
  },
});
