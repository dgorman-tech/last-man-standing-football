// Sync step 1: translate the provider feed into our own
// Team/Gameweek/Fixture rows. The only code path that writes global
// football data. Rows that already match the feed are not rewritten, so a
// typical run touches a handful of fixtures rather than all 380.
import type { PrismaClient } from "@/generated/prisma/client";
import type { FixtureProvider } from "@/server/feed/provider";

export type SyncSummary = { teams: number; gameweeks: number; fixturesWritten: number; fixturesUnchanged: number; fixturesSkipped: number };

export async function syncFixtures(db: PrismaClient, provider: FixtureProvider): Promise<SyncSummary> {
  const feed = await provider.fetchSeason();

  for (const t of feed.teams) {
    await db.team.upsert({
      where: { feedTeamRef: t.feedTeamRef },
      update: { name: t.name, shortName: t.shortName, crestUrl: t.crestUrl },
      create: { feedTeamRef: t.feedTeamRef, name: t.name, shortName: t.shortName, crestUrl: t.crestUrl },
    });
  }

  const matchdays = [...new Set(feed.fixtures.map((f) => f.matchday))];
  for (const number of matchdays) {
    await db.gameweek.upsert({
      where: { season_number: { season: feed.season, number } },
      update: {},
      create: { season: feed.season, number },
    });
  }

  const teams = await db.team.findMany({ select: { id: true, feedTeamRef: true } });
  const teamIdByRef = new Map(teams.map((t) => [t.feedTeamRef, t.id]));
  const gameweeks = await db.gameweek.findMany({ where: { season: feed.season }, select: { id: true, number: true } });
  const gameweekIdByNumber = new Map(gameweeks.map((g) => [g.number, g.id]));

  const existing = await db.fixture.findMany({
    where: { feedMatchRef: { in: feed.fixtures.map((f) => f.feedMatchRef) } },
  });
  const existingByRef = new Map(existing.map((f) => [f.feedMatchRef, f]));

  let fixturesWritten = 0;
  let fixturesUnchanged = 0;
  let fixturesSkipped = 0;
  for (const f of feed.fixtures) {
    const gameweekId = gameweekIdByNumber.get(f.matchday);
    const homeTeamId = teamIdByRef.get(f.homeTeamRef);
    const awayTeamId = teamIdByRef.get(f.awayTeamRef);
    if (!gameweekId || !homeTeamId || !awayTeamId) {
      fixturesSkipped++;
      continue;
    }

    const data = {
      gameweekId,
      homeTeamId,
      awayTeamId,
      kickoffUtc: new Date(f.kickoffUtc),
      status: f.status,
      homeScore: f.homeScore,
      awayScore: f.awayScore,
    };

    const current = existingByRef.get(f.feedMatchRef);
    if (
      current &&
      current.gameweekId === data.gameweekId &&
      current.homeTeamId === data.homeTeamId &&
      current.awayTeamId === data.awayTeamId &&
      current.kickoffUtc.getTime() === data.kickoffUtc.getTime() &&
      current.status === data.status &&
      current.homeScore === data.homeScore &&
      current.awayScore === data.awayScore
    ) {
      fixturesUnchanged++;
      continue;
    }

    // Atomic guarded write: only touch rows that aren't admin-overridden.
    // Avoids a read-then-write race where an admin's override could land
    // between a findUnique check and a separate upsert.
    const updated = await db.fixture.updateMany({
      where: { feedMatchRef: f.feedMatchRef, resultOverridden: false },
      data,
    });

    if (updated.count === 0) {
      const existing = await db.fixture.findUnique({
        where: { feedMatchRef: f.feedMatchRef },
        select: { id: true },
      });
      if (existing) {
        // resultOverridden — leave it alone.
        fixturesSkipped++;
        continue;
      }
      await db.fixture.create({ data: { ...data, feedMatchRef: f.feedMatchRef } });
    }
    fixturesWritten++;
  }

  return { teams: feed.teams.length, gameweeks: matchdays.length, fixturesWritten, fixturesUnchanged, fixturesSkipped };
}
