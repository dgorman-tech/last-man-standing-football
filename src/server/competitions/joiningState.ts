import type { Prisma } from "@/generated/prisma/client";

export type JoiningState = "open" | "closed_early" | "started";

/** Reads the clock as well as the status, which only flips at the next sync. */
export async function joiningState(db: Prisma.TransactionClient, competitionId: string, now = new Date()): Promise<JoiningState> {
  const c = await db.competition.findUniqueOrThrow({
    where: { id: competitionId },
    select: { status: true, joiningClosedAt: true, rounds: { where: { roundNumber: 1 }, select: { picksLockAt: true } } },
  });
  const firstLock = c.rounds[0]?.picksLockAt;
  if (c.status !== "OPEN" || (firstLock && firstLock <= now)) return "started";
  return c.joiningClosedAt ? "closed_early" : "open";
}

export const JOINING_CLOSED: Record<Exclude<JoiningState, "open">, string> = {
  closed_early: "The organiser has closed joining for this league.",
  started: "This league has already started, so nobody new can join.",
};
