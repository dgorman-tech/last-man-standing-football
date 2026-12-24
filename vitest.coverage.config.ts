import { defineConfig } from "vitest/config";

// Combined coverage view across both test suites. `npm run test` and
// `npm run test:integration` keep using vitest.config.ts /
// vitest.integration.config.ts directly and are unaffected by this file.
//
// Most src/server/** business logic is deliberately tested via the
// integration suite (real Postgres, see src/test/factories.ts) rather than
// mocked unit tests. Measuring coverage from
// the unit config alone under-reports actual coverage substantially, so
// `test:coverage` runs both projects together and merges into one report.
export default defineConfig({
  test: {
    projects: [
      { extends: "./vitest.config.ts", test: { name: "unit" } },
      { extends: "./vitest.integration.config.ts", test: { name: "integration" } },
    ],
    coverage: {
      provider: "v8",
      include: ["src/server/**", "src/lib/**"],
      exclude: ["src/lib/auth.ts", "src/lib/db.ts"],
    },
  },
});
