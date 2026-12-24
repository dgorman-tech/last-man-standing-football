import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { submitPickSchema, type ActionResult } from "@/lib/validation";
import { playableFixtures } from "@/server/sync/gameweekWindow";
import { cardWalletRemaining } from "@/lib/cards";
import { teamUsage } from "./teamUsage";

const USED = "You've already used that team.";

export async function submitPick(
  db: PrismaClient,
  entrantId: string,
  input: unknown,
): Promise<ActionResult<{ pickId: string | null }>> {
  const parsed = submitPickSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That pick didn't come through. Try again." };
  const { competitionId, roundId, card, teamId, secondTeamId } = parsed.data;

  // Check the shape for the declared extra before touching the database.
  if (card === "ABSTAIN") {
    if (teamId || secondTeamId) return { ok: false, error: "Sitting out doesn't need a team." };
  } else if (card === "DOUBLE_CHANCE") {
    if (!teamId || !secondTeamId) return { ok: false, error: "Double chance needs two teams." };
    if (teamId === secondTeamId) return { ok: false, error: "Pick two different teams." };
  } else {
    // normal pick, WILDCARD, or PEEK: exactly one team.
    if (!teamId || secondTeamId) return { ok: false, error: "Pick one team." };
  }
  // The checks above guarantee these are present where required.
  const requestedTeamIds: string[] =
    card === "ABSTAIN" ? [] : card === "DOUBLE_CHANCE" ? [teamId!, secondTeamId!] : [teamId!];

  try {
    return await db.$transaction(async (tx): Promise<ActionResult<{ pickId: string | null }>> => {
      // League first, then player, so a rule change can't land mid-pick and one
      // player can't have two submissions running at once (each would delete
      // nothing and both would insert).
      const [league] = await tx.$queryRaw<{ allowTeamReuse: boolean; cardsDisabledBelowEntrants: number | null }[]>`
        SELECT "allowTeamReuse", "cardsDisabledBelowEntrants" FROM "Competition" WHERE id = ${competitionId} FOR SHARE`;
      await tx.$queryRaw`SELECT id FROM "Entrant" WHERE id = ${entrantId} FOR UPDATE`;

      const entrant = await tx.entrant.findUnique({ where: { id: entrantId } });
      if (!league || !entrant || entrant.competitionId !== competitionId) return { ok: false, error: "You're not in this league." };
      if (entrant.status !== "ALIVE") return { ok: false, error: "You're out, so there's nothing left to pick." };

      // A sync can lock or reschedule a round. Hold the displayed round until
      // the replacement commits and never retarget a form to a later week.
      const [round] = await tx.$queryRaw<{ id: string; gameweekId: string; picksLockAt: Date }[]>`
        SELECT id, "gameweekId", "picksLockAt" FROM "Round"
        WHERE id = ${roundId} AND "competitionId" = ${competitionId} AND status = 'OPEN' FOR SHARE`;
      if (!round) return { ok: false, error: "This week is closed. Reload to see the current week." };
      if (round.picksLockAt.getTime() <= Date.now()) {
        return { ok: false, error: "The deadline has passed, so picks are locked." };
      }

      // The extra must be on, unspent, and not past the few-players cutoff.
      if (card) {
        if (league.cardsDisabledBelowEntrants != null) {
          const aliveCount = await tx.entrant.count({ where: { competitionId, status: "ALIVE" } });
          if (aliveCount < league.cardsDisabledBelowEntrants) {
            return { ok: false, error: "Extras are off now: too few players are left." };
          }
        }
        const wallet = await cardWalletRemaining(tx, competitionId, entrantId, round.id);
        if (wallet[card] <= 0) return { ok: false, error: "You don't have that extra to use." };
      }

      // Bind each team to its earliest playable match and check it's free.
      const fixtures = playableFixtures(
        await tx.fixture.findMany({
          where: { gameweekId: round.gameweekId },
          select: { id: true, homeTeamId: true, awayTeamId: true, kickoffUtc: true, status: true },
        }),
      );
      if (!fixtures.length) return { ok: false, error: "We’re waiting for fixtures. Check back later." };
      const usage = await teamUsage(tx, {
        entrantId,
        roundId: round.id,
        allowTeamReuse: league.allowTeamReuse,
        playingTeamIds: new Set(fixtures.flatMap((f) => [f.homeTeamId, f.awayTeamId])),
      });
      const isWildcard = card === "WILDCARD";
      const legs: { teamId: string; fixtureId: string }[] = [];
      for (const t of requestedTeamIds) {
        const fixture = fixtures.find((f) => f.homeTeamId === t || f.awayTeamId === t);
        if (!fixture) return { ok: false, error: "That team isn't playing this week." };
        if (isWildcard && !usage.used.has(t)) return { ok: false, error: "One more go is for a team you've already used." };
        if (!isWildcard && usage.used.has(t)) return { ok: false, error: USED };
        legs.push({ teamId: t, fixtureId: fixture.id });
      }

      // Replace this round's picks and any earlier extra together.
      if (round.picksLockAt.getTime() <= Date.now()) {
        return { ok: false, error: "The deadline has passed, so picks are locked." };
      }
      await tx.pick.deleteMany({ where: { entrantId, roundId: round.id } });
      await tx.cardPlay.deleteMany({ where: { entrantId, roundId: round.id } });
      let pickId: string | null = null;
      for (const leg of legs) {
        const created = await tx.pick.create({
          data: {
            competitionId, entrantId, roundId: round.id, ...leg, isWildcard,
            allowTeamReuse: league.allowTeamReuse, teamCycle: usage.cycle,
          },
        });
        pickId ??= created.id;
      }
      if (card) await tx.cardPlay.create({ data: { competitionId, entrantId, roundId: round.id, cardType: card } });
      return { ok: true, data: { pickId } };
    });
  } catch (err) {
    // The database's own one-use-per-team index has the last word.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { ok: false, error: USED };
    throw err;
  }
}
