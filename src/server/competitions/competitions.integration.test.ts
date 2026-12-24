import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek, makeFixture, SEASON,
} from "@/test/factories";
import { createCompetition } from "./createCompetition";
import { joinCompetition } from "./joinCompetition";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);
const PAST = new Date("2026-01-01T14:00:00Z");

describe.skipIf(!hasTestDatabase())("competition lifecycle", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function seedGameweek(number: number, kickoffUtc: Date) {
    const [a, b] = await makeTeams(prisma, [`Home${number}`, `Away${number}`]);
    const gw = await makeGameweek(prisma, number);
    await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc });
    return gw;
  }

  it("creates a competition with round 1 locked to the gameweek's first kickoff, organizer auto-joined", async () => {
    await seedGameweek(3, FUTURE);
    const user = await makeUser(prisma, "org@example.test");

    const result = await createCompetition(prisma, user.id, { name: "The Local", startGameweekNumber: 3 });
    if (!result.ok) throw new Error(result.error);

    const competition = await prisma.competition.findUniqueOrThrow({
      where: { id: result.data.competitionId },
      include: { rounds: true, entrants: true },
    });
    expect(competition.season).toBe(SEASON);
    expect(competition.status).toBe("OPEN");
    expect(competition.inviteCode).toHaveLength(10);
    expect(competition.rounds).toHaveLength(1);
    expect(competition.rounds[0].roundNumber).toBe(1);
    expect(competition.rounds[0].picksLockAt.toISOString()).toBe(FUTURE.toISOString());
    expect(competition.entrants).toHaveLength(1);
    expect(competition.entrants[0].userId).toBe(user.id);
  });

  it("rejects a start gameweek whose deadline has already passed", async () => {
    await seedGameweek(1, PAST);
    const user = await makeUser(prisma, "org@example.test");
    const result = await createCompetition(prisma, user.id, { name: "Too Late", startGameweekNumber: 1 });
    expect(result.ok).toBe(false);
  });

  it("rejects a gameweek with no fixtures", async () => {
    const user = await makeUser(prisma, "org@example.test");
    const result = await createCompetition(prisma, user.id, { name: "Ghost GW", startGameweekNumber: 9 });
    expect(result.ok).toBe(false);
  });

  it("joins via invite code; rejects duplicates and closed competitions", async () => {
    await seedGameweek(3, FUTURE);
    const org = await makeUser(prisma, "org@example.test");
    const joiner = await makeUser(prisma, "joiner@example.test");
    const created = await createCompetition(prisma, org.id, { name: "The Local", startGameweekNumber: 3 });
    if (!created.ok) throw new Error(created.error);
    const { inviteCode } = (await prisma.competition.findUniqueOrThrow({ where: { id: created.data.competitionId } }));

    const joined = await joinCompetition(prisma, joiner.id, { inviteCode });
    expect(joined.ok).toBe(true);

    const entrant = await prisma.entrant.findFirst({
      where: { competitionId: created.data.competitionId, userId: joiner.id },
    });
    expect(entrant?.displayName).toBeNull();

    const again = await joinCompetition(prisma, joiner.id, { inviteCode });
    expect(again.ok).toBe(false); // already an entrant

    await prisma.competition.update({ where: { id: created.data.competitionId }, data: { status: "ACTIVE" } });
    const late = await joinCompetition(prisma, (await makeUser(prisma, "late@example.test")).id, { inviteCode });
    expect(late.ok).toBe(false); // joining closed at round-1 lock
  });

  it("refuses to join once the organizer closes joining, or once round 1's deadline passes before a sync", async () => {
    await seedGameweek(3, FUTURE);
    const org = await makeUser(prisma, "org@example.test");
    const joiner = await makeUser(prisma, "joiner@example.test");
    const created = await createCompetition(prisma, org.id, { name: "The Local", startGameweekNumber: 3 });
    if (!created.ok) throw new Error(created.error);
    const id = created.data.competitionId;
    const { inviteCode } = await prisma.competition.findUniqueOrThrow({ where: { id } });

    await prisma.competition.update({ where: { id }, data: { joiningClosedAt: new Date() } });
    expect((await joinCompetition(prisma, joiner.id, { inviteCode })).ok).toBe(false);

    await prisma.competition.update({ where: { id }, data: { joiningClosedAt: null } });
    await prisma.round.updateMany({ where: { competitionId: id }, data: { picksLockAt: PAST } });
    expect((await joinCompetition(prisma, joiner.id, { inviteCode })).ok).toBe(false);
  });
});
