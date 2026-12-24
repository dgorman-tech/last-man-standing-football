// Guest sessions and return links. The database only ever holds a hash.
import { createHash, randomBytes } from "node:crypto";
import type { Entrant, Prisma } from "@/generated/prisma/client";

const DAY = 86_400_000;
export const SESSION_MS = 400 * DAY; // the longest browsers allow
export const SHARED_SESSION_MS = 30 * 60_000;
export const RETURN_LINK_MS = 2 * DAY;

export const newToken = (): string => randomBytes(32).toString("base64url");
export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export async function createSession(
  db: Prisma.TransactionClient, entrantId: string, shared: boolean, now = new Date(),
): Promise<{ token: string; expiresAt: Date; shared: boolean }> {
  const token = newToken();
  const expiresAt = new Date(now.getTime() + (shared ? SHARED_SESSION_MS : SESSION_MS));
  await db.guestSession.create({ data: { entrantId, tokenHash: hashToken(token), expiresAt } });
  return { token, expiresAt, shared };
}

/** The player behind a session cookie, if it is live and for this league. */
export async function entrantForSession(
  db: Prisma.TransactionClient, competitionId: string, token: string, now = new Date(),
): Promise<Entrant | null> {
  const session = await db.guestSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { entrant: { include: { user: { select: { deletedAt: true } } } } },
  });
  if (!session || session.expiresAt <= now) return null;
  const { user, ...entrant } = session.entrant;
  return entrant.competitionId === competitionId && !user.deletedAt ? entrant : null;
}
