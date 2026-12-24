import type { Prisma } from "@/generated/prisma/client";

export type TeamUsage = {
  /** teamId → round number it was used in, for the player's current list. */
  used: Map<string, number>;
  /** Which run through the list this is; stored on each pick. */
  cycle: number;
  /** True when they'd used every team playing this week, so the list restarts. */
  restarted: boolean;
};

/**
 * Which teams a player has used up going into a round. Void picks hand the team
 * back and wildcards don't count. This round's own pick is ignored so it can be
 * changed.
 */
export async function teamUsage(
  db: Prisma.TransactionClient,
  args: { entrantId: string; roundId: string; allowTeamReuse: boolean; playingTeamIds: Iterable<string> },
): Promise<TeamUsage> {
  if (args.allowTeamReuse) return { used: new Map(), cycle: 0, restarted: false };
  const picks = await db.pick.findMany({
    where: { entrantId: args.entrantId, roundId: { not: args.roundId }, result: { not: "VOID" }, isWildcard: false },
    select: { teamId: true, teamCycle: true, round: { select: { roundNumber: true } } },
  });
  const cycle = Math.max(0, ...picks.map((p) => p.teamCycle));
  const used = new Map(picks.filter((p) => p.teamCycle === cycle).map((p) => [p.teamId, p.round.roundNumber]));
  const playing = [...args.playingTeamIds];
  if (playing.length > 0 && playing.every((t) => used.has(t))) return { used: new Map(), cycle: cycle + 1, restarted: true };
  return { used, cycle, restarted: false };
}
