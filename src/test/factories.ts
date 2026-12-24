// Integration-test data builders. Every helper takes the PrismaClient so
// tests stay explicit about which DB they touch. Not imported by app code.
import type { PrismaClient } from "@/generated/prisma/client";
import type { FixtureStatus } from "@/generated/prisma/client";

export const hasTestDatabase = (): boolean => Boolean(process.env.TEST_DATABASE_URL);

export const SEASON = "2026-27";

let refCounter = 1000;
export const nextRef = (): number => ++refCounter;

export async function truncateAll(db: PrismaClient): Promise<void> {
  const [target] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!/^lms_test_[a-f0-9]{32}$/.test(target.name) || target.name !== process.env.LMS_TEST_DB) {
    throw new Error("Refusing to reset a database outside the disposable test runner.");
  }
  await db.$executeRawUnsafe(
    'TRUNCATE TABLE "PendingDeletion","CardPlay","CompetitionCard","Pick","NotificationLog","Round","Entrant","Competition",' +
      '"Fixture","Gameweek","Team","AuditLog","Event","Session","Account","VerificationToken","PushSubscription","GuestCredential","GuestSession","GuestReturnLink","AuthThrottle","User" CASCADE',
  );
}

export async function makeUser(db: PrismaClient, email: string) {
  return db.user.create({ data: { email, name: email.split("@")[0] } });
}

export async function makeTeams(db: PrismaClient, names: string[]) {
  return Promise.all(
    names.map((name) =>
      db.team.create({
        data: { feedTeamRef: nextRef(), name, shortName: name.slice(0, 3).toUpperCase() },
      }),
    ),
  );
}

export async function makeGameweek(db: PrismaClient, number: number, season = SEASON) {
  return db.gameweek.upsert({
    where: { season_number: { season, number } },
    update: {},
    create: { season, number },
  });
}

export async function makeFixture(
  db: PrismaClient,
  args: {
    gameweekId: string;
    homeTeamId: string;
    awayTeamId: string;
    kickoffUtc: Date;
    status?: FixtureStatus;
    homeScore?: number | null;
    awayScore?: number | null;
  },
) {
  return db.fixture.create({
    data: {
      gameweekId: args.gameweekId,
      homeTeamId: args.homeTeamId,
      awayTeamId: args.awayTeamId,
      kickoffUtc: args.kickoffUtc,
      status: args.status ?? "SCHEDULED",
      homeScore: args.homeScore ?? null,
      awayScore: args.awayScore ?? null,
      feedMatchRef: nextRef(),
    },
  });
}

export async function makeCompetition(
  db: PrismaClient,
  args: { organizerUserId: string; gameweekId: string; picksLockAt: Date; name?: string; allowTeamReuse?: boolean },
) {
  const competition = await db.competition.create({
    data: {
      name: args.name ?? "Test Pool",
      season: SEASON,
      organizerId: args.organizerUserId,
      inviteCode: `code-${nextRef()}`,
      startGameweekNumber: 1,
      allowTeamReuse: args.allowTeamReuse ?? false,
    },
  });
  const round = await db.round.create({
    data: {
      competitionId: competition.id,
      gameweekId: args.gameweekId,
      roundNumber: 1,
      picksLockAt: args.picksLockAt,
    },
  });
  const entrant = await db.entrant.create({
    data: { competitionId: competition.id, userId: args.organizerUserId },
  });
  return { competition, round, entrant };
}

export async function makeEntrant(db: PrismaClient, competitionId: string, userId: string) {
  return db.entrant.create({ data: { competitionId, userId } });
}

export async function makePick(
  db: PrismaClient,
  args: {
    competitionId: string;
    entrantId: string;
    roundId: string;
    teamId: string;
    fixtureId: string;
    result?: "PENDING" | "WIN" | "LOSS" | "DRAW" | "VOID";
    isWildcard?: boolean;
    teamCycle?: number;
    allowTeamReuse?: boolean;
  },
) {
  return db.pick.create({ data: { ...args, result: args.result ?? "PENDING" } });
}

export async function makeCompetitionCard(
  db: PrismaClient,
  args: { competitionId: string; cardType: "DOUBLE_CHANCE" | "ABSTAIN" | "WILDCARD" | "PEEK"; walletCount?: number },
) {
  return db.competitionCard.create({
    data: { competitionId: args.competitionId, cardType: args.cardType, walletCount: args.walletCount ?? 1 },
  });
}

export async function makeCardPlay(
  db: PrismaClient,
  args: { competitionId: string; entrantId: string; roundId: string; cardType: "DOUBLE_CHANCE" | "ABSTAIN" | "WILDCARD" | "PEEK" },
) {
  return db.cardPlay.create({ data: args });
}
