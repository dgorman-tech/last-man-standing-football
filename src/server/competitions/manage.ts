// Organizer-only competition management. Each core re-checks the organizer
// itself (defence in depth) even though the action wrapper also gates via
// requireOrganizer. Session-agnostic: takes db + actorUserId.
import { type PrismaClient } from "@/generated/prisma/client";
import {
  renameCompetitionSchema, entrantTargetSchema, competitionTargetSchema, setPaidSchema, settlementNoteSchema, configureRulesSchema, type ActionResult,
} from "@/lib/validation";
import { effectiveCards, EXTRAS, type ExtraKey } from "@/lib/leagueRules";
import { guestUserIds } from "@/server/guests/guests";
import { lockLeague } from "@/server/guests/names";

async function assertOrganizer(
  db: PrismaClient, actorUserId: string, competitionId: string,
): Promise<ActionResult> {
  const c = await db.competition.findUnique({ where: { id: competitionId }, select: { organizerId: true } });
  if (!c) return { ok: false, error: "League not found." };
  if (c.organizerId !== actorUserId) return { ok: false, error: "Only the organiser can do that." };
  return { ok: true, data: undefined };
}

export async function renameCompetition(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = renameCompetitionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const gate = await assertOrganizer(db, actorUserId, parsed.data.competitionId);
  if (!gate.ok) return gate;
  await db.competition.update({ where: { id: parsed.data.competitionId }, data: { name: parsed.data.name, cause: parsed.data.cause } });
  await db.auditLog.create({ data: { actorId: actorUserId, action: "competition_renamed", target: `competition:${parsed.data.competitionId}` } });
  return { ok: true, data: undefined };
}

export async function closeJoining(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = competitionTargetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };
  const gate = await assertOrganizer(db, actorUserId, parsed.data.competitionId);
  if (!gate.ok) return gate;
  await db.competition.update({ where: { id: parsed.data.competitionId }, data: { joiningClosedAt: new Date() } });
  await db.auditLog.create({ data: { actorId: actorUserId, action: "joining_closed", target: `competition:${parsed.data.competitionId}` } });
  return { ok: true, data: undefined };
}

export async function removeEntrant(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = entrantTargetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };
  const { competitionId, entrantId } = parsed.data;
  return db.$transaction(async (tx): Promise<ActionResult> => {
    await lockLeague(tx, competitionId);
    const league = await tx.competition.findUnique({ where: { id: competitionId }, select: { organizerId: true, status: true } });
    if (league?.organizerId !== actorUserId) return { ok: false, error: "Only the organiser can do that." };
    const entrant = await tx.entrant.findUnique({ where: { id: entrantId }, select: { competitionId: true, userId: true } });
    if (entrant?.competitionId !== competitionId) return { ok: false, error: "That player isn't in this league." };
    if (entrant.userId === actorUserId) return { ok: false, error: "You can't remove yourself. Delete the league instead." };
    const guests = await guestUserIds(tx, { id: entrantId });
    // The scheduled sync may be hours behind the actual first kick-off.
    const [first] = await tx.$queryRaw<{ picksLockAt: Date }[]>`
      SELECT "picksLockAt" FROM "Round" WHERE "competitionId" = ${competitionId}
      AND "roundNumber" = 1 AND status = 'OPEN' FOR SHARE`;
    if (league.status !== "OPEN" || !first || first.picksLockAt.getTime() <= Date.now()) {
      return { ok: false, error: "You can only remove players before the first week starts." };
    }
    await tx.entrant.delete({ where: { id: entrantId } }); // picks, sessions and the rest cascade
    await tx.user.deleteMany({ where: { id: { in: guests } } });
    await tx.auditLog.create({ data: { actorId: actorUserId, action: "entrant_removed", target: `entrant:${entrantId}` } });
    return { ok: true, data: undefined };
  });
}

