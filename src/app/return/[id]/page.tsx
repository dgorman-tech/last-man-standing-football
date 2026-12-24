import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentEntrant, getOptionalUser } from "@/server/competitions/access";
import { guestsEnabled } from "@/server/guests/pin";
import { leagueHeader } from "@/server/league/leagueHeader";
import { Page, Shell } from "@/components/table/Shell";
import { ReturnForm } from "./ReturnForm";

export const metadata: Metadata = { title: "Get back in", robots: { index: false } };

export default async function ReturnPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = await leagueHeader(id);
  if (await currentEntrant(id)) redirect(`/c/${id}`);
  const user = await getOptionalUser();
  return (
    <Shell>
      <Page title={`Get back into ${league.name}`}>
        {user ? <p className="note">You&apos;re signed in, but that account isn&apos;t in this league. If you joined with a name and PIN, use those.</p> : null}
        {guestsEnabled() ? <ReturnForm competitionId={id} /> : null}
        <div className="stack gap">
          {user ? null : <p>Joined with an account? <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/c/${id}`)}`}>Sign in</Link></p>}
          <p>Forgotten your PIN? Ask {league.organizer.name ?? "your organiser"} to send you a link back in.</p>
          <p>Not in it yet? Ask for the invite link.</p>
        </div>
      </Page>
    </Shell>
  );
}
