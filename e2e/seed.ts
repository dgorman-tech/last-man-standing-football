import { execSync } from "node:child_process";
import path from "node:path";

/** Empties the test database and fills it with one season and three leagues. */
export default function globalSetup(): void {
  execSync("npx tsx --tsconfig tsconfig.json scripts/seed-e2e.ts", {
    stdio: "inherit",
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
  });
}