export async function configureRules(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = configureRulesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Those rules don't work." };
  const gate = await assertOrganizer(db, actorUserId, parsed.data.competitionId);
  if (!gate.ok) return gate;
  const { competitionId, allowTeamReuse, cardsDisabledBelowEntrants } = parsed.data;
  const cards = effectiveCards({ allowTeamReuse, cards: parsed.data.cards });

  return db.$transaction(async (tx): Promise<ActionResult> => {
    // Picks take a shared lock on this row, so none can land mid-change.
    await tx.$queryRaw`SELECT id FROM "Competition" WHERE id = ${competitionId} FOR UPDATE`;
    const current = await tx.competition.findUniqueOrThrow({
      where: { id: competitionId },
      select: { status: true, rounds: { where: { roundNumber: 1 }, select: { picksLockAt: true } } },
    });
    // Check the clock as well as the status: the status only flips at the next sync.
    const firstLock = current.rounds[0]?.picksLockAt;
    if (current.status !== "OPEN" || (firstLock && firstLock.getTime() <= Date.now())) {
      return { ok: false, error: "The rules are fixed once the first week starts." };
    }
    const played = await tx.cardPlay.findMany({ where: { competitionId, cardType: { not: "PEEK" } }, distinct: ["cardType"], select: { cardType: true } });
    const dropped = played.find((p) => !cards.some((c) => c.cardType === p.cardType));
    if (dropped) {
      return { ok: false, error: `Someone has already used ${EXTRAS[dropped.cardType as ExtraKey].name}, so it has to stay on.` };
    }
    await tx.competitionCard.deleteMany({ where: { competitionId } });
    await tx.competitionCard.createMany({ data: cards.map((c) => ({ competitionId, ...c })) });
    // Existing picks follow allowTeamReuse through the foreign key.
    await tx.competition.update({
      where: { id: competitionId },
      data: { allowTeamReuse, cardsDisabledBelowEntrants, rulesChangedAt: new Date() },
    });
    await tx.auditLog.create({
      data: { actorId: actorUserId, action: "rules_configured", target: `competition:${competitionId}`, after: { allowTeamReuse, cards, cardsDisabledBelowEntrants } },
    });
    return { ok: true, data: undefined };
  });
}

export async function deleteCompetition(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = competitionTargetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };
  const gate = await assertOrganizer(db, actorUserId, parsed.data.competitionId);
  if (!gate.ok) return gate;
  await db.auditLog.create({ data: { actorId: actorUserId, action: "competition_deleted", target: `competition:${parsed.data.competitionId}` } });
  await db.$transaction(async (tx) => {
    const guests = await guestUserIds(tx, { competitionId: parsed.data.competitionId });
    await tx.competition.delete({ where: { id: parsed.data.competitionId } }); // everything in the league cascades
    await tx.user.deleteMany({ where: { id: { in: guests } } });
  });
  return { ok: true, data: undefined };
}

export async function setEntrantPaid(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = setPaidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid input" };
  const gate = await assertOrganizer(db, actorUserId, parsed.data.competitionId);
  if (!gate.ok) return gate;
  const entrant = await db.entrant.findUnique({ where: { id: parsed.data.entrantId }, select: { competitionId: true } });
  if (!entrant || entrant.competitionId !== parsed.data.competitionId) return { ok: false, error: "That player isn't in this league." };
  await db.entrant.update({ where: { id: parsed.data.entrantId }, data: { hasPaid: parsed.data.hasPaid } });
  await db.auditLog.create({ data: { actorId: actorUserId, action: "paid_toggled", target: `entrant:${parsed.data.entrantId}` } });
  return { ok: true, data: undefined };
}

export async function setSettlementNote(db: PrismaClient, actorUserId: string, input: unknown): Promise<ActionResult> {
  const parsed = settlementNoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const gate = await assertOrganizer(db, actorUserId, parsed.data.competitionId);
  if (!gate.ok) return gate;
  await db.competition.update({ where: { id: parsed.data.competitionId }, data: { settlementNote: parsed.data.note } });
  await db.auditLog.create({ data: { actorId: actorUserId, action: "settlement_note_updated", target: `competition:${parsed.data.competitionId}` } });
  return { ok: true, data: undefined };
}
