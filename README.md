<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
  <img src="docs/assets/hero.svg" width="100%" alt="Last Man Standing. One team a week. Last one standing wins.">
</picture>

# Last Man Standing

Run a football league for your mates, the office or the whole pub. Everyone picks a team to win. If yours draw or lose, you’re left hanging upside down until the next game.

[![Build with Next.js](docs/assets/build.svg)](.github/workflows/ci.yml)
[![Tests with Vitest and Playwright](docs/assets/tests.svg)](#testing)
[![MIT licence](docs/assets/licence.svg)](LICENSE)

[Try it locally](#quick-start) · [Host a league](docs/self-hosting.md) · [Get involved](CONTRIBUTING.md)

## You’re in yellow

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/still.png">
  <img src="docs/assets/week.gif" width="100%" alt="Six weeks on the table. Eighteen start, the losing players tip upside down and one yellow shirt stays up.">
</picture>

## How to play

![Pick before kick-off. Win and stay up. Draw or lose and you’re out.](docs/assets/rules.svg)

1. **Get in.** Follow the organiser’s link or scan the poster. A name and a four-digit PIN will do if guests are on.
2. **Pick a team.** Change your mind as often as you like until the first kick-off. Everyone else’s pick stays under wraps until then.
3. **See who’s left.** Open the results when you’re ready. Watch the table turn, match by match, or skip straight to the end.

<p align="center">
  <img src="docs/assets/pick.png" width="43%" alt="Week one on a phone. Rovers are selected and the yellow button saves the pick.">
  &nbsp;
  <img src="docs/assets/result.png" width="43%" alt="Dark mode results. Rovers won 2–0, Mo is out and two players are still standing.">
</p>

**Playing?** See which teams you’ve used, get a reminder on your phone and keep your record across leagues with an account. Borrowing a phone? Tick **This isn’t my phone** for a half-hour guest session.

**Running it?** Set your rules, close the list, add someone without a phone and put their pick in for them. See who needs a nudge and get a message ready for the group chat. There’s a private paid tick for the organiser. No bets, payments or amounts go through the app.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/league-dark.png">
  <img src="docs/assets/league.png" width="100%" alt="The Red Lion on desktop. A table of 24 players beside the list of who’s picked.">
</picture>

### Put it up behind the bar

Print the [league poster](docs/assets/poster.png) on A5, A4, A3 or Letter. Each league gets its own join link and QR code. The example below points to an example website.

<p align="center"><img src="docs/assets/poster.png" width="330" alt="Example poster for The Red Lion with a yellow player between two upside-down figures."></p>

### Your league, your rules

Normally you use each team once. Run out of teams and your list starts again. A called-off match gives you the team back and you stay in. Miss the deadline and you’re out. If everybody picks a loser, everybody who picked plays on. If the season ends with several still standing, they share the win.

Organisers can allow repeat picks or hand out a few extras.

| Extra | What it gets you |
| --- | --- |
| Double chance | Pick two teams. One win will do. |
| Sit one out | Take a week off and stay in. |
| One more go | Use a team you’ve already picked. |

## Quick start

You’ll need **Node.js 24**, npm and a local **PostgreSQL 17** server. Use a local role that can create databases. Clone this repository, open its folder and run the following.

```sh
npm ci
npm run demo
```

The demo connects to the local `postgres` maintenance database as your system user by default. For a different role, port or password, set `TEST_DATABASE_URL` in `.env.test` first. Use a loopback address and the database name `postgres`, for example `postgresql://localhost:5432/postgres`.

Open [The Red Lion](http://127.0.0.1:3100/join/e2e-joining), make up a name and PIN and pick a team. The demo creates and migrates a fresh database, fills it with fictional leagues and starts a local guest game. Stop it with Ctrl+C. Hosted account sign-in, live results and deliveries are off. No service accounts needed.

## Local development

Next.js App Router and React handle the screens. TypeScript, Prisma and PostgreSQL handle the game. [Architecture](docs/architecture.md) covers the boundaries, locks and scoring.

For a persistent game, create an empty local database called `lms_dev`. Copy [.env.example](.env.example) to `.env`. Set `DATABASE_URL`, both Clerk keys for a development instance and `NEXT_PUBLIC_APP_URL` to `http://localhost:3000`. Set a separate random `GUEST_AUTH_SECRET` of at least 32 characters to allow PINs.

```sh
npx prisma migrate deploy
npm run db:seed:fake
npm run dev
```

Visit [localhost:3000](http://localhost:3000). The fake season starts a week from today. Keep the feed key blank for fictional games. Use a separate database for live fixtures. See [environment configuration and deployment](docs/self-hosting.md) for all settings.

## Testing

Use the local PostgreSQL setup from Quick start. Stop the demo and development server first. The browser suite uses a local stand-in for Clerk and Chromium.

```sh
npx playwright install chromium
npm run typecheck
npm run lint
npm run test
npm run test:integration
npm run e2e
npm run build
```

The database suites create, migrate and drop separate randomly named databases. The build needs the persistent app settings above and network access for the fonts. [CI](.github/workflows/ci.yml) runs the checks on pull requests.

## Self-hosting

[Set up a live game](docs/self-hosting.md) with Clerk, PostgreSQL and football-data.org. The scheduled [sync workflow](.github/workflows/sync.yml) asks for fixtures and results every half hour when configured. Visits also trigger a background refresh. Email and web push are optional.

## Privacy and security

Treat invites and recovery links as private. Invite holders can see the line-up and the winners’ page is public. Review the [privacy page](src/app/privacy/page.tsx) for your host. Report vulnerabilities through [private reporting](SECURITY.md).

## Contributing

[Start here](CONTRIBUTING.md) for fixes, tests and design changes. See the [design notes](DESIGN.md), [code of conduct](CODE_OF_CONDUCT.md) and [changelog](CHANGELOG.md).

## Licence and thanks

[MIT](LICENSE). Football data provided by the [Football-Data.org API](https://www.football-data.org/). Club names and crests belong to their owners. Crests load directly from the provider and aren’t bundled or licensed here. This project is independent of the clubs and leagues.

The [wordmark](docs/assets/wordmark.svg) and table use the app’s own figures. Type is [Dela Gothic One](https://fonts.google.com/specimen/Dela+Gothic+One) and [Onest](https://fonts.google.com/specimen/Onest). [uqr](https://www.npmjs.com/package/uqr) draws the poster codes.
