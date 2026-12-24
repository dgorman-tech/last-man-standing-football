import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { siteUrl } from "@/server/siteUrl";
import { resultsText } from "@/lib/nudge";
import { rulesFor } from "@/lib/leagueRules";
import { formatDeadline } from "@/lib/time";
import { requireEntrant } from "@/server/competitions/access";
import { leagueHeader, pickDue } from "@/server/league/leagueHeader";
import { leagueView } from "@/server/league/leagueView";
import { seenWeek } from "@/server/league/seen";
import { Shell } from "@/components/table/Shell";
import { LeagueTable } from "./LeagueTable";
import { RulesList } from "./RulesList";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: (await leagueHeader(id)).name };
}

const week = (v?: string) => (v && /^\d{1,2}$/.test(v) ? Number(v) : undefined);

export default async function LeaguePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ show?: string; round?: string }>;
}) {
  const { id } = await params;
  const { show, round } = await searchParams;
  const me = await requireEntrant(id);
  const league = await leagueHeader(id);
  const view = await leagueView(prisma, {
    competitionId: id, entrantId: me.id, seen: await seenWeek(id), show: week(show), lookBack: week(round),
  });
  const isOrganiser = league.organizerId === me.userId;
  const base = await siteUrl();
  const share = view.settled > 0 && view.phase !== "results" ? resultsText({
    league: league.name,
    week: view.settled,
    out: view.people.filter((p) => p.run.some((r) => r.week === view.settled && r.out)).map((p) => p.name),
    standing: view.people.filter((p) => p.state !== "out").map((p) => p.name),
    nextLocks: view.phase === "open" && view.locksAt ? formatDeadline(view.locksAt) : null,
    url: view.phase === "done" ? `${base}/c/${id}/champion` : `${base}/c/${id}`,
  }) : null;

  return (
    <Shell league={{ id, current: "league", isOrganiser, pickDue: view.phase !== "results" && (await pickDue(id, me)) }}>
      <LeagueTable
        key={`${view.phase}-${view.settled}-${view.reveal ? "show" : ""}`}
        id={id} name={league.name} cause={league.cause} isOrganiser={isOrganiser} share={share}
        view={{ ...view, locksAt: view.locksAt?.toISOString() ?? null }}
      >
        <details className="more gap">
          <summary>The rules</summary>
          <div><RulesList rules={rulesFor(league.rules)} changedAt={league.rulesChangedAt} /></div>
        </details>
        {league.settlementNote ? (
          <details className="more">
            <summary>A note from {league.organizer.name ?? "the organiser"}</summary>
            <div><p className="note pre">{league.settlementNote}</p></div>
          </details>
        ) : null}
      </LeagueTable>
    </Shell>
  );
}
