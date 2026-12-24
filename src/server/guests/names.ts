import type { Prisma } from "@/generated/prisma/client";
import { entrantName } from "@/lib/entrantName";

export const tidyName = (name: string): string => name.normalize("NFKC").replace(/\s+/g, " ").trim();
export const nameKey = (name: string): string => tidyName(name).toLowerCase();

export const nameTaken = (name: string): string =>
  `There's already a ${tidyName(name)} playing. Add an initial so people can tell you apart.`;

/** Locks the league so two people can't take one name at the same moment. */
export async function lockLeague(tx: Prisma.TransactionClient, competitionId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Competition" WHERE id = ${competitionId} FOR UPDATE`;
}

/** Call with the league locked. */
export async function isNameTaken(
  tx: Prisma.TransactionClient, competitionId: string, name: string, exceptEntrantId?: string,
): Promise<boolean> {
  const others = await tx.entrant.findMany({
    where: { competitionId, ...(exceptEntrantId ? { id: { not: exceptEntrantId } } : {}) },
    select: { displayName: true, user: { select: { name: true, email: true, deletedAt: true } } },
  });
  const key = nameKey(name);
  return others.some((e) => !e.user.deletedAt && nameKey(entrantName(e)) === key);
}
