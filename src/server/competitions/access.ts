// Session → domain guards. Every competition-scoped page and action goes
// through one of these — scoping enforced at the data-access layer.
//
// Clerk owns identity/session; this module is the only place that translates
// a Clerk session into our own `User.id`. On first sight of a Clerk user we
// either claim an existing row by email (pre-migration users, or anyone who
// signed up before we started tracking clerkId) or create a fresh one.
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import type { Entrant } from "@/generated/prisma/client";
import { guestEntrant } from "@/server/guests/session";

/** Once per request, however many parts of the page ask. */
const getLocalUser = cache(async (): Promise<{ id: string } | null> => {
  if (process.env.NODE_ENV === "development" && process.env.LMS_GUEST_DEMO === "1") return null;
  const { userId: clerkId } = await auth();
  if (!clerkId) return null;

  const existingByClerkId = await prisma.user.findUnique({ where: { clerkId }, select: { id: true } });
  if (existingByClerkId) return existingByClerkId;

  if (await prisma.pendingDeletion.findUnique({ where: { clerkId } })) redirect("/deleting");
  const clerkUser = await currentUser();
  const primary = clerkUser?.primaryEmailAddress;
  const email = primary?.verification?.status === "verified" ? primary.emailAddress : null;
  if (!email) return null;

  const name = [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ") || null;
  const user = await prisma.user.upsert({
    where: { email, OR: [{ clerkId: null }, { clerkId }], deletedAt: null },
    update: { clerkId },
    create: { email, clerkId, name, image: clerkUser?.imageUrl ?? null },
    select: { id: true },
  }).catch(async (error) => {
    // A concurrent first visit may have won the unique constraint. Never
    // transfer another identity’s row, even when emails match.
    if (error?.code !== "P2002") throw error;
    return prisma.user.findUnique({ where: { clerkId }, select: { id: true } });
  });
  return user;
});

export async function getOptionalUser(): Promise<{ id: string } | null> {
  return getLocalUser();
}

/** `backTo` is where to land after signing in. */
export async function requireUser(backTo?: string): Promise<{ id: string }> {
  const user = await getLocalUser();
  if (!user) redirect(backTo ? `/sign-in?redirect_url=${encodeURIComponent(backTo)}` : "/sign-in");
  return user;
}

/** The signed-in player, else whoever this device is signed in as with a PIN. */
export const currentEntrant = cache(async (competitionId: string): Promise<Entrant | null> => {
  const user = await getLocalUser();
  const entrant = user && (await prisma.entrant.findUnique({
    where: { competitionId_userId: { competitionId, userId: user.id } },
  }));
  return entrant ?? guestEntrant(competitionId);
});

export async function requireEntrant(competitionId: string): Promise<Entrant> {
  return (await currentEntrant(competitionId)) ?? redirect(`/return/${encodeURIComponent(competitionId)}`);
}

export async function requireOrganizer(competitionId: string): Promise<{ userId: string }> {
  const user = await requireUser();
  const competition = await prisma.competition.findUnique({
    where: { id: competitionId },
    select: { organizerId: true },
  });
  if (!competition || competition.organizerId !== user.id) redirect("/");
  return { userId: user.id };
}
