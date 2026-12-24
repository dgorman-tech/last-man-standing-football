// The bits of a league every one of its screens needs.
import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import type { LeagueRules } from "@/lib/leagueRules";

export const leagueHeader = cache(async (id: string) => {
  const league = await prisma.competition.findUnique({
    where: { id },
    select: {
      id: true, name: true, cause: true, inviteCode: true, organizerId: true, status: true, settlementNote: true,
      joiningClosedAt: true, allowTeamReuse: true, cardsDisabledBelowEntrants: true, rulesChangedAt: true,
      cards: { select: { cardType: true, walletCount: true } },
      organizer: { select: { name: true } },
      rounds: { where: { roundNumber: 1 }, select: { picksLockAt: true } },
    },
  });
  if (!league) notFound();
  const firstLock = league.rounds[0]?.picksLockAt ?? null;
  const rules: LeagueRules = {
    allowTeamReuse: league.allowTeamReuse, cards: league.cards, cardsDisabledBelowEntrants: league.cardsDisabledBelowEntrants,
  };
  return { ...league, rules, firstLock, started: league.status !== "OPEN" || (firstLock != null && isPast(firstLock)) };
});

function isPast(date: Date): boolean {
  return date.getTime() <= Date.now();
}

/** Whether this player still owes a pick for a week that's open. */
export async function pickDue(competitionId: string, entrant: { id: string; status: string }): Promise<boolean> {
  if (entrant.status !== "ALIVE") return false;
  const round = await prisma.round.findFirst({
    where: { competitionId, status: "OPEN", picksLockAt: { gt: new Date() } },
    orderBy: { roundNumber: "desc" },
    select: { picks: { where: { entrantId: entrant.id }, select: { id: true } }, cardPlays: { where: { entrantId: entrant.id, cardType: "ABSTAIN" }, select: { id: true } } },
  });
  return round != null && round.picks.length === 0 && round.cardPlays.length === 0;
}
