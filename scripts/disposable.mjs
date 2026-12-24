import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.test", quiet: true });
const mode = process.argv[2];
if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
  throw new Error("Disposable databases are for local development and CI only.");
}
const admin = new URL(process.env.TEST_DATABASE_URL || "postgresql://localhost/postgres");
if (!["localhost", "127.0.0.1", "[::1]"].includes(admin.hostname) ||
    !["postgres:", "postgresql:"].includes(admin.protocol) || admin.search || admin.hash ||
    admin.pathname !== "/postgres") {
  throw new Error("Use a local PostgreSQL maintenance database named postgres, without URL options.");
}

const client = new pg.Client({ connectionString: admin.href });
const name = "lms_test_" + randomBytes(16).toString("hex");
admin.pathname = "/" + name;
const env = {
  ...process.env, DATABASE_URL: admin.href, TEST_DATABASE_URL: admin.href, LMS_TEST_DB: name,
  FOOTBALL_API_KEY: "", AUTH_RESEND_KEY: "", AUTH_EMAIL_FROM: "", VAPID_PRIVATE_KEY: "",
  CLERK_WEBHOOK_SECRET: "", CRON_SECRET: "", GUEST_AUTH_SECRET: randomBytes(32).toString("hex"),
};

function run(bin, ...args) {
  const result = spawnSync(process.execPath, [bin, ...args], { env, stdio: "inherit" });
  if (result.status !== 0) throw new Error("Command failed: " + bin);
}

await client.connect();
try {
  await client.query('CREATE DATABASE "' + name + '"');
  try {
    run("node_modules/prisma/build/index.js", "migrate", "deploy");
    if (mode === "coverage") {
      run("node_modules/vitest/vitest.mjs", "run", "--config", "vitest.coverage.config.ts", "--coverage");
    } else if (mode === "integration") {
      run("node_modules/vitest/vitest.mjs", "run", "--config", "vitest.integration.config.ts", ...process.argv.slice(3));
    } else if (mode === "browser") {
      run("node_modules/@playwright/test/cli.js", "test", "--config", "e2e/playwright.config.ts", ...process.argv.slice(3));
    } else if (mode === "demo") {
      Object.assign(env, {
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "", CLERK_SECRET_KEY: "", CLERK_API_URL: "",
        LMS_GUEST_DEMO: "1", NEXT_PUBLIC_CLERK_SIGN_IN_URL: "/sign-in",
        NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3100", NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
      });
      run("node_modules/tsx/dist/cli.mjs", "scripts/seed-e2e.ts");
      console.log("Join the demo at http://127.0.0.1:3100/join/e2e-joining");
      // The foreground Next process gets Ctrl+C too. Let finally clean up.
      process.once("SIGINT", () => {});
      run("node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3100");
    }
  } finally {
    await client.query('DROP DATABASE "' + name + '" WITH (FORCE)');
  }
} finally {
  await client.end();
}
