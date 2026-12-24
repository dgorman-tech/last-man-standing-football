import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { entrantName } from "@/lib/entrantName";
import { rulesFor } from "@/lib/leagueRules";
import { track } from "@/lib/telemetry";
import { Deadline } from "@/components/table/Deadline";
import { currentEntrant, getOptionalUser } from "@/server/competitions/access";
import { joiningState } from "@/server/competitions/joiningState";
import { guestsEnabled } from "@/server/guests/pin";
import { Man, Marks } from "@/components/table/Man";
import { Page, Shell } from "@/components/table/Shell";
import { RulesList } from "@/app/c/[id]/RulesList";
import { JoinForm } from "./JoinForm";

// Public even when joining has closed. Keep the organiser's note on the members' page.
const find = cache((code: string) => prisma.competition.findUnique({
  where: { inviteCode: decodeURIComponent(code).toLowerCase() },
  select: {
    id: true, name: true, inviteCode: true, cause: true, allowTeamReuse: true,
    cardsDisabledBelowEntrants: true, rulesChangedAt: true,
    organizer: { select: { name: true } },
    cards: { select: { cardType: true, walletCount: true } },
    rounds: { where: { roundNumber: 1 }, select: { picksLockAt: true } },
    entrants: { orderBy: { joinedAt: "asc" }, select: { id: true, displayName: true, user: { select: { name: true, email: true, deletedAt: true } } } },
  },
}));

export async function generateMetadata({ params }: { params: Promise<{ inviteCode: string }> }): Promise<Metadata> {
  const league = await find((await params).inviteCode);
  const title = league ? `Join ${league.name}` : "Last Man Standing";
  return { title, description: "Pick one team a week. Win and you stay standing.", openGraph: { title, type: "website" }, twitter: { card: "summary_large_image", title } };
}

export default async function JoinPage({ params }: { params: Promise<{ inviteCode: string }> }) {
  const league = await find((await params).inviteCode);
  if (!league) {
    return (
      <Shell>
        <Page title="That link doesn't work">
          <p>It may have been mistyped, or the league has been deleted. Ask whoever sent it for a new one.</p>
          <p className="gap"><Link className="btn alt" href="/">Go to the start</Link></p>
        </Page>
      </Shell>
    );
  }
  const user = await getOptionalUser();
  // Counts page views, not people.
  void track(prisma, { type: "invite_opened", competitionId: league.id, userId: user?.id ?? null });

  const me = await currentEntrant(league.id);
  const state = await joiningState(prisma, league.id);
  const names = league.entrants.map((e) => ({ id: e.id, name: entrantName(e) }));
  const canJoin = state === "open" && !me;
  // Reserve the last spot in the first row for the viewer, even in large leagues.
  const others = names.filter((p) => p.id !== me?.id);
  const firstRow = canJoin || me ? 4 : 5;
  const shown = others.slice(0, firstRow);
  const mine = names.find((p) => p.id === me?.id);
  if (mine) shown.push(mine);
  const locks = league.rounds[0]?.picksLockAt;
  const accountName = user ? (await prisma.user.findUnique({ where: { id: user.id }, select: { name: true } }))?.name ?? null : null;

  return (
    <Shell>
      <div className="cols invite">
        <section className="field on-field">
          <div className="wrap" style={{ paddingBottom: 18 }}>
            <div className="phead">
              <p>{league.organizer.name ?? "A friend"} has asked you to play in</p>
              <h1>{league.name}</h1>
              {league.cause ? <p>Playing for: {league.cause}</p> : null}
            </div>
            <div className="men" aria-hidden="true">
              <Marks />
              {shown.map((p) => <Man key={p.id} name={p.name} isYou={p.id === me?.id} />)}
              {canJoin ? <Man name="You?" isYou /> : null}
              {others.slice(firstRow, firstRow + 10).map((p) => <Man key={p.id} name={p.name} />)}
            </div>
            <p><b>{names.length} in so far.</b>{state === "open" && locks ? <> First picks lock <Deadline iso={locks.toISOString()} />.</> : null}</p>
          </div>
        </section>
        <section className="wrap list narrow">
          <JoinForm
            inviteCode={league.inviteCode} competitionId={league.id} state={state} alreadyIn={me != null}
            account={user ? { name: accountName } : null} guests={guestsEnabled()}
          />
          <details className="more gap">
            <summary>Who&apos;s playing ({names.length})</summary>
            <ul>{names.map((p) => <li key={p.id}>{p.name}{p.id === me?.id ? " (you)" : ""}</li>)}</ul>
          </details>
          <details className="more">
            <summary>How it works</summary>
            <div><RulesList rules={rulesFor({ allowTeamReuse: league.allowTeamReuse, cards: league.cards, cardsDisabledBelowEntrants: league.cardsDisabledBelowEntrants })} changedAt={league.rulesChangedAt} /></div>
          </details>
        </section>
      </div>
    </Shell>
  );
}
