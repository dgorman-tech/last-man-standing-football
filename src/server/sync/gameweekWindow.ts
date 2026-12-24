// Which fixtures really belong to a gameweek. The feed keeps a match's
// original matchday number when it is moved, so "gameweek 28" can contain a
// match played a month early or late. Those outliers must not set the pick
// deadline, be pickable, or hold up the result: we treat them exactly like a
// postponement. The median kickoff marks where the gameweek actually sits.
import type { PrismaClient } from "@/generated/prisma/client";

const HOUR_MS = 3_600_000;
/** A gameweek runs Friday to Monday at most, so four days either side is generous. */
export const GAMEWEEK_WINDOW_MS = 96 * HOUR_MS;
/** An abandoned match that hasn't restarted after this long won't count for the round. */
export const SUSPENDED_GRACE_MS = 48 * HOUR_MS;
/** Never open a round that gives players less time than this to pick. */
export const MIN_PICK_WINDOW_MS = 12 * HOUR_MS;

type WindowFixture = { kickoffUtc: Date; status: string };

const isOff = (f: WindowFixture): boolean => f.status === "POSTPONED" || f.status === "CANCELLED";

/** Playable fixtures inside the gameweek's window, earliest first. */
export function playableFixtures<T extends WindowFixture>(fixtures: T[]): T[] {
  const on = fixtures
    .filter((f) => !isOff(f))
    .sort((a, b) => a.kickoffUtc.getTime() - b.kickoffUtc.getTime());
  if (on.length === 0) return [];
  const median = on[Math.floor((on.length - 1) / 2)].kickoffUtc.getTime();
  return on.filter((f) => Math.abs(f.kickoffUtc.getTime() - median) <= GAMEWEEK_WINDOW_MS);
}

/** The fixtures a round waits for. A pick on anything else is void. */
export function fixturesThatCount<T extends WindowFixture>(fixtures: T[], now: Date): T[] {
  return playableFixtures(fixtures).filter(
    (f) => !(f.status === "SUSPENDED" && now.getTime() - f.kickoffUtc.getTime() > SUSPENDED_GRACE_MS),
  );
}

/**
 * The next gameweek players can actually pick in. Gameweeks that have already
 * started (or are about to) are skipped: opening one would knock out everybody
 * who never had the chance to pick. Null means the season is over.
 */
export async function findNextRound(
  db: Pick<PrismaClient, "gameweek">,
  season: string,
  afterNumber: number,
  now: Date,
): Promise<{ gameweekId: string; picksLockAt: Date } | null> {
  const gameweeks = await db.gameweek.findMany({
    where: { season, number: { gt: afterNumber }, fixtures: { some: {} } },
    orderBy: { number: "asc" },
    select: { id: true, fixtures: { select: { kickoffUtc: true, status: true } } },
  });

  const earliestLock = now.getTime() + MIN_PICK_WINDOW_MS;
  for (const gw of gameweeks) {
    const first = playableFixtures(gw.fixtures)[0];
    if (first && first.kickoffUtc.getTime() >= earliestLock) {
      return { gameweekId: gw.id, picksLockAt: first.kickoffUtc };
    }
  }

  // Nothing is playable, but a wholly postponed gameweek may still be
  // rescheduled. Hold it open at least a day; refreshOpenRoundLocks snaps the
  // deadline to the real first kickoff once the feed has new dates.
  const postponed = gameweeks.find(
    (gw) => gw.fixtures.every(isOff) && gw.fixtures.some((f) => f.status === "POSTPONED"),
  );
  if (!postponed) return null;
  const original = Math.min(...postponed.fixtures.map((f) => f.kickoffUtc.getTime()));
  return { gameweekId: postponed.id, picksLockAt: new Date(Math.max(original, now.getTime() + 24 * HOUR_MS)) };
}
