// Sync steps 2-3. picksLockAt is a live snapshot of the
// gameweek's first plausible kickoff while a round is OPEN, and frozen
// forever the moment the round locks.
import type { PrismaClient } from "@/generated/prisma/client";
import { playableFixtures } from "./gameweekWindow";

export async function refreshOpenRoundLocks(db: PrismaClient, now = new Date()): Promise<number> {
  const rounds = await db.round.findMany({
    where: { status: "OPEN" },
    select: { id: true, gameweekId: true, picksLockAt: true },
  });

  let updated = 0;
  for (const round of rounds) {
    const fixtures = await db.fixture.findMany({
      where: { gameweekId: round.gameweekId },
      select: { kickoffUtc: true, status: true },
    });
    const first = playableFixtures(fixtures)[0];
    // No choice means no deadline. Keep a wholly postponed week open
    // until a new kick-off arrives, without changing a locked round.
    const waiting = !first && fixtures.some((f) => f.status === "POSTPONED");
    const deadline = first?.kickoffUtc ?? (waiting && round.picksLockAt.getTime() <= now.getTime() + 86_400_000
      ? new Date(now.getTime() + 2 * 86_400_000) : null);
    if (deadline && deadline.getTime() !== round.picksLockAt.getTime()) {
      const result = await db.round.updateMany({
        where: { id: round.id, status: "OPEN", picksLockAt: round.picksLockAt },
        data: { picksLockAt: deadline },
      });
      updated += result.count;
    }
  }
  return updated;
}

export async function lockDueRounds(db: PrismaClient, now: Date = new Date()): Promise<number> {
  const { count } = await db.round.updateMany({
    where: { status: "OPEN", picksLockAt: { lte: now } },
    data: { status: "LOCKED" },
  });
  // Joining closes when round 1 locks: OPEN → ACTIVE.
  await db.competition.updateMany({
    where: { status: "OPEN", rounds: { some: { roundNumber: 1, status: { not: "OPEN" } } } },
    data: { status: "ACTIVE" },
  });
  return count;
}
