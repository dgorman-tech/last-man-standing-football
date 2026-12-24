// Vercel build step. On production deploys, apply any pending Prisma
// migrations before building so the schema the app was compiled against
// always matches the database. Cross-platform (Windows local + Vercel Linux)
// — runs via `node`, not a shell-specific one-liner.
//
// Guarded to VERCEL_ENV === "production": preview deploys and local builds
// skip the migration so they never touch the production database.
import { execSync } from "node:child_process";

function run(command) {
  execSync(command, { stdio: "inherit" });
}

const env = process.env.VERCEL_ENV ?? "unset";
if (env === "production") {
  console.log("[build] production deploy — applying pending migrations");
  run("prisma migrate deploy");
} else {
  console.log(`[build] VERCEL_ENV=${env} — skipping migrations`);
}

run("next build");
