import Link from "next/link";
import { prisma } from "@/lib/db";
import { rulesFor, TRADITIONAL } from "@/lib/leagueRules";
import { formatDeadline } from "@/lib/time";
import { getOptionalUser } from "@/server/competitions/access";
import { guestEntrants } from "@/server/guests/session";
import { seenWeek } from "@/server/league/seen";
import { syncOnVisit } from "@/server/sync/syncOnVisit";
import { Page, Shell } from "@/components/table/Shell";
import { CodeForm } from "./CodeForm";
import { PlayAWeek } from "./PlayAWeek";

// Room for the background refresh that runs after the page is sent.
export const maxDuration = 60;

export default async function HomePage() {
  const user = await getOptionalUser();
  const guests = await guestEntrants();
  const memberships = await prisma.entrant.findMany({
    where: { OR: [...(user ? [{ userId: user.id }] : []), { id: { in: guests.map((g) => g.id) } }] },
    orderBy: { joinedAt: "desc" },
    select: {
      id: true, userId: true, status: true,
      competition: {
        select: {
          id: true, name: true, status: true,
          entrants: { select: { status: true } },
          rounds: { orderBy: { roundNumber: "desc" }, take: 2, select: { id: true, roundNumber: true, status: true, picksLockAt: true } },
        },
      },
    },
  });
  // Match currentEntrant when this device also holds a guest PIN session.
  const accountLeagues = new Set(memberships.filter((e) => e.userId === user?.id).map((e) => e.competition.id));
  const mine = memberships.filter((e) => e.userId === user?.id || !accountLeagues.has(e.competition.id));
  if (!user && mine.length === 0) return <Landing />;
  syncOnVisit();

  const roundIds = mine.flatMap((e) => e.competition.rounds.slice(0, 1).map((r) => r.id));
  const which = { where: { entrantId: { in: mine.map((e) => e.id) }, roundId: { in: roundIds } }, select: { entrantId: true } };
  const [picks, sitting] = await Promise.all([prisma.pick.findMany(which), prisma.cardPlay.findMany({ ...which, where: { ...which.where, cardType: "ABSTAIN" } })]);
  const picked = new Set([...picks, ...sitting].map((p) => p.entrantId));
  const now = new Date();

  const leagues = await Promise.all(mine.map(async (e) => {
    const { competition: c } = e;
    const latest = c.rounds[0];
    const resolved = c.rounds.find((r) => r.status === "RESOLVED")?.roundNumber ?? 0;
    const news = resolved > (await seenWeek(c.id)); // don't give the result away on the way in
    const open = latest?.status === "OPEN" && latest.picksLockAt > now;
    const joining = open && latest.roundNumber === 1;
    const due = !news && open && e.status === "ALIVE" && !picked.has(e.id);
    return {
      id: c.id, name: c.name, due,
      // What needs you first, then news, then leagues still going, then finished ones.
      order: due ? 0 : news ? 1 : c.status === "COMPLETE" ? 3 : 2,
      count: joining ? `${c.entrants.length} in, starts ${formatDeadline(latest.picksLockAt)}` : news ? `${c.entrants.length} playing`
        : c.status === "COMPLETE" ? "Finished" : `${c.entrants.filter((x) => x.status !== "ELIMINATED").length} of ${c.entrants.length} still standing`,
      line: news ? `Week ${resolved} results are in` : c.status === "COMPLETE" ? (e.status === "WINNER" ? "You're the last one standing" : "See how it ended")
        : e.status === "ELIMINATED" ? "You're out" : due ? `Pick by ${formatDeadline(latest.picksLockAt)}` : open ? "Your pick is in" : "Picks are locked",
    };
  }));
  leagues.sort((a, b) => a.order - b.order);

  return (
    <Shell>
      <Page title="Your leagues">
        <div style={{ marginTop: 18 }}>
          {leagues.length === 0 ? <p>You&apos;re not in one yet. Start your own, or put in a code from someone else&apos;s.</p> : null}
          {leagues.map((l) => (
            <Link key={l.id} className="lg" href={`/c/${l.id}`}><h2>{l.name}</h2><p className="soft">{l.count}</p><p><b>{l.line}</b></p></Link>
          ))}
        </div>
        <p className="gap"><Link className={`btn ${leagues.length ? "alt" : ""}`} href="/competitions/new">Start {leagues.length ? "another" : "a league"}</Link></p>
        <h2 className="gap">Got a join code?</h2>
        <CodeForm />
      </Page>
    </Shell>
  );
}

function Landing() {
  return (
    <Shell>
      <section className="field hero">
        <div className="wrap copy">
          <h1>Who&apos;s still standing?</h1>
          <p>Run a Last Man Standing for the pub, the office or a good cause. Everyone picks one team a week. Win and you stay up.</p>
          <div className="row"><Link className="btn" href="/competitions/new">Start a league</Link><a className="btn alt" href="#code">I&apos;ve got a code</a></div>
        </div>
        <PlayAWeek />
      </section>
      <div className="wrap">
        <section className="sec">
          <h2>You run it. It does the list.</h2>
          <div className="jobs">
            <div><h3>Getting people in</h3><p>Send one link, or print the poster and let them scan it. A name and a PIN and they&apos;re playing.</p></div>
            <div><h3>Chasing picks</h3><p>See who hasn&apos;t picked. One tap writes the nudge for the group chat.</p></div>
            <div><h3>Who&apos;s paid up</h3><p>A tick list that only you see. The money stays between you lot.</p></div>
            <div><h3>Working out who&apos;s out</h3><p>Real results, checked for you. Every pick is on the record, so there&apos;s nothing to argue about.</p></div>
          </div>
        </section>
        <section className="sec two">
          <div><h2>The whole game</h2><ol className="rules">{rulesFor(TRADITIONAL).slice(0, 4).map((r) => <li key={r}>{r}</li>)}</ol><p className="gap"><Link href="/rules">All the rules</Link></p></div>
          <div id="code" className="gap"><h2>Got a join code?</h2><CodeForm /></div>
        </section>
        <footer className="foot">
          <p>A game between people who know each other. No odds, no bets, and no money goes through the app.</p>
          <p>Football data provided by the Football-Data.org API. <Link href="/privacy">Privacy</Link></p>
        </footer>
      </div>
    </Shell>
  );
}
