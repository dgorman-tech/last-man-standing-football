import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition, makePick,
} from "@/test/factories";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);

describe.skipIf(!hasTestDatabase())("team-usage partial unique index", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function setupTwoRounds() {
    const user = await makeUser(prisma, "a@example.test");
    const [arsenal, chelsea] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw1 = await makeGameweek(prisma, 1);
    const gw2 = await makeGameweek(prisma, 2);
    const f1 = await makeFixture(prisma, { gameweekId: gw1.id, homeTeamId: arsenal.id, awayTeamId: chelsea.id, kickoffUtc: FUTURE });
    const f2 = await makeFixture(prisma, { gameweekId: gw2.id, homeTeamId: chelsea.id, awayTeamId: arsenal.id, kickoffUtc: FUTURE });
    const { competition, round, entrant } = await makeCompetition(prisma, {
      organizerUserId: user.id, gameweekId: gw1.id, picksLockAt: FUTURE,
    });
    const round2 = await prisma.round.create({
      data: { competitionId: competition.id, gameweekId: gw2.id, roundNumber: 2, picksLockAt: FUTURE },
    });
    return { competition, round, round2, entrant, arsenal, f1, f2 };
  }

  it("rejects picking the same team in two rounds when the first pick is not VOID", async () => {
    const s = await setupTwoRounds();
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id, result: "LOSS" });
    await expect(
      makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round2.id, teamId: s.arsenal.id, fixtureId: s.f2.id }),
    ).rejects.toThrow();
  });

  it("allows re-picking a team whose earlier pick was VOID (postponement refund)", async () => {
    const s = await setupTwoRounds();
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id, result: "VOID" });
    const second = await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round2.id, teamId: s.arsenal.id, fixtureId: s.f2.id });
    expect(second.id).toBeTruthy();
  });
});
