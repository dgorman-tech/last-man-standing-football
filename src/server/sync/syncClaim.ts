// One shared row records when a sync last started, so any number of visitors
// trigger at most one refresh per interval.
import type { PrismaClient } from "@/generated/prisma/client";

export const VISIT_SYNC_INTERVAL_MS = 15 * 60_000;
const ID = "feed";

/** True for exactly one caller once the interval has passed. */
export async function claimSync(db: PrismaClient, now: Date = new Date()): Promise<boolean> {
  const { count } = await db.syncState.updateMany({
    where: { id: ID, startedAt: { lte: new Date(now.getTime() - VISIT_SYNC_INTERVAL_MS) } },
    data: { startedAt: now },
  });
  return count === 1;
}

/** The scheduled job always runs; recording it stops visitors repeating the work. */
export async function markSyncStarted(db: PrismaClient, now: Date = new Date()): Promise<void> {
  await db.syncState.upsert({ where: { id: ID }, update: { startedAt: now }, create: { id: ID, startedAt: now } });
}
