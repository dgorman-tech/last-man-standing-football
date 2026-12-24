import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { hasTestDatabase, makeCardPlay, makeCompetition, makeEntrant, makeFixture, makeGameweek, makePick, makeTeams, makeUser, truncateAll } from "@/test/factories";
import { organiserBoard } from "./organiserBoard";
import { lifetimeStats } from "@/server/stats/lifetimeStats";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);
const PAST = new Date("2026-08-01T14:00:00Z");

describe.skipIf(!hasTestDatabase())("organiser board and lifetime stats", () => {
  beforeEach(async () => { await truncateAll(prisma); });

  async function setup(lock = FUTURE) {
    const users = await Promise.all(["sam", "ann", "bob", "cat"].map((n) => makeUser(prisma, `${n}@example.test`)));
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    const fixture = await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: lock });
    const made = await makeCompetition(prisma, { organizerUserId: users[0].id, gameweekId: gw.id, picksLockAt: lock });
    const others = [];
    for (const u of users.slice(1)) others.push(await makeEntrant(prisma, made.competition.id, u.id));
    const ids = { competitionId: made.competition.id, roundId: made.round.id };
    return { ...made, users, others, a, b, fixture, ids };
  }

  it("says who has picked without giving away what, or who sat out", async () => {
    const s = await setup();
    await makePick(prisma, { ...s.ids, entrantId: s.others[0].id, teamId: s.a.id, fixtureId: s.fixture.id });
    await makeCardPlay(prisma, { ...s.ids, entrantId: s.others[1].id, cardType: "ABSTAIN" });
    const board = await organiserBoard(prisma, s.competition.id, s.users[0].id);
    expect(board.week).toMatchObject({ number: 1, open: true });
    expect(board.players.map((p) => [p.name, p.pickIn, p.canChase])).toEqual([
      ["sam", false, false], ["ann", true, false], ["bob", true, false], ["cat", false, true],
    ]);
    const text = JSON.stringify(board);
    for (const secret of ["Arsenal", s.a.id, s.fixture.id, "ABSTAIN"]) expect(text).not.toContain(secret);
  });

  it("has nobody to chase once the deadline passes", async () => {
    const s = await setup(PAST);
    const board = await organiserBoard(prisma, s.competition.id, s.users[0].id);
    expect(board.week?.open).toBe(false);
    expect(board.players.some((p) => p.canChase)).toBe(false);
  });

  it("adds up a record: one shared win, one early exit", async () => {
    const s = await setup(PAST);
    await prisma.round.update({ where: { id: s.round.id }, data: { status: "RESOLVED" } });
    await prisma.competition.update({ where: { id: s.competition.id }, data: { status: "COMPLETE" } });
    await makePick(prisma, { ...s.ids, entrantId: s.others[0].id, teamId: s.a.id, fixtureId: s.fixture.id, result: "WIN" });
    await makePick(prisma, { ...s.ids, entrantId: s.others[1].id, teamId: s.a.id, fixtureId: s.fixture.id, result: "WIN" });
    await makePick(prisma, { ...s.ids, entrantId: s.others[2].id, teamId: s.b.id, fixtureId: s.fixture.id, result: "LOSS" });
    await prisma.entrant.updateMany({ where: { id: { in: [s.others[0].id, s.others[1].id] } }, data: { status: "WINNER" } });
    await prisma.entrant.update({
      where: { id: s.others[2].id }, data: { status: "ELIMINATED", eliminationReason: "LOST", eliminatedInRoundId: s.round.id },
    });
    expect(await lifetimeStats(prisma, s.users[1].id)).toMatchObject({
      leagues: 1, wins: 1, weeksSurvived: 1, bestRun: { weeks: 1 }, mostPicked: { count: 1, team: { name: "Arsenal" } }, letDownBy: null,
      runs: [{ outcome: "shared" }],
    });
    expect(await lifetimeStats(prisma, s.users[3].id)).toMatchObject({
      leagues: 1, wins: 0, weeksSurvived: 0, bestRun: null, letDownBy: { count: 1, team: { name: "Chelsea" } }, runs: [{ outcome: "out" }],
    });
  });

  it("doesn't count a league that hasn't started", async () => {
    const s = await setup();
    expect(await lifetimeStats(prisma, s.users[0].id)).toMatchObject({ leagues: 0, runs: [], mostPicked: null });
  });
});
