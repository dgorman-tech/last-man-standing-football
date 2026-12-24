import type { PrismaClient } from "@/generated/prisma/client";
import { clerkClient } from "@clerk/nextjs/server";

async function remove(id: string) {
  const client = await clerkClient();
  await client.users.deleteUser(id);
}

// Safe after a lost response, a concurrent worker or a user.deleted webhook.
export async function retryDeletion(db: PrismaClient, clerkId: string, erase = remove) {
  const where = { clerkId };
  try {
    await erase(clerkId);
  } catch (error) {
    if ((error as { status?: number } | null)?.status !== 404) {
      await db.pendingDeletion.updateMany({ where, data: { retryAt: new Date(Date.now() + 60_000) } });
      return false;
    }
  }
  await db.pendingDeletion.deleteMany({ where });
  return true;
}

export async function retryDueDeletions(db: PrismaClient) {
  const due = await db.pendingDeletion.findMany({
    where: { retryAt: { lte: new Date() } }, orderBy: { retryAt: "asc" }, take: 5,
  });
  await Promise.all(due.map(({ clerkId }) => retryDeletion(db, clerkId)));
}
