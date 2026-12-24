import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { CURRENT_SEASON } from "@/lib/season";
import { playableFixtures } from "@/server/sync/gameweekWindow";
import { generateInviteCode } from "@/lib/inviteCode";
import { createCompetitionSchema, type ActionResult } from "@/lib/validation";
import { effectiveCards } from "@/lib/leagueRules";

export async function createCompetition(
  db: PrismaClient,
  userId: string,
  input: unknown,
): Promise<ActionResult<{ competitionId: string }>> {
  const parsed = createCompetitionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { name, startGameweekNumber, occasion, cause, allowTeamReuse } = parsed.data;
  const cards = effectiveCards({
    allowTeamReuse,
    cards: [...new Set(parsed.data.extras)].map((cardType) => ({ cardType, walletCount: 1 })),
  });

  const gameweek = await db.gameweek.findUnique({
    where: { season_number: { season: CURRENT_SEASON, number: startGameweekNumber } },
  });
  if (!gameweek) return { ok: false, error: "We don't have that week yet." };

  const fixtures = await db.fixture.findMany({
    where: { gameweekId: gameweek.id },
    select: { kickoffUtc: true, status: true },
  });
  const firstKickoff = playableFixtures(fixtures)[0];
  if (!firstKickoff) return { ok: false, error: "That week has no matches yet." };
  if (firstKickoff.kickoffUtc.getTime() <= Date.now()) {
    return { ok: false, error: "That week has already kicked off. Pick a later one." };
  }

  let competition;
  try {
    competition = await db.$transaction(async (tx) => {
      const created = await tx.competition.create({
        data: {
          name,
          season: CURRENT_SEASON,
          organizerId: userId,
          inviteCode: generateInviteCode(),
          startGameweekNumber,
          occasion,
          cause,
          allowTeamReuse,
          cards: { create: cards },
        },
      });
      await tx.round.create({
        data: {
          competitionId: created.id,
          gameweekId: gameweek.id,
          roundNumber: 1,
          picksLockAt: firstKickoff.kickoffUtc,
        },
      });
      // The organizer plays too — one less onboarding step.
      await tx.entrant.create({ data: { competitionId: created.id, userId } });
      await tx.auditLog.create({
        data: { actorId: userId, action: "competition_created", target: `competition:${created.id}` },
      });
      return created;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // Invite code collision — astronomically unlikely with 32^10 combinations, but not zero.
      return { ok: false, error: "That didn't work. Please try again." };
    }
    throw err;
  }

  return { ok: true, data: { competitionId: competition.id } };
}
