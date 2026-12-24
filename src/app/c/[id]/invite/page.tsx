import type { Metadata } from "next";
import Link from "next/link";
import { joinUrl } from "@/lib/appUrl";
import { inviteText } from "@/lib/nudge";
import { formatDeadline } from "@/lib/time";
import { requireEntrant } from "@/server/competitions/access";
import { guestsEnabled } from "@/server/guests/pin";
import { leagueHeader, pickDue } from "@/server/league/leagueHeader";
import { siteUrl } from "@/server/siteUrl";
import { CopyLink, MessageButton } from "@/components/table/MessageSheet";
import { Poster } from "@/components/table/Poster";
import { PrintPoster } from "@/components/table/PrintPoster";
import { Shell } from "@/components/table/Shell";

export const metadata: Metadata = { title: "Invite people" };

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireEntrant(id);
  const league = await leagueHeader(id);
  const isOrganiser = league.organizerId === me.userId;
  const tabs = { id, isOrganiser, pickDue: await pickDue(id, me) };

  if (league.started || league.joiningClosedAt) {
    return (
      <Shell league={tabs}>
        <div className="wrap page narrow stack">
          <h1>Joining has closed</h1>
          <p>{league.started ? "This league has started, so nobody new can join." : "The organiser has closed joining for this league."}</p>
          <Link className="btn" href={`/c/${id}`}>Go to the league</Link>
        </div>
      </Shell>
    );
  }
  const url = joinUrl(await siteUrl(), league.inviteCode);
  const message = inviteText({ league: league.name, cause: league.cause, locks: league.firstLock ? formatDeadline(league.firstLock) : null, url });
  return (
    <Shell league={tabs}>
      <div className="wrap split page">
        <div className="stack">
          <h1>Now get them in</h1>
          <p>{guestsEnabled() ? "Nobody needs an account. They open the link, put in a name and a PIN, and pick a team." : "They open the link, sign in and pick a team."}</p>
          <MessageButton label="Share on WhatsApp" title="Invite people" message={message} />
          <CopyLink url={url} />
          <p><Link href={`/c/${id}`}>Go to the league</Link></p>
        </div>
        <aside className="stack poster-col">
          <h2>Or put a poster up</h2>
          <Poster name={league.name} cause={league.cause} url={url} />
          <PrintPoster />
        </aside>
      </div>
    </Shell>
  );
}
