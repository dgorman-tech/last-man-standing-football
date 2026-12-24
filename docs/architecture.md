# How a week works

The App Router renders pages on the server. The interactive parts live beside their pages. Shared figures, posters and dialogs live in [the table components](../src/components/table). [Server actions](../src/app/actions.ts) translate forms into requests to the game services.

## Who’s playing?

[Access checks](../src/server/competitions/access.ts) resolve a Clerk session to a local user. A verified primary address can claim an unlinked record. A signed-in member takes priority over a guest cookie for that league. Organiser actions check ownership separately.

A guest has a local user and an entrant in one competition. [Guest services](../src/server/guests) check PINs with a server secret and a salted scrypt hash. Cookies carry random tokens. The database holds token hashes. A replacement link lasts two days, works once and resets existing sessions when redeemed.

## From fixture to result

1. [Sync](../src/server/sync/runSync.ts) maps provider IDs to teams, gameweeks and fixtures shared by leagues. Each competition owns its entrants and rounds. See the [schema](../prisma/schema.prisma).
2. [The fixture window](../src/server/sync/gameweekWindow.ts) filters postponed games and distant kick-offs. The first playable kick-off sets the lock. The first playable fixture for each team counts.
3. [Submit pick](../src/server/picks/submitPick.ts) locks the league, entrant and open round, checks the clock, team history and extras, then replaces the choice in one transaction. An old form cannot write to the next week.
4. [Resolution](../src/server/resolution) computes outcomes before claiming a locked round in a transaction. Only one worker can commit the result. A void pick survives. A dead heat reinstates losing picks. If everyone missed the week, the remaining entrants share the win.
5. [League view](../src/server/league/leagueView.ts) holds back results until requested. A device cookie records the week watched. The organiser’s list shows whether a pick is in.

[Notifications](../src/server/notify) use a unique delivery record per entrant, round and message type. A failed send releases the claim for retry. Receipts cover the first confirmed pick, including both legs of Double chance.

Account deletion scrubs local identity and records outstanding provider work in the same transaction. A pending identity cannot provision a new user. Scheduled sync retries up to five due deletions per request before contacting the fixture feed. Success, an already absent account or a signed deletion event clears the pending record.
