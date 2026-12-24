import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
const database = process.env.TEST_DATABASE_URL;
if (!database || !process.env.LMS_TEST_DB) throw new Error("Use npm run e2e.");

const CLERK = "http://127.0.0.1:3199";

export default defineConfig({
  testDir: ".",
  outputDir: "./test-results",
  globalSetup: "./seed.ts",
  timeout: 45_000,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: [
    { command: "node localClerk.mjs", cwd: __dirname, url: CLERK, env: { PORT: "3199" }, reuseExistingServer: false },
    {
      command: "npm run dev -- --port 3100",
      cwd: path.resolve(__dirname, ".."),
      url: "http://localhost:3100/rules",
      reuseExistingServer: false,
      env: {
        DATABASE_URL: database,
        // Made-up keys: nothing here belongs to a real Clerk app.
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from("clerk.lms.test$").toString("base64")}`,
        CLERK_SECRET_KEY: "sk_live_local_tests_only",
        CLERK_API_URL: CLERK,
        NEXT_PUBLIC_CLERK_SIGN_IN_URL: "/sign-in",
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: "demo",
        NEXT_PUBLIC_APP_URL: "http://localhost:3100",
        // Never let a developer's own keys send email or fetch fixtures from a test.
        FOOTBALL_API_KEY: "",
        AUTH_RESEND_KEY: "",
      },
    },
  ],
});
