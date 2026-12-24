import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition,
} from "@/test/factories";
import { refreshOpenRoundLocks, lockDueRounds } from "./rounds";

const T0 = new Date("2026-08-15T14:00:00Z");
const EARLIER = new Date("2026-08-14T19:00:00Z");
const PAST = new Date("2026-08-01T12:00:00Z");

describe.skipIf(!hasTestDatabase())("round lock management", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function setup(picksLockAt: Date) {
    const user = await makeUser(prisma, "org@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    const fixture = await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: picksLockAt });
    const created = await makeCompetition(prisma, { organizerUserId: user.id, gameweekId: gw.id, picksLockAt });
    return { ...created, gw, fixture, a, b };
  }

  it("refreshes picksLockAt when the gameweek's first kickoff moves", async () => {
    const s = await setup(T0);
    await prisma.fixture.update({ where: { id: s.fixture.id }, data: { kickoffUtc: EARLIER } });
    await refreshOpenRoundLocks(prisma);
    const round = await prisma.round.findUniqueOrThrow({ where: { id: s.round.id } });
    expect(round.picksLockAt.toISOString()).toBe(EARLIER.toISOString());
  });

  it("ignores POSTPONED fixtures when computing the lock time", async () => {
    const s = await setup(T0);
    const later = new Date("2026-08-16T15:00:00Z");
    const [c, d] = await makeTeams(prisma, ["Leeds", "Villa"]);
    await makeFixture(prisma, { gameweekId: s.gw.id, homeTeamId: c.id, awayTeamId: d.id, kickoffUtc: later });
    await prisma.fixture.update({ where: { id: s.fixture.id }, data: { status: "POSTPONED" } });
    await refreshOpenRoundLocks(prisma);
    const round = await prisma.round.findUniqueOrThrow({ where: { id: s.round.id } });
    expect(round.picksLockAt.toISOString()).toBe(later.toISOString());
  });

  it("holds an entirely postponed week open and restores the real deadline", async () => {
    const s = await setup(PAST);
    const where = { id: s.fixture.id };
    await prisma.fixture.update({ where, data: { status: "POSTPONED" } });
    await refreshOpenRoundLocks(prisma, EARLIER);
    expect(await lockDueRounds(prisma, EARLIER)).toBe(0);
    await prisma.fixture.update({ where, data: { status: "SCHEDULED", kickoffUtc: T0 } });
    await refreshOpenRoundLocks(prisma, EARLIER);
    expect(await lockDueRounds(prisma, T0)).toBe(1);
  });

  it("locks due rounds and flips the competition OPEN → ACTIVE", async () => {
    const s = await setup(PAST);
    await lockDueRounds(prisma, new Date("2026-08-02T00:00:00Z"));
    const round = await prisma.round.findUniqueOrThrow({ where: { id: s.round.id } });
    expect(round.status).toBe("LOCKED");
    const competition = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(competition.status).toBe("ACTIVE");
  });

  it("does not lock rounds before their deadline and never touches LOCKED rounds' picksLockAt", async () => {
    const s = await setup(T0);
    await lockDueRounds(prisma, new Date("2026-08-15T13:59:00Z"));
    expect((await prisma.round.findUniqueOrThrow({ where: { id: s.round.id } })).status).toBe("OPEN");

    await lockDueRounds(prisma, new Date("2026-08-15T14:01:00Z"));
    await prisma.fixture.update({ where: { id: s.fixture.id }, data: { kickoffUtc: EARLIER } });
    await refreshOpenRoundLocks(prisma);
    const locked = await prisma.round.findUniqueOrThrow({ where: { id: s.round.id } });
    expect(locked.picksLockAt.toISOString()).toBe(T0.toISOString()); // frozen at lock
  });
});
