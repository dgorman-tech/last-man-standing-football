// Data for the browser tests. Empties the database first, so it refuses to run
// on anything but TEST_DATABASE_URL.
import { prisma as db } from "../src/lib/db";
import { makeFixture, makeGameweek, makePick, makeTeams, SEASON, truncateAll } from "../src/test/factories";

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);

async function main() {
  if (!process.env.TEST_DATABASE_URL || process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL) {
    throw new Error("Refusing to run: this empties the database, and DATABASE_URL isn't the test one.");
  }
  await truncateAll(db);
  const teams = await makeTeams(db, ["Rovers", "Marsh End", "Hilltop", "Dockside"]);
  const [arsenal, chelsea, leeds, everton] = teams.map((t) => t.id);
  const [past, next, later] = await Promise.all([1, 2, 3].map((n) => makeGameweek(db, n)));
  const won = await makeFixture(db, { gameweekId: past.id, homeTeamId: arsenal, awayTeamId: chelsea, kickoffUtc: inDays(-3), status: "FINISHED", homeScore: 2, awayScore: 0 });
  for (const [gw, days] of [[next, 5], [later, 12]] as const) {
    await makeFixture(db, { gameweekId: gw.id, homeTeamId: arsenal, awayTeamId: leeds, kickoffUtc: inDays(days) });
    await makeFixture(db, { gameweekId: gw.id, homeTeamId: chelsea, awayTeamId: everton, kickoffUtc: inDays(days) });
  }

  const organiser = await db.user.create({ data: { clerkId: "user_e2e_organiser", email: "organiser@example.test", name: "Olly" } });
  await db.user.create({ data: { clerkId: "user_e2e_player", email: "alex@example.test", name: "Alex" } });
  const others = await Promise.all(["Casey", "Mo"].map((name) => db.user.create({ data: { name, email: `${name.toLowerCase()}@example.test` } })));
  const league = (name: string, inviteCode: string, startGameweekNumber: number, status: "OPEN" | "ACTIVE" | "COMPLETE") =>
    db.competition.create({ data: { name, inviteCode, startGameweekNumber, status, season: SEASON, organizerId: organiser.id } });

  // One that people can still join.
  const joining = await league("The Red Lion", "e2e-joining", 2, "OPEN");
  await db.entrant.create({ data: { competitionId: joining.id, userId: organiser.id } });
  // A full roster must still leave room to join on a phone.
  const names = ["Bea", "Finn", "Pip", "Tess", "Alf", "Kit", "Sal", "Vic", "Mo", "Kim", "Jay",
    "Max", "Dee", "Rae", "Baz", "Lou", "Pat", "Ali", "Rob", "Ivy", "Ted", "Nia"];
  const players = await db.user.createManyAndReturn({
    data: names.map((name) => ({ name })),
    select: { id: true },
  });
  await db.entrant.createMany({ data: players.map((p) => ({ competitionId: joining.id, userId: p.id })) });
  await db.round.create({ data: { competitionId: joining.id, gameweekId: next.id, roundNumber: 1, picksLockAt: inDays(5) } });

  // A separate calendar lets the five-player test finish a match without
  // changing any of the other tests' fixtures or league creation choices.
  const season = "friends";
  const lock = inDays(1);
  const first = await makeGameweek(db, 1, season);
  const second = await makeGameweek(db, 2, season);
  for (const [gw, kickoffUtc] of [[first, lock], [second, inDays(8)]] as const) {
    await makeFixture(db, { gameweekId: gw.id, homeTeamId: arsenal, awayTeamId: chelsea, kickoffUtc });
    await makeFixture(db, { gameweekId: gw.id, homeTeamId: leeds, awayTeamId: everton, kickoffUtc });
  }
  await db.competition.create({ data: {
    name: "Five Friends", organizerId: organiser.id, season, startGameweekNumber: 1,
    inviteCode: "e2e-friends", settlementNote: "Meet at the back table",
    entrants: { create: { userId: organiser.id } },
    cards: { create: { cardType: "ABSTAIN", walletCount: 1 } },
    rounds: { create: { gameweekId: first.id, roundNumber: 1, picksLockAt: lock } },
  } });

  // One with week 1 settled but not yet watched, and one that has finished.
  for (const [name, code, status] of [["Office League", "e2e-results", "ACTIVE"], ["Autumn Cup", "e2e-finished", "COMPLETE"]] as const) {
    const c = await league(name, code, 1, status);
    const round = await db.round.create({ data: { competitionId: c.id, gameweekId: past.id, roundNumber: 1, picksLockAt: inDays(-3), status: "RESOLVED", resolvedAt: inDays(-2) } });
    for (const [user, through] of [[others[0], true], [others[1], false], [organiser, status === "ACTIVE"]] as const) {
      const entrant = await db.entrant.create({
        data: { competitionId: c.id, userId: user.id, ...(through ? { status: status === "COMPLETE" ? "WINNER" : "ALIVE" } : { status: "ELIMINATED", eliminatedInRoundId: round.id }) },
      });
      await makePick(db, { competitionId: c.id, entrantId: entrant.id, roundId: round.id, teamId: through ? arsenal : chelsea, fixtureId: won.id, result: through ? "WIN" : "LOSS" });
    }
    if (status === "ACTIVE") await db.round.create({ data: { competitionId: c.id, gameweekId: next.id, roundNumber: 2, picksLockAt: inDays(5) } });
  }
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
