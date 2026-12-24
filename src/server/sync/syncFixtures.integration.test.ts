import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { hasTestDatabase, truncateAll } from "@/test/factories";
import { createFakeProvider, type FakeFixtureSpec } from "@/server/feed/fakeProvider";
import { syncFixtures } from "./syncFixtures";

const TEAMS = ["Arsenal", "Chelsea", "Liverpool", "Everton"];
const FIXTURES: FakeFixtureSpec[] = [
  { ref: 1, gw: 1, home: "Arsenal", away: "Chelsea", kickoffUtc: "2026-08-15T14:00:00Z" },
  { ref: 2, gw: 1, home: "Liverpool", away: "Everton", kickoffUtc: "2026-08-15T16:30:00Z" },
  { ref: 3, gw: 2, home: "Chelsea", away: "Liverpool", kickoffUtc: "2026-08-22T14:00:00Z" },
];

describe.skipIf(!hasTestDatabase())("syncFixtures", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  it("creates teams, gameweeks, and fixtures from the feed", async () => {
    await syncFixtures(prisma, createFakeProvider(TEAMS, FIXTURES));
    expect(await prisma.team.count()).toBe(4);
    expect(await prisma.gameweek.count()).toBe(2);
    expect(await prisma.fixture.count()).toBe(3);
    const f1 = await prisma.fixture.findUniqueOrThrow({ where: { feedMatchRef: 1 }, include: { homeTeam: true } });
    expect(f1.homeTeam.name).toBe("Arsenal");
    expect(f1.status).toBe("SCHEDULED");
  });

  it("is idempotent and applies status/score/kickoff updates on re-run", async () => {
    await syncFixtures(prisma, createFakeProvider(TEAMS, FIXTURES));
    const updated: FakeFixtureSpec[] = [
      { ...FIXTURES[0], status: "FINISHED", homeScore: 2, awayScore: 0 },
      { ...FIXTURES[1], status: "POSTPONED" },
      { ...FIXTURES[2], kickoffUtc: "2026-08-23T15:00:00Z" },
    ];
    await syncFixtures(prisma, createFakeProvider(TEAMS, updated));
    expect(await prisma.fixture.count()).toBe(3);
    const f1 = await prisma.fixture.findUniqueOrThrow({ where: { feedMatchRef: 1 } });
    expect(f1.status).toBe("FINISHED");
    expect(f1.homeScore).toBe(2);
    const f2 = await prisma.fixture.findUniqueOrThrow({ where: { feedMatchRef: 2 } });
    expect(f2.status).toBe("POSTPONED");
    const f3 = await prisma.fixture.findUniqueOrThrow({ where: { feedMatchRef: 3 } });
    expect(f3.kickoffUtc.toISOString()).toBe("2026-08-23T15:00:00.000Z");
  });

  it("never touches a fixture with resultOverridden", async () => {
    await syncFixtures(prisma, createFakeProvider(TEAMS, FIXTURES));
    await prisma.fixture.update({
      where: { feedMatchRef: 1 },
      data: { resultOverridden: true, status: "FINISHED", homeScore: 0, awayScore: 5 },
    });
    await syncFixtures(prisma, createFakeProvider(TEAMS, [{ ...FIXTURES[0], status: "FINISHED", homeScore: 2, awayScore: 0 }]));
    const f1 = await prisma.fixture.findUniqueOrThrow({ where: { feedMatchRef: 1 } });
    expect(f1.awayScore).toBe(5); // admin value preserved
  });
});
