import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek, makeFixture,
  makeCompetition, makeCompetitionCard, makeCardPlay,
} from "@/test/factories";
import { cardWalletRemaining } from "@/lib/cards";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);

describe.skipIf(!hasTestDatabase())("cardWalletRemaining", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function setup() {
    const user = await makeUser(prisma, "org@example.test");
    const [arsenal, chelsea] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw1 = await makeGameweek(prisma, 1);
    await makeFixture(prisma, { gameweekId: gw1.id, homeTeamId: arsenal.id, awayTeamId: chelsea.id, kickoffUtc: FUTURE });
    const { competition, round, entrant } = await makeCompetition(prisma, {
      organizerUserId: user.id, gameweekId: gw1.id, picksLockAt: FUTURE,
    });
    return { competition, round, entrant };
  }

  it("returns 0 for every card when the competition enables none", async () => {
    const s = await setup();
    const wallet = await cardWalletRemaining(prisma, s.competition.id, s.entrant.id);
    expect(wallet).toEqual({ DOUBLE_CHANCE: 0, ABSTAIN: 0, WILDCARD: 0, PEEK: 0 });
  });

  it("returns the configured count for enabled cards, minus plays", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "ABSTAIN", walletCount: 2 });
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "WILDCARD" });
    await makeCardPlay(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round.id, cardType: "ABSTAIN" });

    const wallet = await cardWalletRemaining(prisma, s.competition.id, s.entrant.id);
    expect(wallet).toEqual({ DOUBLE_CHANCE: 0, ABSTAIN: 1, WILDCARD: 1, PEEK: 0 });
  });
});
