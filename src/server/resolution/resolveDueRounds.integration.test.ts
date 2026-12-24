import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition, makeEntrant, makePick, makeCompetitionCard, makeCardPlay,
} from "@/test/factories";
import { lockDueRounds } from "@/server/sync/rounds";
import { pickBoard } from "@/server/picks/eligibility";
import { resolveDueRounds } from "./resolveDueRounds";

const PAST = new Date("2026-08-15T14:00:00Z");
// After GW1, before GW2: the engine skips gameweeks that have already started.
const NOW = new Date("2026-08-17T09:00:00Z");
const HOUR = 3_600_000;

describe.skipIf(!hasTestDatabase())("resolveDueRounds", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  // GW1: Arsenal beat Chelsea. GW2 exists with a scheduled fixture so the
  // competition can continue.
  async function setup() {
    const orgUser = await makeUser(prisma, "org@example.test");
    const rivalUser = await makeUser(prisma, "rival@example.test");
    const [arsenal, chelsea, leeds, villa] = await makeTeams(prisma, ["Arsenal", "Chelsea", "Leeds", "Villa"]);
    const gw1 = await makeGameweek(prisma, 1);
    const gw2 = await makeGameweek(prisma, 2);
    const f1 = await makeFixture(prisma, {
      gameweekId: gw1.id, homeTeamId: arsenal.id, awayTeamId: chelsea.id,
      kickoffUtc: PAST, status: "FINISHED", homeScore: 2, awayScore: 0,
    });
    const f2 = await makeFixture(prisma, {
      gameweekId: gw2.id, homeTeamId: leeds.id, awayTeamId: villa.id,
      kickoffUtc: new Date("2026-08-22T14:00:00Z"),
    });
    const { competition, round, entrant: organizer } = await makeCompetition(prisma, {
      organizerUserId: orgUser.id, gameweekId: gw1.id, picksLockAt: PAST,
    });
    const rival = await makeEntrant(prisma, competition.id, rivalUser.id);
    // Lock through the real path so the competition also flips OPEN → ACTIVE.
    await lockDueRounds(prisma, new Date("2026-08-16T00:00:00Z"));
    return { competition, round, organizer, rival, arsenal, chelsea, f1, f2, gw2 };
  }

  it("writes pick results, eliminates losers, keeps winners alive, creates the next round", async () => {
    const s = await setup();
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: s.chelsea.id, fixtureId: s.f1.id });

    const summaries = await resolveDueRounds(prisma, NOW);
    expect(summaries).toHaveLength(1);

    const round = await prisma.round.findUniqueOrThrow({ where: { id: s.round.id } });
    expect(round.status).toBe("RESOLVED");

    const organizer = await prisma.entrant.findUniqueOrThrow({ where: { id: s.organizer.id } });
    expect(organizer.status).toBe("WINNER"); // sole survivor
    const rival = await prisma.entrant.findUniqueOrThrow({ where: { id: s.rival.id } });
    expect(rival.status).toBe("ELIMINATED");
    expect(rival.eliminationReason).toBe("LOST");
    expect(rival.eliminatedInRoundId).toBe(s.round.id);

    const competition = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(competition.status).toBe("COMPLETE");
  });

  it("creates round 2 in the next gameweek when 2+ survive (both picked the winner)", async () => {
    const s = await setup();
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });

    await resolveDueRounds(prisma, NOW);

    const round2 = await prisma.round.findUniqueOrThrow({
      where: { competitionId_roundNumber: { competitionId: s.competition.id, roundNumber: 2 } },
    });
    expect(round2.gameweekId).toBe(s.gw2.id);
    expect(round2.status).toBe("OPEN");
    expect(round2.picksLockAt.toISOString()).toBe("2026-08-22T14:00:00.000Z");
  });

  it("rollover into an all-postponed gameweek keeps the new round open (no past lock)", async () => {
    const s = await setup();
    // GW2's only fixture is postponed with an already-past original kickoff.
    await prisma.fixture.update({
      where: { id: s.f2.id },
      data: { status: "POSTPONED", kickoffUtc: PAST },
    });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });

    await resolveDueRounds(prisma, NOW);

    const round2 = await prisma.round.findFirstOrThrow({
      where: { competitionId: s.competition.id, roundNumber: 2 },
    });
    expect(round2.status).toBe("OPEN");
    expect(round2.picksLockAt.getTime()).toBeGreaterThan(NOW.getTime());
  });

  it("dead heat: reinstates picked-and-lost entrants with reinstatedCount bumped", async () => {
    const s = await setup();
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, teamId: s.chelsea.id, fixtureId: s.f1.id });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: s.chelsea.id, fixtureId: s.f1.id });

    await resolveDueRounds(prisma, NOW);

    const organizer = await prisma.entrant.findUniqueOrThrow({ where: { id: s.organizer.id } });
    expect(organizer.status).toBe("ALIVE");
    expect(organizer.reinstatedCount).toBe(1);
    const pick = await prisma.pick.findFirstOrThrow({ where: { entrantId: s.organizer.id } });
    expect(pick.result).toBe("LOSS"); // stays consumed
    const competition = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(competition.status).toBe("ACTIVE"); // round 2 created, play on
  });

  it("concurrent resolveDueRounds calls resolve a round exactly once (atomic claim guard)", async () => {
    const s = await setup();
    // Dead heat: both entrants pick the loser, so reinstatement fires. A
    // double-application bug would show up as reinstatedCount: 2.
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, teamId: s.chelsea.id, fixtureId: s.f1.id });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: s.chelsea.id, fixtureId: s.f1.id });

    const [resultA, resultB] = await Promise.all([resolveDueRounds(prisma, NOW), resolveDueRounds(prisma, NOW)]);

    // Exactly one of the two concurrent calls should have produced the
    // summary for this round; the other must no-op via the updateMany guard.
    const combined = [...resultA, ...resultB];
    expect(combined).toHaveLength(1);
    expect(combined[0].roundId).toBe(s.round.id);

    const round = await prisma.round.findUniqueOrThrow({ where: { id: s.round.id } });
    expect(round.status).toBe("RESOLVED");
    expect(round.resolvedAt).not.toBeNull();

    const organizer = await prisma.entrant.findUniqueOrThrow({ where: { id: s.organizer.id } });
    expect(organizer.status).toBe("ALIVE");
    expect(organizer.reinstatedCount).toBe(1); // not double-incremented
    const rival = await prisma.entrant.findUniqueOrThrow({ where: { id: s.rival.id } });
    expect(rival.status).toBe("ALIVE");
    expect(rival.reinstatedCount).toBe(1);

    const competition = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(competition.status).toBe("ACTIVE"); // round 2 created once, not twice

    const round2Count = await prisma.round.count({ where: { competitionId: s.competition.id, roundNumber: 2 } });
    expect(round2Count).toBe(1); // no duplicate next-round creation
  });

  it("an abstaining entrant survives a round they made no pick in", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "ABSTAIN" });
    await makeCardPlay(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, cardType: "ABSTAIN" });
    // Rival backs Chelsea (lost GW1) → out; organizer abstains → survives.
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: s.chelsea.id, fixtureId: s.f1.id });

    await resolveDueRounds(prisma, NOW);

    const organizer = await prisma.entrant.findUniqueOrThrow({ where: { id: s.organizer.id } });
    expect(organizer.status).toBe("WINNER"); // sole survivor
    const rival = await prisma.entrant.findUniqueOrThrow({ where: { id: s.rival.id } });
    expect(rival.status).toBe("ELIMINATED");
    expect(rival.eliminationReason).toBe("LOST");
  });

  it("does not resolve while a fixture is unsettled, and a second run is a no-op", async () => {
    const s = await setup();
    await prisma.fixture.update({ where: { id: s.f1.id }, data: { status: "IN_PLAY" } });
    expect(await resolveDueRounds(prisma, NOW)).toHaveLength(0);

    await prisma.fixture.update({ where: { id: s.f1.id }, data: { status: "FINISHED" } });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: s.chelsea.id, fixtureId: s.f1.id });
    expect(await resolveDueRounds(prisma, NOW)).toHaveLength(1);
    expect(await resolveDueRounds(prisma, NOW)).toHaveLength(0); // idempotent
  });

  // Two players survive GW1, so the competition has to carry on.
  async function twoSurvivors(s: Awaited<ReturnType<typeof setup>>) {
    for (const entrantId of [s.organizer.id, s.rival.id]) {
      await makePick(prisma, { competitionId: s.competition.id, entrantId, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });
    }
  }

  it("skips a gameweek that kicked off before the last round settled, instead of crowning everyone", async () => {
    const s = await setup();
    await twoSurvivors(s);
    const gw3 = await makeGameweek(prisma, 3);
    const gw3Kickoff = new Date("2026-08-29T14:00:00Z");
    await makeFixture(prisma, { gameweekId: gw3.id, homeTeamId: s.arsenal.id, awayTeamId: s.chelsea.id, kickoffUtc: gw3Kickoff });

    // GW2 kicks off at 14:00 on the 22nd; this sync lands an hour later.
    await resolveDueRounds(prisma, new Date("2026-08-22T15:00:00Z"));

    const next = await prisma.round.findFirstOrThrow({ where: { competitionId: s.competition.id, roundNumber: 2 } });
    expect(next.gameweekId).toBe(gw3.id);
    expect(next.picksLockAt.toISOString()).toBe(gw3Kickoff.toISOString());
    expect(await prisma.entrant.count({ where: { competitionId: s.competition.id, status: "ALIVE" } })).toBe(2);
  });

  it("settles the round without waiting for a match moved weeks away, and voids picks on it", async () => {
    const s = await setup();
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.organizer.id, roundId: s.round.id, teamId: s.arsenal.id, fixtureId: s.f1.id });
    const [spurs, fulham] = await makeTeams(prisma, ["Spurs", "Fulham"]);
    const moved = await makeFixture(prisma, {
      gameweekId: s.round.gameweekId, homeTeamId: spurs.id, awayTeamId: fulham.id,
      kickoffUtc: new Date(NOW.getTime() + 40 * 24 * HOUR), status: "TIMED",
    });
    const pick = await makePick(prisma, { competitionId: s.competition.id, entrantId: s.rival.id, roundId: s.round.id, teamId: spurs.id, fixtureId: moved.id });

    expect(await resolveDueRounds(prisma, NOW)).toHaveLength(1);
    expect((await prisma.pick.findUniqueOrThrow({ where: { id: pick.id } })).result).toBe("VOID");
    expect((await prisma.entrant.findUniqueOrThrow({ where: { id: s.rival.id } })).status).toBe("ALIVE");
  });

  it("uses the main kickoff when one of the next gameweek's matches was brought forward", async () => {
    const s = await setup();
    await twoSurvivors(s);
    const [c, d, e, f] = await makeTeams(prisma, ["Spurs", "Fulham", "Wolves", "Burnley"]);
    await makeFixture(prisma, { gameweekId: s.gw2.id, homeTeamId: c.id, awayTeamId: d.id, kickoffUtc: new Date("2026-08-22T16:30:00Z") });
    await makeFixture(prisma, { gameweekId: s.gw2.id, homeTeamId: e.id, awayTeamId: f.id, kickoffUtc: new Date("2026-08-05T19:00:00Z"), status: "FINISHED", homeScore: 1, awayScore: 0 });

    await resolveDueRounds(prisma, NOW);

    const next = await prisma.round.findFirstOrThrow({ where: { competitionId: s.competition.id, roundNumber: 2 } });
    expect(next.gameweekId).toBe(s.gw2.id);
    expect(next.picksLockAt.toISOString()).toBe("2026-08-22T14:00:00.000Z");
    const { matches } = await pickBoard(prisma, s.organizer.id, next.id);
    expect(matches.flatMap((m) => [m.home.name, m.away.name])).not.toContain("Wolves");
  });

  it("shares the win when no later gameweek can be played", async () => {
    const s = await setup();
    await twoSurvivors(s);
    await resolveDueRounds(prisma, new Date("2026-08-22T15:00:00Z"));
    expect(await prisma.entrant.count({ where: { competitionId: s.competition.id, status: "WINNER" } })).toBe(2);
  });
});
