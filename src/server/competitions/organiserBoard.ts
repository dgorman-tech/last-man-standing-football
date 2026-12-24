// What the organiser needs to run the week. It says whether a pick is in, never
// what it is, or that someone sat out: the organiser is usually playing too.
import type { PrismaClient } from "@/generated/prisma/client";
import { entrantName } from "@/lib/entrantName";

export type BoardPlayer = {
  id: string;
  name: string;
  isYou: boolean;
  state: "in" | "out" | "won";
  pickIn: boolean;
  hasPaid: boolean;
  /** Has to be asked: still in, no pick, deadline not passed. */
  canChase: boolean;
  /** Added by hand and still without a PIN, so the organiser picks for them. */
  youPickForThem: boolean;
  /** Plays with a name and PIN, so can be sent a link back in. */
  isGuest: boolean;
};

export type OrganiserBoard = {
  week: { number: number; locksAt: Date; open: boolean } | null;
  players: BoardPlayer[];
};

export async function organiserBoard(
  db: PrismaClient, competitionId: string, organiserUserId: string, now = new Date(),
): Promise<OrganiserBoard> {
  const round = await db.round.findFirst({
    where: { competitionId }, orderBy: { roundNumber: "desc" },
    select: { id: true, roundNumber: true, picksLockAt: true, status: true },
  });
  const entrants = await db.entrant.findMany({
    where: { competitionId },
    orderBy: { joinedAt: "asc" },
    select: {
      id: true, userId: true, status: true, hasPaid: true, displayName: true, guestNameKey: true, addedByOrganizer: true,
      user: { select: { name: true, email: true, deletedAt: true } },
      guestCredential: { select: { entrantId: true } },
    },
  });
  const inRound = { where: { roundId: round?.id ?? "" }, distinct: ["entrantId" as const], select: { entrantId: true } };
  const [picks, sitting] = await Promise.all([
    db.pick.findMany(inRound),
    db.cardPlay.findMany({ ...inRound, where: { ...inRound.where, cardType: "ABSTAIN" } }),
  ]);
  const done = new Set([...picks, ...sitting].map((p) => p.entrantId));
  const open = round?.status === "OPEN" && round.picksLockAt > now;

  return {
    week: round && { number: round.roundNumber, locksAt: round.picksLockAt, open },
    players: entrants.map((e) => {
      const state = e.status === "ALIVE" ? "in" : e.status === "WINNER" ? "won" : "out";
      const isYou = e.userId === organiserUserId;
      const pickIn = done.has(e.id);
      const isGuest = e.guestNameKey != null;
      return {
        id: e.id,
        name: entrantName(e),
        isYou,
        state,
        pickIn,
        hasPaid: e.hasPaid,
        canChase: open && state === "in" && !pickIn && !isYou && !e.user.deletedAt,
        youPickForThem: e.addedByOrganizer && !e.guestCredential,
        isGuest,
      };
    }),
  };
}
