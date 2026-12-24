// Limits on PIN guessing. Each attempt is claimed in one atomic statement
// before the PIN is checked, so guesses sent in parallel can't slip past.
import type { PrismaClient } from "@/generated/prisma/client";
import { keyed } from "./pin";

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Wait imposed after the nth attempt on one name: five tries, then three at a time. */
export function waitAfter(attempt: number): number {
  if (attempt < 5 || (attempt - 5) % 3 !== 0) return 0;
  return [15 * MIN, HOUR, 6 * HOUR, 24 * HOUR][Math.min(3, (attempt - 5) / 3)];
}

const nameThrottle = (competitionId: string, key: string) => `name:${competitionId}:${keyed("name", key)}`;

/** Returns null when allowed, or when the block ends. */
export async function claimNameAttempt(
  db: PrismaClient, competitionId: string, key: string, now = new Date(),
): Promise<Date | null> {
  const id = nameThrottle(competitionId, key);
  return db.$transaction(async (tx) => {
    await tx.authThrottle.createMany({ data: { key: id, updatedAt: now }, skipDuplicates: true });
    const [row] = await tx.$queryRaw<{ attempts: number; blockedUntil: Date | null }[]>`
      SELECT "attempts", "blockedUntil" FROM "AuthThrottle" WHERE "key" = ${id} FOR UPDATE`;
    if (row.blockedUntil && row.blockedUntil > now) return row.blockedUntil;
    const attempts = row.attempts + 1;
    const wait = waitAfter(attempts);
    await tx.authThrottle.update({
      where: { key: id },
      data: { attempts, updatedAt: now, blockedUntil: wait ? new Date(now.getTime() + wait) : null },
    });
    return null;
  });
}

export async function clearNameAttempts(db: PrismaClient, competitionId: string, key: string): Promise<void> {
  await db.authThrottle.deleteMany({ where: { key: nameThrottle(competitionId, key) } });
}

// Loose on purpose: a whole pub shares one address.
const ADDRESS_LIMITS = { return: { max: 40, windowMs: 15 * MIN }, join: { max: 300, windowMs: HOUR } };

export async function claimAddress(
  db: PrismaClient, kind: keyof typeof ADDRESS_LIMITS, address: string | null, now = new Date(),
): Promise<boolean> {
  if (!address) return true;
  const { max, windowMs } = ADDRESS_LIMITS[kind];
  const id = `ip:${kind}:${Math.floor(now.getTime() / windowMs)}:${keyed("ip", address)}`;
  const row = await db.authThrottle.upsert({
    where: { key: id },
    update: { attempts: { increment: 1 } },
    create: { key: id, attempts: 1, updatedAt: now },
  });
  return row.attempts <= max;
}

/** Addresses go after a day, names after a quiet week, dead sessions at once. */
export async function purgeGuestLeftovers(db: PrismaClient, now = new Date()): Promise<void> {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  await db.authThrottle.deleteMany({
    where: {
      OR: [
        { key: { startsWith: "ip:" }, updatedAt: { lt: ago(24 * HOUR) } },
        { updatedAt: { lt: ago(7 * 24 * HOUR) } },
      ],
    },
  });
  await db.guestSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.guestReturnLink.deleteMany({ where: { expiresAt: { lt: now } } });
}
