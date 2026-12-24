import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek, makeFixture, makeCompetition, makePick,
} from "@/test/factories";
import { configureRules } from "@/server/competitions/manage";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);

describe.skipIf(!hasTestDatabase())("configureRules", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function setup() {
    const user = await makeUser(prisma, "org@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw1 = await makeGameweek(prisma, 1);
    await makeFixture(prisma, { gameweekId: gw1.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: FUTURE });
    const { competition } = await makeCompetition(prisma, { organizerUserId: user.id, gameweekId: gw1.id, picksLockAt: FUTURE });
    return { competition, userId: user.id };
  }

  it("replaces the enabled card set for an OPEN competition", async () => {
    const s = await setup();
    const r = await configureRules(prisma, s.userId, {
      competitionId: s.competition.id,
      cards: [{ cardType: "ABSTAIN", walletCount: 2 }, { cardType: "WILDCARD", walletCount: 1 }],
    });
    expect(r.ok).toBe(true);
    const rows = await prisma.competitionCard.findMany({ where: { competitionId: s.competition.id } });
    const byType = Object.fromEntries(rows.map((c) => [c.cardType, c.walletCount]));
    expect(byType).toEqual({ ABSTAIN: 2, WILDCARD: 1 });
  });

  it("saves the below-N-entrants cutoff alongside the card set", async () => {
    const s = await setup();
    const r = await configureRules(prisma, s.userId, {
      competitionId: s.competition.id,
      cards: [{ cardType: "WILDCARD", walletCount: 1 }],
      cardsDisabledBelowEntrants: 3,
    });
    expect(r.ok).toBe(true);
    const competition = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(competition.cardsDisabledBelowEntrants).toBe(3);
  });

  it("clears the cutoff when omitted", async () => {
    const s = await setup();
    await configureRules(prisma, s.userId, {
      competitionId: s.competition.id, cards: [], cardsDisabledBelowEntrants: 3,
    });
    await configureRules(prisma, s.userId, { competitionId: s.competition.id, cards: [] });
    const competition = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(competition.cardsDisabledBelowEntrants).toBeNull();
  });

  it("rejects a non-organizer", async () => {
    const s = await setup();
    const stranger = await makeUser(prisma, "stranger@example.test");
    const r = await configureRules(prisma, stranger.id, {
      competitionId: s.competition.id, cards: [{ cardType: "ABSTAIN", walletCount: 1 }],
    });
    expect(r.ok).toBe(false);
  });

  it("rejects configuration once the competition is no longer OPEN", async () => {
    const s = await setup();
    await prisma.competition.update({ where: { id: s.competition.id }, data: { status: "ACTIVE" } });
    const r = await configureRules(prisma, s.userId, {
      competitionId: s.competition.id, cards: [{ cardType: "ABSTAIN", walletCount: 1 }],
    });
    expect(r.ok).toBe(false);
  });

  it("turning reuse on updates picks already made, and drops One more go", async () => {
    const s = await setup();
    const round = await prisma.round.findFirstOrThrow({ where: { competitionId: s.competition.id }, include: { gameweek: { include: { fixtures: true } } } });
    const entrant = await prisma.entrant.findFirstOrThrow({ where: { competitionId: s.competition.id } });
    const [fixture] = round.gameweek.fixtures;
    await makePick(prisma, { competitionId: s.competition.id, entrantId: entrant.id, roundId: round.id, teamId: fixture.homeTeamId, fixtureId: fixture.id });
    const r = await configureRules(prisma, s.userId, {
      competitionId: s.competition.id, allowTeamReuse: true, cards: [{ cardType: "WILDCARD", walletCount: 1 }, { cardType: "ABSTAIN", walletCount: 1 }],
    });
    expect(r.ok).toBe(true);
    expect((await prisma.pick.findFirstOrThrow()).allowTeamReuse).toBe(true);
    expect((await prisma.competitionCard.findMany()).map((c) => c.cardType)).toEqual(["ABSTAIN"]);
  });

  it("won't change rules once the first deadline has passed, even before the round is locked", async () => {
    const s = await setup();
    await prisma.round.updateMany({ data: { picksLockAt: new Date(Date.now() - 1000) } });
    expect((await configureRules(prisma, s.userId, { competitionId: s.competition.id, cards: [] })).ok).toBe(false);
  });

  it("won't switch off an extra someone has already used", async () => {
    const s = await setup();
    await configureRules(prisma, s.userId, { competitionId: s.competition.id, cards: [{ cardType: "ABSTAIN", walletCount: 1 }] });
    const round = await prisma.round.findFirstOrThrow();
    const entrant = await prisma.entrant.findFirstOrThrow();
    await prisma.cardPlay.create({ data: { competitionId: s.competition.id, entrantId: entrant.id, roundId: round.id, cardType: "ABSTAIN" } });
    const r = await configureRules(prisma, s.userId, { competitionId: s.competition.id, cards: [] });
    expect(r).toEqual({ ok: false, error: "Someone has already used Sit one out, so it has to stay on." });
  });
});
