# Joining in

Small fixes are welcome. For a bigger change, open a feature request first and tell us who needs it and what gets in their way.

Start with the [guest demo](README.md#quick-start). The [architecture guide](docs/architecture.md) maps the code. Read [DESIGN.md](DESIGN.md) before changing the screens. Write like a mate explaining a rule at half-time. Use British spelling, short sentences, “league” and “week”.

This is a social game. Keep payments, amounts, odds and betting features out of it.

## Before sending a pull request

- Follow the [test instructions](README.md#testing). Add a regression test for a fix. Use fictional people, reserved example domains and no live keys.
- Try a narrow phone, landscape and a tablet in both themes. Check keyboard focus and reduced motion. Include screenshots for visible changes. Hide links, codes, names and account details.
- For schema changes, run `npm run db:migrate` against your local development database. Commit a new migration. Leave applied migrations alone.
- Update the [privacy page](src/app/privacy/page.tsx) when you change what the game stores or shares.
- Explain what changed, why, and what you checked. Keep unrelated changes separate.

Follow the [code of conduct](CODE_OF_CONDUCT.md). Use [private reporting](SECURITY.md) for vulnerabilities.
