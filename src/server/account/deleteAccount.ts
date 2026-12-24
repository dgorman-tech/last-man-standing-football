// GDPR erasure by tombstone: scrub personal fields, purge auth/push/notification
// rows, null telemetry userId, keep gameplay rows (they are other players' state).
import { type PrismaClient } from "@/generated/prisma/client";
import { type ActionResult } from "@/lib/validation";

export async function deleteAccount(db: PrismaClient, userId: string, providerId?: string): Promise<ActionResult> {
  await db.$transaction(async (tx) => {
    if (providerId) {
      await tx.pendingDeletion.upsert({ where: { clerkId: providerId }, create: { clerkId: providerId }, update: {} });
    }
    // Audit first — id only, never the email/name.
    await tx.auditLog.create({ data: { actorId: userId, action: "account_deleted", target: `user:${userId}` } });

    const entrants = await tx.entrant.findMany({ where: { userId }, select: { id: true } });
    const entrantIds = entrants.map((e) => e.id);
    if (entrantIds.length) {
      const theirs = { where: { entrantId: { in: entrantIds } } };
      await tx.notificationLog.deleteMany(theirs);
      await tx.guestCredential.deleteMany(theirs);
      await tx.guestSession.deleteMany(theirs);
      await tx.guestReturnLink.deleteMany(theirs);
    }
    // Per-competition names are personal data too; the UI shows "Deleted player".
    await tx.entrant.updateMany({ where: { userId }, data: { displayName: null, guestNameKey: null } });
    await tx.pushSubscription.deleteMany({ where: { userId } });
    await tx.event.updateMany({ where: { userId }, data: { userId: null } });

    // Pre-Clerk installations may still have old authentication data.
    await tx.$executeRaw`DELETE FROM "Session" WHERE "userId" = ${userId}`;
    await tx.$executeRaw`DELETE FROM "Account" WHERE "userId" = ${userId}`;
    await tx.$executeRaw`DELETE FROM "VerificationToken" WHERE identifier = (SELECT email FROM "User" WHERE id = ${userId})`;
    await tx.$executeRaw`UPDATE "User" SET "emailVerified" = NULL WHERE id = ${userId}`;
    await tx.user.update({
      where: { id: userId },
      data: {
        name: null,
        image: null,
        clerkId: null,
        deletedAt: new Date(),
        email: `deleted+${userId}@deleted.invalid`,
      },
    });
  });
  return { ok: true, data: undefined };
}
