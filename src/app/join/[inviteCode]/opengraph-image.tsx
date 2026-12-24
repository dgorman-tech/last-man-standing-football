import { prisma } from "@/lib/db";
import { shareImage } from "@/components/table/shareImage";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function InviteImage({ params }: { params: Promise<{ inviteCode: string }> }) {
  const league = await prisma.competition.findUnique({
    where: { inviteCode: (await params).inviteCode.toLowerCase() }, select: { name: true, _count: { select: { entrants: true } } },
  });
  return shareImage({
    small: league ? "You're asked to play in" : "Last Man Standing",
    big: league?.name ?? "Who's still standing?",
    foot: league ? `${league._count.entrants} in so far. One team a week. Win and you stay up.` : "One team a week. Win and you stay up.",
  });
}
