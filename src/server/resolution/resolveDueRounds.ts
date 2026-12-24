// Sync step 4: load state for each LOCKED round, run the pure
// engine, and apply the outcome in one transaction per competition. The
// updateMany status guard makes concurrent cron runs safe: only one run
// can claim LOCKED → RESOLVED.
import type { PrismaClient } from "@/generated/prisma/client";
import { findNextRound, fixturesThatCount } from "@/server/sync/gameweekWindow";
import { resolveRound } from "./resolveRound";

export type ResolutionSummary = {
  roundId: string;
  competitionId: string;
  eliminated: number;
  reinstated: number;
  winners: number;
  competitionComplete: boolean;
};

export async function resolveDueRounds(db: PrismaClient, now: Date = new Date()): Promise<ResolutionSummary[]> {
  const dueRounds = await db.round.findMany({
    where: { status: "LOCKED" },
    include: { gameweek: true },
  });

  const summaries: ResolutionSummary[] = [];
  for (const round of dueRounds) {
    const gameweekFixtures = await db.fixture.findMany({
      where: { gameweekId: round.gameweekId },
      select: { id: true, status: true, homeTeamId: true, awayTeamId: true, homeScore: true, awayScore: true, kickoffUtc: true },
    });
    // A match moved out of the gameweek no longer holds the round up; the
    // engine voids any pick on it, same as a postponement.
    const fixtures = fixturesThatCount(gameweekFixtures, now);
    const aliveEntrants = await db.entrant.findMany({
      where: { competitionId: round.competitionId, status: "ALIVE" },
      select: { id: true },
    });
    const picks = await db.pick.findMany({
      where: { roundId: round.id },
      select: { id: true, entrantId: true, teamId: true, fixtureId: true },
    });
    const abstainPlays = await db.cardPlay.findMany({
      where: { roundId: round.id, cardType: "ABSTAIN" },
      select: { entrantId: true },
    });
    const abstainerIds = abstainPlays.map((p) => p.entrantId);
    const nextRound = await findNextRound(db, round.gameweek.season, round.gameweek.number, now);

    const outcome = resolveRound({ aliveEntrants, picks, abstainerIds, fixtures, isFinalGameweek: nextRound == null });
    if (!outcome.ready) continue;

    const summary = await db.$transaction(async (tx) => {
      const claimed = await tx.round.updateMany({
        where: { id: round.id, status: "LOCKED" },
        data: { status: "RESOLVED", resolvedAt: new Date() },
      });
      if (claimed.count === 0) return null; // another run beat us to it

      for (const po of outcome.pickOutcomes) {
        await tx.pick.update({ where: { id: po.pickId }, data: { result: po.result } });
      }
      for (const e of outcome.eliminations) {
        await tx.entrant.update({
          where: { id: e.entrantId },
          data: { status: "ELIMINATED", eliminatedInRoundId: round.id, eliminationReason: e.reason },
        });
      }
      for (const id of outcome.reinstatedEntrantIds) {
        await tx.entrant.update({ where: { id }, data: { reinstatedCount: { increment: 1 } } });
      }
      for (const id of outcome.winnerEntrantIds) {
        await tx.entrant.update({ where: { id }, data: { status: "WINNER" } });
      }

      if (outcome.competitionComplete) {
        await tx.competition.update({ where: { id: round.competitionId }, data: { status: "COMPLETE" } });
      } else {
        // isFinalGameweek was false, so nextRound is non-null here.
        const { gameweekId, picksLockAt } = nextRound!;
        await tx.round.create({
          data: {
            competitionId: round.competitionId,
            gameweekId,
            roundNumber: round.roundNumber + 1,
            picksLockAt,
          },
        });
      }

      const result: ResolutionSummary = {
        roundId: round.id,
        competitionId: round.competitionId,
        eliminated: outcome.eliminations.length,
        reinstated: outcome.reinstatedEntrantIds.length,
        winners: outcome.winnerEntrantIds.length,
        competitionComplete: outcome.competitionComplete,
      };
      await tx.auditLog.create({
        data: { action: "round_resolved", target: `round:${round.id}`, after: result },
      });
      return result;
    });

    if (summary) summaries.push(summary);
  }
  return summaries;
}
