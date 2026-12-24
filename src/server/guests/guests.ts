// Everything a player without an account can do, and what an organiser can do
// for them. A guest is a User with no email, tied to one league.
import { type Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/validation";
import { JOINING_CLOSED, joiningState } from "@/server/competitions/joiningState";
import { submitPick } from "@/server/picks/submitPick";
import { isNameTaken, lockLeague, nameKey, nameTaken, tidyName } from "./names";
import { hashPin, pinProblem, verifyPin } from "./pin";
import { claimAddress, claimNameAttempt, clearNameAttempts } from "./throttle";
import { hashToken, newToken, RETURN_LINK_MS } from "./tokens";

const MAX_PLAYERS = 500;
const MAX_NAME = 20;
const BUSY = "Too many tries from here. Wait 15 minutes and try again.";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });

function nameProblem(name: string): string | null {
  if (!name) return "Put your name in so people know who you are.";
  return name.length > MAX_NAME ? `Keep your name to ${MAX_NAME} letters or fewer.` : null;
}

/** Call with the league locked. */
async function createPlayer(
  tx: Prisma.TransactionClient, competitionId: string, name: string, addedByOrganizer: boolean,
): Promise<{ id: string; userId: string } | Fail> {
  if (await isNameTaken(tx, competitionId, name)) return fail(nameTaken(name));
  if ((await tx.entrant.count({ where: { competitionId } })) >= MAX_PLAYERS) return fail("This league is full.");
  const user = await tx.user.create({ data: { name } });
  return tx.entrant.create({
    data: { competitionId, userId: user.id, displayName: name, guestNameKey: nameKey(name), addedByOrganizer },
    select: { id: true, userId: true },
  });
}

export async function joinAsGuest(
  db: PrismaClient, input: { inviteCode: string; name: string; pin: string; address: string | null },
): Promise<ActionResult<{ competitionId: string; entrantId: string }>> {
  const name = tidyName(input.name);
  const problem = nameProblem(name) ?? pinProblem(input.pin);
  if (problem) return fail(problem);
  const league = await db.competition.findUnique({
    where: { inviteCode: input.inviteCode.trim().toLowerCase() }, select: { id: true },
  });
  if (!league) return fail("We can't find that league. Check the link.");
  if (!(await claimAddress(db, "join", input.address))) return fail(BUSY);
  const pinHash = await hashPin(input.pin); // slow, so done before taking the lock

  return db.$transaction(async (tx) => {
    await lockLeague(tx, league.id);
    const state = await joiningState(tx, league.id);
    if (state !== "open") return fail(JOINING_CLOSED[state]);
    const player = await createPlayer(tx, league.id, name, false);
    if ("ok" in player) return player;
    await tx.guestCredential.create({ data: { entrantId: player.id, pinHash } });
    await tx.auditLog.create({ data: { actorId: player.userId, action: "guest_joined", target: `competition:${league.id}` } });
    return { ok: true, data: { competitionId: league.id, entrantId: player.id } };
  });
}

function waitText(until: Date, now: Date): string {
  const mins = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
  return mins < 60 ? `${mins} ${mins === 1 ? "minute" : "minutes"}` : `${Math.ceil(mins / 60)} ${mins <= 60 ? "hour" : "hours"}`;
}

export async function returnAsGuest(
  db: PrismaClient, input: { competitionId: string; name: string; pin: string; address: string | null }, now = new Date(),
): Promise<ActionResult<{ entrantId: string }>> {
  const key = nameKey(input.name);
  if (!key || key.length > MAX_NAME * 2 || !/^\d{4}$/.test(input.pin)) return fail("Put in your name and your four-number PIN.");
  if (!(await claimAddress(db, "return", input.address, now))) return fail(BUSY);
  const blockedUntil = await claimNameAttempt(db, input.competitionId, key, now);
  if (blockedUntil) return fail(`Too many tries. Wait ${waitText(blockedUntil, now)}, or ask your organiser for a link back in.`);

  const entrant = await db.entrant.findUnique({
    where: { competitionId_guestNameKey: { competitionId: input.competitionId, guestNameKey: key } },
    select: { id: true, guestCredential: { select: { pinHash: true } } },
  });
  // Same message, same time taken, whether the name or the PIN is wrong.
  if (!(await verifyPin(input.pin, entrant?.guestCredential?.pinHash)) || !entrant) {
    return fail("That name and PIN don't match. Try again, or ask your organiser for a link back in.");
  }
  await clearNameAttempts(db, input.competitionId, key);
  return { ok: true, data: { entrantId: entrant.id } };
}

async function organisersPlayer(db: PrismaClient, actorUserId: string, competitionId: string, entrantId: string) {
  return db.entrant.findFirst({
    where: {
      id: entrantId, competitionId,
      competition: { organizerId: actorUserId },
      user: { email: null, clerkId: null, deletedAt: null }, // guests and hand-added only
    },
    select: { id: true, addedByOrganizer: true, guestCredential: { select: { entrantId: true } } },
  });
}

const NOT_YOURS = "You can't do that for this player.";

