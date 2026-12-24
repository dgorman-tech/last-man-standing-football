// GDPR access: a JSON snapshot of the requesting user's own data only.
import { type PrismaClient } from "@/generated/prisma/client";

export async function exportUserData(db: PrismaClient, userId: string) {
  // findUniqueOrThrow is deliberate here (unlike deleteAccount's ActionResult
  // envelope): the caller is an authenticated action wrapper that already
  // guarantees a valid session user id, so a missing user is a bug, not a
  // user-facing error to surface via a result envelope.
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      entrants: {
        select: {
          id: true,
          competitionId: true,
          displayName: true,
          status: true,
          joinedAt: true,
          competition: { select: { name: true } },
          picks: { select: { roundId: true, result: true, submittedAt: true, team: { select: { name: true } } } },
        },
      },
    },
  });
  const events = await db.event.findMany({ where: { userId }, select: { type: true, competitionId: true, createdAt: true } });
  return {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, name: user.name, email: user.email },
    entrants: user.entrants,
    events,
  };
}
