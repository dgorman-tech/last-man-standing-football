import { prisma } from "@/lib/db";
import { entrantName } from "@/lib/entrantName";
import { winnerHeadline } from "@/lib/winnerHeadline";
import { shareImage } from "@/components/table/shareImage";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ChampionImage({ params }: { params: Promise<{ id: string }> }) {
  const league = await prisma.competition.findUnique({
    where: { id: (await params).id },
    select: { name: true, status: true, entrants: { where: { status: "WINNER" }, select: { displayName: true, user: { select: { name: true, email: true, deletedAt: true } } } } },
  });
  return shareImage({
    small: league?.name ?? "Last Man Standing",
    big: league?.status === "COMPLETE" ? winnerHeadline(league.entrants.map(entrantName)) : "Who's still standing?",
    foot: "Last Man Standing",
  });
}
