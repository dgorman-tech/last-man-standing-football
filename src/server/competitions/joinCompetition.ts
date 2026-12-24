import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { joinCompetitionSchema, type ActionResult } from "@/lib/validation";
import { entrantName } from "@/lib/entrantName";
import { isNameTaken, lockLeague, nameTaken } from "@/server/guests/names";
import { JOINING_CLOSED, joiningState } from "./joiningState";

const ALREADY_IN = "You're already in this league.";

export async function joinCompetition(
  db: PrismaClient,
  userId: string,
  input: { inviteCode: unknown; displayName?: unknown },
): Promise<ActionResult<{ competitionId: string }>> {
  const parsed = joinCompetitionSchema.safeParse({ inviteCode: input.inviteCode, displayName: input.displayName });
  if (!parsed.success) return { ok: false, error: "Check the link and keep your name under 30 letters." };
  const league = await db.competition.findUnique({ where: { inviteCode: parsed.data.inviteCode }, select: { id: true } });
  if (!league) return { ok: false, error: "We can't find that league. Check the link." };
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true, deletedAt: true } });
  const { displayName } = parsed.data;
  const name = entrantName({ displayName, user });

  try {
    return await db.$transaction(async (tx): Promise<ActionResult<{ competitionId: string }>> => {
      await lockLeague(tx, league.id);
      if (await tx.entrant.findUnique({ where: { competitionId_userId: { competitionId: league.id, userId } }, select: { id: true } })) {
        return { ok: false, error: ALREADY_IN };
      }
      const state = await joiningState(tx, league.id);
      if (state !== "open") return { ok: false, error: JOINING_CLOSED[state] };
      if (await isNameTaken(tx, league.id, name)) return { ok: false, error: nameTaken(name) };
      await tx.entrant.create({ data: { competitionId: league.id, userId, displayName } });
      await tx.auditLog.create({ data: { actorId: userId, action: "entrant_joined", target: `competition:${league.id}` } });
      return { ok: true, data: { competitionId: league.id } };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { ok: false, error: ALREADY_IN };
    throw err;
  }
}