/** A single-use link the organiser passes on. The organiser never sees a PIN. */
export async function createReturnLink(
  db: PrismaClient, actorUserId: string, input: { competitionId: string; entrantId: string }, now = new Date(),
): Promise<ActionResult<{ token: string }>> {
  const player = await organisersPlayer(db, actorUserId, input.competitionId, input.entrantId);
  if (!player) return fail(NOT_YOURS);
  const token = newToken();
  await db.$transaction([
    // Serialise replacements even if there is no previous link to lock.
    db.$queryRaw`SELECT id FROM "Entrant" WHERE id = ${player.id} FOR UPDATE`,
    db.guestReturnLink.deleteMany({ where: { entrantId: player.id } }),
    db.guestReturnLink.create({
      data: { entrantId: player.id, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + RETURN_LINK_MS) },
    }),
    db.auditLog.create({ data: { actorId: actorUserId, action: "guest_return_link", target: `entrant:${player.id}` } }),
  ]);
  return { ok: true, data: { token } };
}

/** What a return link is for, without using it up. */
export async function readReturnLink(db: PrismaClient, token: string, now = new Date()) {
  const link = await db.guestReturnLink.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      usedAt: true, expiresAt: true,
      entrant: { select: { displayName: true, competition: { select: { id: true, name: true } } } },
    },
  });
  return link && !link.usedAt && link.expiresAt > now ? link.entrant : null;
}

/** Sets a new PIN and signs every other device out. */
export async function redeemReturnLink(
  db: PrismaClient, input: { token: string; pin: string }, now = new Date(),
): Promise<ActionResult<{ competitionId: string; entrantId: string }>> {
  const problem = pinProblem(input.pin);
  if (problem) return fail(problem);
  const pinHash = await hashPin(input.pin);
  const tokenHash = hashToken(input.token);
  return db.$transaction(async (tx) => {
    const { count } = await tx.guestReturnLink.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now },
    });
    if (count === 0) return fail("This link has been used or has run out. Ask your organiser for a new one.");
    const { entrant } = await tx.guestReturnLink.findUniqueOrThrow({
      where: { tokenHash }, select: { entrant: { select: { id: true, competitionId: true, guestNameKey: true } } },
    });
    await tx.guestCredential.upsert({
      where: { entrantId: entrant.id },
      update: { pinHash, pinSetAt: now, resetAt: now },
      create: { entrantId: entrant.id, pinHash, pinSetAt: now, resetAt: now },
    });
    await tx.guestSession.deleteMany({ where: { entrantId: entrant.id } });
    return { ok: true, data: { competitionId: entrant.competitionId, entrantId: entrant.id } };
  });
}

/** For someone without a phone. Allowed after joining is closed, not after the start. */
export async function addPlayer(
  db: PrismaClient, actorUserId: string, input: { competitionId: string; name: string },
): Promise<ActionResult<{ entrantId: string }>> {
  const name = tidyName(input.name);
  const problem = nameProblem(name);
  if (problem) return fail(name ? problem : "Put their name in.");
  const league = await db.competition.findFirst({ where: { id: input.competitionId, organizerId: actorUserId }, select: { id: true } });
  if (!league) return fail("Only the organiser can do that.");
  return db.$transaction(async (tx) => {
    await lockLeague(tx, league.id);
    if ((await joiningState(tx, league.id)) === "started") return fail(JOINING_CLOSED.started);
    const player = await createPlayer(tx, league.id, name, true);
    if ("ok" in player) return player;
    await tx.auditLog.create({ data: { actorId: actorUserId, action: "guest_added", target: `entrant:${player.id}` } });
    return { ok: true, data: { entrantId: player.id } };
  });
}

/** Only for hand-added players who haven't taken over with their own PIN. */
export async function playerToPickFor(db: PrismaClient, actorUserId: string, competitionId: string, entrantId: string) {
  const player = await organisersPlayer(db, actorUserId, competitionId, entrantId);
  return player?.addedByOrganizer && !player.guestCredential ? player.id : null;
}

export async function pickForPlayer(
  db: PrismaClient, actorUserId: string, input: { competitionId: string; roundId: string; entrantId: string; teamId: string },
): Promise<ActionResult<{ pickId: string | null }>> {
  const id = await playerToPickFor(db, actorUserId, input.competitionId, input.entrantId);
  if (!id) return fail(NOT_YOURS);
  const result = await submitPick(db, id, { competitionId: input.competitionId, roundId: input.roundId, teamId: input.teamId });
  if (result.ok) {
    await db.auditLog.create({ data: { actorId: actorUserId, action: "pick_for_player", target: `entrant:${id}` } });
  }
  return result;
}

/** Guests exist only inside their league, so they go when it does. */
export async function guestUserIds(tx: Prisma.TransactionClient, where: Prisma.EntrantWhereInput): Promise<string[]> {
  const guests = await tx.entrant.findMany({ where: { ...where, user: { email: null, clerkId: null } }, select: { userId: true } });
  return guests.map((g) => g.userId);
}
