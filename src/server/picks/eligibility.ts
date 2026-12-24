import type { PrismaClient } from "@/generated/prisma/client";
import { playableFixtures } from "@/server/sync/gameweekWindow";
import { teamUsage } from "./teamUsage";

export type PickTeam = {
  id: string;
  name: string;
  shortName: string;
  crestUrl: string | null;
  /** The opponent still needs this row, but this team counts in an earlier match. */
  playsEarlier: boolean;
  /** Round it was used in, or null if it's free to pick. */
  usedInRound: number | null;
};
export type PickMatch = { fixtureId: string; kickoffUtc: Date; home: PickTeam; away: PickTeam };
export type PickBoard = { matches: PickMatch[]; restarted: boolean };

/**
 * This round's matches with each side marked free or used. A pick binds to a
 * team's earliest match, so a second match in a double gameweek isn't listed
 * unless it brings in a team not seen yet.
 */
export async function pickBoard(db: PrismaClient, entrantId: string, roundId: string): Promise<PickBoard> {
  const round = await db.round.findUniqueOrThrow({
    where: { id: roundId },
    select: { gameweekId: true, competition: { select: { allowTeamReuse: true } } },
  });
  const team = { select: { id: true, name: true, shortName: true, crestUrl: true } };
  const fixtures = playableFixtures(await db.fixture.findMany({
    where: { gameweekId: round.gameweekId },
    select: { id: true, kickoffUtc: true, status: true, homeTeam: team, awayTeam: team },
  }));
  const { used, restarted } = await teamUsage(db, {
    entrantId,
    roundId,
    allowTeamReuse: round.competition.allowTeamReuse,
    playingTeamIds: new Set(fixtures.flatMap((f) => [f.homeTeam.id, f.awayTeam.id])),
  });
  const seen = new Set<string>();
  const matches: PickMatch[] = [];
  for (const f of fixtures) {
    if (seen.has(f.homeTeam.id) && seen.has(f.awayTeam.id)) continue;
    const side = (t: typeof f.homeTeam): PickTeam => ({ ...t, playsEarlier: seen.has(t.id), usedInRound: used.get(t.id) ?? null });
    matches.push({ fixtureId: f.id, kickoffUtc: f.kickoffUtc, home: side(f.homeTeam), away: side(f.awayTeam) });
    seen.add(f.homeTeam.id).add(f.awayTeam.id);
  }
  return { matches, restarted };
}
