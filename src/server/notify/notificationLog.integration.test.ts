import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition,
} from "@/test/factories";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);

describe.skipIf(!hasTestDatabase())("NotificationLog dedupe", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  it("rejects a duplicate (type, entrant, round) row", async () => {
    const user = await makeUser(prisma, "a@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: FUTURE });
    const { round, entrant } = await makeCompetition(prisma, {
      organizerUserId: user.id, gameweekId: gw.id, picksLockAt: FUTURE,
    });
    await prisma.notificationLog.create({ data: { type: "ROUND_REMINDER", entrantId: entrant.id, roundId: round.id } });
    await expect(
      prisma.notificationLog.create({ data: { type: "ROUND_REMINDER", entrantId: entrant.id, roundId: round.id } }),
    ).rejects.toThrow();
  });

  it("allows the same entrant+round for a different type", async () => {
    const user = await makeUser(prisma, "a@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: FUTURE });
    const { round, entrant } = await makeCompetition(prisma, {
      organizerUserId: user.id, gameweekId: gw.id, picksLockAt: FUTURE,
    });
    await prisma.notificationLog.create({ data: { type: "ROUND_REMINDER", entrantId: entrant.id, roundId: round.id } });
    const second = await prisma.notificationLog.create({ data: { type: "PICK_RECEIPT", entrantId: entrant.id, roundId: round.id } });
    expect(second.id).toBeTruthy();
  });
});
