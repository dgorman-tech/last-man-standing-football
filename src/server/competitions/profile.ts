// Per-competition display name. An entrant may only rename *themselves*.
import { type PrismaClient } from "@/generated/prisma/client";
import { setDisplayNameSchema, type ActionResult } from "@/lib/validation";
import { entrantName } from "@/lib/entrantName";
import { isNameTaken, lockLeague, nameKey, nameTaken, tidyName } from "@/server/guests/names";

export async function setDisplayName(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = setDisplayNameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const entrant = await db.entrant.findUnique({ where: { id: parsed.data.entrantId }, select: { userId: true, competitionId: true, guestNameKey: true, user: { select: { name: true, email: true, deletedAt: true } } } });
  if (!entrant) return { ok: false, error: "We can't find that player." };
  if (entrant.userId !== actorUserId) return { ok: false, error: "You can only change your own name." };
  const { entrantId, displayName } = parsed.data;
  const isGuest = entrant.guestNameKey != null; // a guest's name is also how they get back in
  if (isGuest && !displayName) return { ok: false, error: "Put your name in so people know who you are." };
  const name = entrantName({ displayName, user: entrant.user });
  return db.$transaction(async (tx): Promise<ActionResult> => {
    await lockLeague(tx, entrant.competitionId);
    if (await isNameTaken(tx, entrant.competitionId, name, entrantId)) return { ok: false, error: nameTaken(name) };
    await tx.entrant.update({
      where: { id: entrantId },
      data: { displayName: displayName && tidyName(displayName), ...(isGuest ? { guestNameKey: nameKey(name) } : {}) },
    });
    await tx.auditLog.create({ data: { actorId: actorUserId, action: "display_name_set", target: `entrant:${entrantId}` } });
    return { ok: true, data: undefined };
  });
}
