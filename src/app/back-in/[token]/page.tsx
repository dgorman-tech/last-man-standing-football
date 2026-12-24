import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { readReturnLink } from "@/server/guests/guests";
import { guestsEnabled } from "@/server/guests/pin";
import { Page, Shell } from "@/components/table/Shell";
import { NewPinForm } from "./NewPinForm";

// The address itself is the key, so it must not leak through links or search.
export const metadata: Metadata = { title: "Get back in", robots: { index: false }, referrer: "no-referrer" };

export default async function BackInPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const player = guestsEnabled() ? await readReturnLink(prisma, token) : null;
  return (
    <Shell>
      {player ? (
        <Page title={`Hello, ${player.displayName}`}>
          <p>Make up a new PIN and you&apos;re back in {player.competition.name}. Your old one stops working.</p>
          <NewPinForm token={token} />
        </Page>
      ) : (
        <Page title="This link has run out"><p>Each link works once and lasts two days. Ask your organiser for a new one.</p></Page>
      )}
    </Shell>
  );
}
