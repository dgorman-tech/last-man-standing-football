// Reads and writes the guest cookie. One cookie per league, so one phone can
// play in several leagues as different people.
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";
import type { Entrant } from "@/generated/prisma/client";
import { createSession, entrantForSession, hashToken } from "./tokens";

const secure = process.env.NODE_ENV === "production";
const PREFIX = secure ? "__Host-lms-g-" : "lms-g-"; // __Host- needs https, which dev doesn't have
const cookieName = (competitionId: string) => PREFIX + competitionId;

export async function guestEntrant(competitionId: string): Promise<Entrant | null> {
  const token = (await cookies()).get(cookieName(competitionId))?.value;
  return token ? entrantForSession(prisma, competitionId, token) : null;
}

/** Every league this device is signed in to as a guest. */
export async function guestEntrants(): Promise<Entrant[]> {
  const found = await Promise.all(
    (await cookies()).getAll().filter((c) => c.name.startsWith(PREFIX)).slice(0, 20)
      .map((c) => entrantForSession(prisma, c.name.slice(PREFIX.length), c.value)),
  );
  return found.filter((e) => e !== null);
}

/** A shared phone or tablet gets a cookie that goes when the browser closes. */
export async function startGuestSession(competitionId: string, entrantId: string, shared: boolean): Promise<void> {
  const session = await createSession(prisma, entrantId, shared);
  (await cookies()).set(cookieName(competitionId), session.token, {
    httpOnly: true, secure, sameSite: "lax", path: "/", ...(shared ? {} : { expires: session.expiresAt }),
  });
}

export async function endGuestSession(competitionId: string): Promise<void> {
  const jar = await cookies();
  const token = jar.get(cookieName(competitionId))?.value;
  if (token) await prisma.guestSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.set(cookieName(competitionId), "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 });
}

/** Set by Vercel, which overwrites anything the client sends. */
export async function clientAddress(): Promise<string | null> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
}
