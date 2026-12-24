# Hosting a league

Use Node 24 with npm, a PostgreSQL database and an HTTPS origin. The app needs a running Next.js server. Keep development, preview and live data separate.

## Configuration

Copy [.env.example](../.env.example) to `.env` locally. Set deployment variables in your host’s settings. Values beginning with `NEXT_PUBLIC_` are visible to browsers and need to be present at build time.

| Setting | When you need it |
| --- | --- |
| `DATABASE_URL` | Required. A PostgreSQL connection with access to the application schema. Run migrations with a role that can change the schema. |
| `NEXT_PUBLIC_APP_URL` | Required for public links. The final HTTPS origin without a path or redirect. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | For normal sign-in. Use separate Clerk instances per environment. Set the sign-in path to `/sign-in`. Require verified primary email addresses. |
| `CLERK_WEBHOOK_SECRET` | Signing secret for the Clerk endpoint at `/api/webhooks/clerk`. Subscribe to `user.updated` and `user.deleted` to handle provider-side changes. |
| `FOOTBALL_API_KEY` | For real fixtures and results. Use a [football-data.org](https://www.football-data.org/) account with access to PL fixtures. Check usage and attribution terms before going live. |
| `CRON_SECRET` | A random secret shared by the scheduler and the site. Use a separate value from the PIN secret. |
| `GUEST_AUTH_SECRET` | Optional guest access. Generate at least 32 random characters. Keep it stable and backed up. Changing it invalidates existing PINs. |
| `AUTH_RESEND_KEY`, `AUTH_EMAIL_FROM` | Optional email receipts and reminders. Use a verified Resend sender. |
| `VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Optional web push. Set both public values to the same public key. Store the paired private key on the server only. |

For the guest demo and tests only, configure `TEST_DATABASE_URL` in `.env.test` as described in [Quick start](../README.md#quick-start). Never set it on a deployment. Each run needs permission to create a database. An interrupted process may leave a database beginning with `lms_test_`. Verify ownership and that no test is using it before manual cleanup.

## First deployment

1. Install with `npm ci`. It generates the Prisma client. Allow access to Google Fonts during builds.
2. Back up existing data. Run `npx prisma migrate deploy` against the target database. Build with `npm run build` and serve with `npm start`. On Vercel the [build script](../scripts/vercel-build.mjs) applies migrations when `VERCEL_ENV` is `production`. Preview databases need their own migrations.
3. Terminate HTTPS at a trusted proxy. Restrict accepted hosts. Strip incoming forwarding headers and set the real client address yourself for guest throttling. Redact paths containing invites and recovery tokens. Disable caching of authenticated pages at the proxy.
4. Set up the Clerk webhook and the scheduler below. Run a sync before creating a league. Verify fixtures, sign-in, PIN recovery and deletion on staging.
5. Adapt the [privacy page](../src/app/privacy/page.tsx) to your providers and retention policy. Check public winner names, invite visibility and contact arrangements with your group. Keep backups private and test restoration.

## Keeping the table up to date

Schedule an HTTPS POST to `/api/cron/sync` with `Authorization: Bearer <CRON_SECRET>`. Supply the value from a secret store. GET also works for the [daily Vercel schedule](../vercel.json).

The [GitHub workflow](../.github/workflows/sync.yml) uses the repository variable `APP_URL` and repository secret `CRON_SECRET`. Set the variable to the final HTTPS origin without a trailing slash. Run **Actions → sync → Run workflow** to fetch the first season. Only HTTP 200 counts. The half-hour schedule can run late. League visits also request a refresh at most once every 15 minutes.

A 401 means the scheduler secret didn’t match. A 500 can indicate missing configuration. For a 502 check provider availability, database access and migrations. Monitor failed runs and the age of outstanding `PendingDeletion` rows. Scheduled calls retry identity deletion even if the fixture feed is down.

Before a new season update both constants in [season.ts](../src/lib/season.ts). Confirm the provider competition code in [footballData.ts](../src/server/feed/footballData.ts) and check the next kick-offs on staging. Never seed fake fixtures into a live season.
