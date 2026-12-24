import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { CURRENT_SEASON } from "@/lib/season";
import { longDay } from "@/lib/time";
import { requireUser } from "@/server/competitions/access";
import { playableFixtures } from "@/server/sync/gameweekWindow";
import { Page, Shell } from "@/components/table/Shell";
import { NewLeagueForm } from "./NewLeagueForm";

export const metadata: Metadata = { title: "Start a league" };

function isFuture(date: Date): boolean {
  return date.getTime() > Date.now();
}

export default async function NewLeaguePage() {
  await requireUser("/competitions/new");
  // Weeks that can still be started: first kick-off yet to come.
  const gameweeks = await prisma.gameweek.findMany({
    where: { season: CURRENT_SEASON, fixtures: { some: {} } },
    include: { fixtures: { select: { kickoffUtc: true, status: true } } },
    orderBy: { number: "asc" },
  });
  const weeks = gameweeks.flatMap((gw) => {
    const first = playableFixtures(gw.fixtures)[0];
    return first && isFuture(first.kickoffUtc) ? [{ number: gw.number, label: longDay(first.kickoffUtc), at: first.kickoffUtc.getTime() }] : [];
  }).sort((a, b) => a.at - b.at);

  return (
    <Shell>
      {weeks.length === 0
        ? <Page title="Start a league"><p>There are no matches to pick from yet. The season may be over, or the new fixtures aren&apos;t out. Try again in a few days.</p></Page>
        : <NewLeagueForm weeks={weeks.map(({ number, label }) => ({ number, label }))} />}
    </Shell>
  );
}
