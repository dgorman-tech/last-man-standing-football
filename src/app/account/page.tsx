import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/server/competitions/access";
import { lifetimeStats, type LeagueRun } from "@/server/stats/lifetimeStats";
import { SignOutButton } from "@/app/SignOutButton";
import { Crest } from "@/components/table/Crest";
import { Shell } from "@/components/table/Shell";
import { DeleteAccount, ExportButton } from "./AccountDangerZone";
import { PushToggle } from "./PushToggle";
import { ThemeToggle } from "./ThemeToggle";

export const metadata: Metadata = { title: "Your record" };

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const OUTCOME: Record<LeagueRun["outcome"], string> = { won: "Last one standing", shared: "Shared the win", out: "Out", playing: "Still standing" };

export default async function AccountPage() {
  const { id } = await requireUser("/account");
  const [profile, stats] = await Promise.all([
    prisma.user.findUnique({ where: { id }, select: { name: true, email: true } }),
    lifetimeStats(prisma, id),
  ]);
  return (
    <Shell>
      <section className="field on-field">
        <div className="wrap">
          <div className="phead"><p>Every league you&apos;ve played</p><h1>{profile?.name ?? "Your record"}</h1></div>
          <dl className="nums">
            {([[stats.leagues, stats.leagues === 1 ? "league" : "leagues"], [stats.weeksSurvived, stats.weeksSurvived === 1 ? "week survived" : "weeks survived"], [stats.wins, stats.wins === 1 ? "win" : "wins"]] as const).map(([n, label]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column-reverse" }}><dt>{label}</dt><dd className="big">{n}</dd></div>
            ))}
          </dl>
        </div>
      </section>
      <div className="wrap page plate">
        {stats.leagues === 0 ? (
          <div className="stack"><p>Your record starts when your first league kicks off.</p><Link className="btn" href="/competitions/new">Start a league</Link></div>
        ) : (
          <>
            <div className="luck">
              {stats.mostPicked ? <div><Crest team={stats.mostPicked.team} /><p><b>{stats.mostPicked.team.name}</b> are your go-to.<br /><span className="soft">Picked {times(stats.mostPicked.count)}.</span></p></div> : null}
              {stats.letDownBy ? <div><Crest team={stats.letDownBy.team} /><p><b>{stats.letDownBy.team.name}</b> let you down.<br /><span className="soft">They&apos;ve put you out {times(stats.letDownBy.count)}.</span></p></div> : null}
            </div>
            {stats.bestRun ? <p className="gap">Your best run is {stats.bestRun.weeks} {stats.bestRun.weeks === 1 ? "week" : "weeks"}, in {stats.bestRun.league}.</p> : null}
            <h2 className="gap">Your runs</h2>
            {stats.runs.map((r) => (
              <article key={r.competitionId} className="hist">
                <header><h3><Link href={`/c/${r.competitionId}`}>{r.name}</Link></h3><span>{OUTCOME[r.outcome]}{r.outcome === "out" ? ` in week ${r.picks.at(-1)?.week ?? 1}` : ""}</span></header>
                <div className="run">
                  {r.picks.map((p) => (
                    <div key={p.week} className={`wk ${p.survived ? "" : "x"}`}>
                      {p.teams.length > 0 ? p.teams.map((t) => <Crest key={t.id} team={t} alt={t.name} />) : <span className="none" aria-hidden="true">{p.survived ? "–" : "?"}</span>}
                      {p.survived ? (p.teams.length ? `Week ${p.week}` : "Sat out") : p.teams.length ? "Out" : "No pick, out"}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </>
        )}
        <div style={{ maxWidth: 620 }}>
          <h2 className="gap">Settings</h2>
          <PushToggle playerId={id} />
          <p style={{ marginTop: 14 }}>Colours</p>
          <ThemeToggle />
          <h2 className="gap">Your account</h2>
          <p className="soft">Signed in as {profile?.email}</p>
          <div className="stack" style={{ marginTop: 14 }}><SignOutButton /><ExportButton /><DeleteAccount /></div>
          <p className="gap"><Link href="/privacy">What we keep about you</Link></p>
        </div>
      </div>
    </Shell>
  );
}
