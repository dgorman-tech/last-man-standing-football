import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { entrantName } from "@/lib/entrantName";
import { winnerHeadline } from "@/lib/winnerHeadline";
import { Man } from "@/components/table/Man";
import { Shell } from "@/components/table/Shell";

/** Public, so it can be shared with people who weren't playing. Names the winner and nobody else. */
export default async function ChampionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = await prisma.competition.findUnique({
    where: { id },
    select: {
      name: true, cause: true, status: true, _count: { select: { entrants: true, rounds: true } },
      entrants: { where: { status: "WINNER" }, select: { id: true, displayName: true, user: { select: { name: true, email: true, deletedAt: true } } } },
    },
  });
  if (!league || league.status !== "COMPLETE") notFound();
  const { entrants, rounds } = league._count;
  const winners = league.entrants.slice(0, 3);
  return (
    <Shell>
      <section className="field on-field" style={{ paddingBottom: 28 }}>
        <div className="wrap">
          <div className="phead">
            <p>{league.name}{league.cause ? `. ${league.cause}` : ""}</p>
            <h1>{winnerHeadline(league.entrants.map(entrantName))}</h1>
            <p>{rounds} {rounds === 1 ? "week" : "weeks"}, {entrants} {entrants === 1 ? "player" : "players"}.</p>
          </div>
          <div className="champ" aria-hidden="true">
            <i className="rod" />
            {winners.length < 3 ? <Man pose="out" /> : null}
            {winners.map((w) => <Man key={w.id} pose="won" isYou={winners.length === 1} />)}
            {winners.length < 3 ? <Man pose="out" /> : null}
          </div>
          <div className="row" style={{ marginTop: 20 }}><Link className="btn" href="/competitions/new">Start your own</Link></div>
        </div>
      </section>
    </Shell>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const league = await prisma.competition.findUnique({ where: { id: (await params).id }, select: { name: true, status: true } });
  const title = league?.status === "COMPLETE" ? `${league.name}, the last one standing` : "Last Man Standing";
  const description = "One team a week. Win and you stay up. See who was left.";
  return { title, description, openGraph: { title, description, type: "website" }, twitter: { card: "summary_large_image", title, description } };
}
