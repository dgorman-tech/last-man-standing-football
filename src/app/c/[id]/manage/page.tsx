import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { effectiveCards } from "@/lib/leagueRules";
import { formatDeadline } from "@/lib/time";
import { requireOrganizer } from "@/server/competitions/access";
import { organiserBoard } from "@/server/competitions/organiserBoard";
import { leagueHeader } from "@/server/league/leagueHeader";
import { siteUrl } from "@/server/siteUrl";
import { Shell } from "@/components/table/Shell";
import { RunBoard } from "./RunBoard";
import { Settings } from "./Settings";

export const metadata: Metadata = { title: "Organise" };

export default async function OrganisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { userId } = await requireOrganizer(id);
  const [league, board, base] = [await leagueHeader(id), await organiserBoard(prisma, id, userId), await siteUrl()];
  const you = board.players.find((p) => p.isYou);
  const open = board.week?.open ?? false;
  return (
    <Shell league={{ id, current: "manage", isOrganiser: true, pickDue: open && you?.state === "in" && !you.pickIn }}>
      <div className="wrap page">
        <p className="soft">{league.name}. Only you can see this page.</p>
        <h1>Organise</h1>
        <RunBoard
          id={id} league={league.name} cause={league.cause} url={`${base}/c/${id}`} started={league.started}
          week={board.week ? { number: board.week.number, open, locks: formatDeadline(board.week.locksAt) } : null}
          players={board.players}
        />
        <Settings
          id={id} name={league.name} cause={league.cause} note={league.settlementNote}
          started={league.started} joiningClosed={league.joiningClosedAt != null}
          rules={{
            reuse: league.allowTeamReuse, cutoff: String(league.cardsDisabledBelowEntrants ?? ""),
            extras: Object.fromEntries(effectiveCards(league.rules).map((c) => [c.cardType, c.walletCount])),
          }}
          players={board.players.filter((p) => !p.isYou).map((p) => ({ id: p.id, name: p.name }))}
        />
      </div>
    </Shell>
  );
}
