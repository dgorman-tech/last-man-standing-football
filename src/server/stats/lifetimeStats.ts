// A signed-in player's record across every league they've been in. Uses the same
// verdicts as the weekly results so the two can't disagree.
import type { PrismaClient } from "@/generated/prisma/client";
import { roundVerdict, type Verdict } from "@/server/results/roundVerdict";

const SURVIVED: ReadonlySet<Verdict> = new Set(["won", "sat_out", "won_match", "match_off", "reinstated"]);

export type StatTeam = { id: string; name: string; shortName: string; crestUrl: string | null };
export type LeagueRun = {
  competitionId: string;
  name: string;
  outcome: "won" | "shared" | "out" | "playing";
  weeks: number;
  /** One entry per settled week they were part of. */
  picks: { week: number; teams: StatTeam[]; survived: boolean }[];
};
export type LifetimeStats = {
  leagues: number;
  wins: number;
  weeksSurvived: number;
  bestRun: { weeks: number; league: string } | null;
  mostPicked: { team: StatTeam; count: number } | null;
  letDownBy: { team: StatTeam; count: number } | null;
  runs: LeagueRun[];
};

function top(teams: StatTeam[]): { team: StatTeam; count: number } | null {
  const tally = new Map<string, { team: StatTeam; count: number }>();
  for (const team of teams) {
    const row = tally.get(team.id) ?? { team, count: 0 };
    row.count++;
    tally.set(team.id, row);
  }
  return [...tally.values()].sort((a, b) => b.count - a.count || a.team.name.localeCompare(b.team.name))[0] ?? null;
}

export async function lifetimeStats(db: PrismaClient, userId: string, now = new Date()): Promise<LifetimeStats> {
  const entrants = await db.entrant.findMany({
    // A league counts once its first deadline has passed.
    where: { userId, competition: { rounds: { some: { roundNumber: 1, picksLockAt: { lte: now } } } } },
    orderBy: { joinedAt: "desc" },
    select: {
      status: true, eliminationReason: true,
      eliminatedInRound: { select: { roundNumber: true } },
      competition: {
        select: {
          id: true, name: true, status: true,
          rounds: { where: { status: "RESOLVED" }, orderBy: { roundNumber: "asc" }, select: { id: true, roundNumber: true } },
          _count: { select: { entrants: true } },
          entrants: { where: { status: "WINNER" }, select: { id: true } },
        },
      },
      picks: { select: { roundId: true, result: true, team: { select: { id: true, name: true, shortName: true, crestUrl: true } } } },
      cardPlays: { where: { cardType: "ABSTAIN" }, select: { roundId: true } },
    },
  });

  const picked: StatTeam[] = [];
  const letDown: StatTeam[] = [];
  const runs = entrants.map((e): LeagueRun => {
    const { competition: c } = e;
    const complete = c.status === "COMPLETE";
    const sat = new Set(e.cardPlays.map((p) => p.roundId));
    const lastRound = c.rounds.at(-1)?.roundNumber;
    const picks: LeagueRun["picks"] = [];
    for (const round of c.rounds) {
      const mine = e.picks.filter((p) => p.roundId === round.id);
      const verdict = roundVerdict(
        { status: e.status, outInRound: e.eliminatedInRound?.roundNumber ?? null, eliminationReason: e.eliminationReason },
        { number: round.roundNumber, isFinal: complete && round.roundNumber === lastRound },
        mine.map((p) => p.result),
        sat.has(round.id),
      );
      if (verdict === "already_out" || verdict === "not_playing") continue;
      const teams = mine.map((p) => p.team);
      picked.push(...teams);
      if (verdict === "out_lost") letDown.push(...teams);
      picks.push({ week: round.roundNumber, teams, survived: SURVIVED.has(verdict) });
    }
    const won = e.status === "WINNER" && c._count.entrants > 1; // winning on your own doesn't count
    return {
      competitionId: c.id,
      name: c.name,
      outcome: won ? (c.entrants.length > 1 ? "shared" : "won") : e.status === "ELIMINATED" ? "out" : complete ? "out" : "playing",
      weeks: picks.filter((p) => p.survived).length,
      picks,
    };
  });

  const best = [...runs].sort((a, b) => b.weeks - a.weeks)[0];
  return {
    leagues: runs.length,
    wins: runs.filter((r) => r.outcome === "won" || r.outcome === "shared").length,
    weeksSurvived: runs.reduce((n, r) => n + r.weeks, 0),
    bestRun: best && best.weeks > 0 ? { weeks: best.weeks, league: best.name } : null,
    mostPicked: top(picked),
    letDownBy: top(letDown),
    runs,
  };
}
