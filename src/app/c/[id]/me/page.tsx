import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { entrantName } from "@/lib/entrantName";
import { longDay } from "@/lib/time";
import { requireEntrant } from "@/server/competitions/access";
import { leagueHeader, pickDue } from "@/server/league/leagueHeader";
import { PushToggle } from "@/app/account/PushToggle";
import { ThemeToggle } from "@/app/account/ThemeToggle";
import { Shell } from "@/components/table/Shell";
import { LeaveLeague, NameForm, NotYou } from "./YouForms";

export const metadata: Metadata = { title: "You" };

export default async function LeagueYouPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireEntrant(id);
  const league = await leagueHeader(id);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.userId }, select: { name: true, email: true, deletedAt: true } });
  const credential = await prisma.guestCredential.findUnique({ where: { entrantId: me.id }, select: { resetAt: true } });
  const isGuest = me.guestNameKey != null;
  const name = entrantName({ displayName: me.displayName, user });
  return (
    <Shell league={{ id, isOrganiser: league.organizerId === me.userId, pickDue: await pickDue(id, me) }}>
      <section className="field on-field"><div className="wrap phead"><p>Playing in {league.name} as</p><h1>{name}</h1></div></section>
      <div className="wrap page narrow">
        {credential?.resetAt ? <p className="note">Your PIN was last reset on {longDay(credential.resetAt)}. If that wasn&apos;t you, ask your organiser for a new link.</p> : null}
        {league.organizerId === me.userId ? null : <p>{me.hasPaid ? "The organiser has you down as paid." : "The organiser hasn't ticked you off as paid."}</p>}
        <h2 className="gap">Your name here</h2>
        <NameForm id={id} name={name} max={isGuest ? 20 : 30} />
        <h2 className="gap">Reminders</h2>
        <PushToggle playerId={me.id} competitionId={id} />
        <h2 className="gap">Light or dark</h2>
        <ThemeToggle />
        {isGuest ? (
          <>
            <h2 className="gap">Not {name}?</h2>
            <NotYou id={id} />
            <h2 className="gap">Playing in more than one?</h2>
            <p>With an account, your stats add up across every league you play. <Link href="/sign-in">Make an account</Link> before you join the next one.</p>
            <h2 className="gap">Your data</h2>
            <LeaveLeague id={id} />
          </>
        ) : <p className="gap"><Link href="/account">Your account and stats</Link></p>}
      </div>
    </Shell>
  );
}
