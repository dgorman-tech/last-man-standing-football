import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { cardWalletRemaining } from "@/lib/cards";
import { entrantName } from "@/lib/entrantName";
import { effectiveCards, type ExtraKey } from "@/lib/leagueRules";
import { longDay, ukTime } from "@/lib/time";
import { requireEntrant, requireOrganizer } from "@/server/competitions/access";
import { playerToPickFor } from "@/server/guests/guests";
import { leagueHeader } from "@/server/league/leagueHeader";
import { pickBoard } from "@/server/picks/eligibility";
import { Shell } from "@/components/table/Shell";
import { PickForm } from "./PickForm";

export const metadata: Metadata = { title: "Pick" };

function isPast(date: Date): boolean {
  return date.getTime() <= Date.now();
}

export default async function PickPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ for?: string }>;
}) {
  const { id } = await params;
  const forId = (await searchParams).for;
  const league = await leagueHeader(id);

  let entrantId: string;
  let isOrganiser = true;
  if (forId) {
    const { userId } = await requireOrganizer(id);
    entrantId = (await playerToPickFor(prisma, userId, id, forId)) ?? redirect(`/c/${id}/manage`);
  } else {
    const me = await requireEntrant(id);
    entrantId = me.id;
    isOrganiser = league.organizerId === me.userId;
  }
  const player = await prisma.entrant.findUniqueOrThrow({
    where: { id: entrantId },
    include: { user: { select: { name: true, email: true, deletedAt: true } }, eliminatedInRound: { select: { roundNumber: true } } },
  });
  const round = await prisma.round.findFirst({
    where: { competitionId: id }, orderBy: { roundNumber: "desc" },
    include: { picks: { where: { entrantId }, orderBy: { submittedAt: "asc" } }, cardPlays: { where: { entrantId } } },
  });
  const tabs = { id, current: forId ? "manage" as const : "pick" as const, isOrganiser, pickDue: false };

  const closed =
    player.status === "ELIMINATED" ? { title: "Nothing to pick", text: `You went out in week ${player.eliminatedInRound?.roundNumber}. You can still watch the rest of them sweat.` }
    : player.status === "WINNER" ? { title: "Nothing left to pick", text: "You're the last one standing. Enjoy it." }
    : !round || league.status === "COMPLETE" ? { title: "Nothing to pick", text: "This league has finished." }
    : round.status !== "OPEN" || isPast(round.picksLockAt) ? { title: "Picks are locked", text: `Week ${round.roundNumber} is under way. The next week opens once every result is in.` }
    : null;
  if (closed || !round) {
    return (
      <Shell league={tabs}>
        <div className="wrap page narrow stack">
          <h1>{closed?.title}</h1>
          <p>{closed?.text}</p>
          <Link className="btn" href={`/c/${id}`}>{player.status === "ELIMINATED" ? "See who's left" : "Go to the league"}</Link>
        </div>
      </Shell>
    );
  }

  const board = await pickBoard(prisma, entrantId, round.id);
  if (!board.matches.length) {
    return (
      <Shell league={tabs}>
        <div className="wrap page narrow stack">
          <h1>We’re waiting for fixtures</h1>
          <p>There’s nothing to pick in week {round.roundNumber} just yet. Check back when the dates are in.</p>
          {round.picks.length || round.cardPlays.length ? <p>Your choice is still saved. If a picked match doesn’t count, you stay in and can use that team again.</p> : null}
          <Link className="btn" href={`/c/${id}`}>Back to the league</Link>
        </div>
      </Shell>
    );
  }
  const wallet = await cardWalletRemaining(prisma, id, entrantId, round.id);
  const alive = await prisma.entrant.count({ where: { competitionId: id, status: "ALIVE" } });
  const extrasOff = league.cardsDisabledBelowEntrants != null && alive < league.cardsDisabledBelowEntrants;
  // Hand-added players keep it simple: one team, no extras.
  const extras = forId || extrasOff ? [] : effectiveCards(league.rules)
    .map((c) => ({ key: c.cardType, left: wallet[c.cardType] })).filter((c) => c.left > 0);
  const days = new Map<string, { fixtureId: string; time: string; home: (typeof board.matches)[number]["home"]; away: (typeof board.matches)[number]["away"] }[]>();
  for (const m of board.matches) {
    const day = longDay(m.kickoffUtc);
    days.set(day, [...(days.get(day) ?? []), { fixtureId: m.fixtureId, time: ukTime(m.kickoffUtc), home: m.home, away: m.away }]);
  }
  const played = round.cardPlays[0]?.cardType;

  return (
    <Shell league={tabs}>
      <PickForm
        key={round.id} roundId={round.id}
        competitionId={id} forEntrant={forId ? { id: entrantId, name: entrantName(player) } : null}
        week={round.roundNumber} locksAt={round.picksLockAt.toISOString()}
        days={[...days].map(([day, matches]) => ({ day, matches }))}
        restarted={board.restarted}
        extras={extras}
        current={{ teams: round.picks.map((p) => p.teamId), extra: played && played !== "PEEK" ? (played as ExtraKey) : null }}
      />
    </Shell>
  );
}
