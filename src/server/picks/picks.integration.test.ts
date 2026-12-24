import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition, makePick, makeCompetitionCard, makeEntrant,
} from "@/test/factories";
import { pickBoard } from "./eligibility";
import { submitPick } from "./submitPick";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);
const LATER = new Date(FUTURE.getTime() + 86_400_000);

describe.skipIf(!hasTestDatabase())("picks", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  // GW1 fixtures: Arsenal v Chelsea, Leeds v Villa. Everton has no GW1
  // fixture (blank gameweek for them). Arsenal also plays in GW1 a second
  // time (double gameweek) against Villa, later kickoff.
  async function setup() {
    const user = await makeUser(prisma, "org@example.test");
    const [arsenal, chelsea, leeds, villa, everton] = await makeTeams(
      prisma, ["Arsenal", "Chelsea", "Leeds", "Villa", "Everton"],
    );
    const gw1 = await makeGameweek(prisma, 1);
    const f1 = await makeFixture(prisma, { gameweekId: gw1.id, homeTeamId: arsenal.id, awayTeamId: chelsea.id, kickoffUtc: FUTURE });
    const f2 = await makeFixture(prisma, { gameweekId: gw1.id, homeTeamId: leeds.id, awayTeamId: villa.id, kickoffUtc: FUTURE });
    const fDouble = await makeFixture(prisma, { gameweekId: gw1.id, homeTeamId: arsenal.id, awayTeamId: villa.id, kickoffUtc: LATER });
    const { competition, round, entrant } = await makeCompetition(prisma, {
      organizerUserId: user.id, gameweekId: gw1.id, picksLockAt: FUTURE,
    });
    return { competition, round, entrant, arsenal, chelsea, leeds, villa, everton, f1, f2, fDouble, gw1 };
  }

  it("eligibility: teams with a fixture this gameweek, minus already-used teams", async () => {
    const s = await setup();
    const gw2 = await makeGameweek(prisma, 2);
    const fPrev = await makeFixture(prisma, { gameweekId: gw2.id, homeTeamId: s.leeds.id, awayTeamId: s.chelsea.id, kickoffUtc: LATER });
    const round2 = await prisma.round.create({
      data: { competitionId: s.competition.id, gameweekId: gw2.id, roundNumber: 2, picksLockAt: LATER },
    });
    // Used Leeds in round 1 (non-VOID) → ineligible in round 2.
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round.id, teamId: s.leeds.id, fixtureId: s.f2.id, result: "WIN" });

    const { matches, restarted } = await pickBoard(prisma, s.entrant.id, round2.id);
    expect(matches.map((m) => [m.home.name, m.home.usedInRound, m.away.name, m.away.usedInRound])).toEqual([["Leeds", 1, "Chelsea", null]]);
    expect(restarted).toBe(false);
    void fPrev;
  });

  it("two submissions at the same moment leave one pick, not a free Double Chance", async () => {
    const s = await setup();
    await Promise.all([s.arsenal, s.leeds, s.chelsea, s.villa].map((t) =>
      submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: t.id })));
    expect(await prisma.pick.count({ where: { entrantId: s.entrant.id, roundId: s.round.id } })).toBe(1);
  });

  it("submit binds the pick to the team's EARLIEST fixture in a double gameweek", async () => {
    const s = await setup();
    const result = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.arsenal.id });
    if (!result.ok) throw new Error(result.error);
    const pick = await prisma.pick.findFirstOrThrow({
      where: { entrantId: s.entrant.id, roundId: s.round.id },
    });
    expect(pick.fixtureId).toBe(s.f1.id); // FUTURE kickoff, not the LATER double
  });

  it("rejects a team with no fixture this gameweek", async () => {
    const s = await setup();
    const result = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.everton.id });
    expect(result.ok).toBe(false);
  });

  it("changing a pick before lock frees the previous team", async () => {
    const s = await setup();
    await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.arsenal.id });
    const changed = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.leeds.id });
    expect(changed.ok).toBe(true);
    const picks = await prisma.pick.findMany({ where: { entrantId: s.entrant.id } });
    expect(picks).toHaveLength(1);
    expect(picks[0].teamId).toBe(s.leeds.id);
  });

  it("rejects picks after the round locks", async () => {
    const s = await setup();
    await prisma.round.update({ where: { id: s.round.id }, data: { status: "LOCKED" } });
    const result = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.arsenal.id });
    expect(result.ok).toBe(false);
  });

  it("rejects a team already used in another round (friendly message, not a crash)", async () => {
    const s = await setup();
    const gw2 = await makeGameweek(prisma, 2);
    await makeFixture(prisma, { gameweekId: gw2.id, homeTeamId: s.arsenal.id, awayTeamId: s.chelsea.id, kickoffUtc: LATER });
    const round2 = await prisma.round.create({
      data: { competitionId: s.competition.id, gameweekId: gw2.id, roundNumber: 2, picksLockAt: LATER, status: "RESOLVED" },
    });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: round2.id, teamId: s.arsenal.id, fixtureId: s.f1.id, result: "WIN" });

    const result = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.arsenal.id });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/already used/i);
  });

  it("rejects an eliminated entrant", async () => {
    const s = await setup();
    await prisma.entrant.update({ where: { id: s.entrant.id }, data: { status: "ELIMINATED" } });
    const result = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.arsenal.id });
    expect(result.ok).toBe(false);
  });

  it("double chance: writes two legs and a CardPlay when enabled", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "DOUBLE_CHANCE" });
    const r = await submitPick(prisma, s.entrant.id, {
      competitionId: s.competition.id, roundId: s.round.id, card: "DOUBLE_CHANCE", teamId: s.arsenal.id, secondTeamId: s.leeds.id,
    });
    expect(r.ok).toBe(true);
    const picks = await prisma.pick.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(picks.map((p) => p.teamId).sort()).toEqual([s.arsenal.id, s.leeds.id].sort());
    const play = await prisma.cardPlay.findFirstOrThrow({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(play.cardType).toBe("DOUBLE_CHANCE");
  });

  it("double chance is rejected when the card is not enabled", async () => {
    const s = await setup();
    const r = await submitPick(prisma, s.entrant.id, {
      competitionId: s.competition.id, roundId: s.round.id, card: "DOUBLE_CHANCE", teamId: s.arsenal.id, secondTeamId: s.leeds.id,
    });
    expect(r.ok).toBe(false);
  });

  it("keeps a saved pick and blocks a sit out until fixtures return", async () => {
    const s = await setup();
    const ids = { competitionId: s.competition.id, roundId: s.round.id };
    await makeCompetitionCard(prisma, { competitionId: ids.competitionId, cardType: "ABSTAIN" });
    expect((await submitPick(prisma, s.entrant.id, { ...ids, teamId: s.leeds.id })).ok).toBe(true);
    const where = { gameweekId: s.gw1.id };
    await prisma.fixture.updateMany({ where, data: { status: "POSTPONED" } });
    expect((await pickBoard(prisma, s.entrant.id, ids.roundId)).matches).toHaveLength(0);
    expect((await submitPick(prisma, s.entrant.id, { ...ids, card: "ABSTAIN" })).ok).toBe(false);
    expect(await prisma.pick.count({ where: ids })).toBe(1);
    expect(await prisma.cardPlay.count()).toBe(0);
    await prisma.fixture.updateMany({ where, data: { status: "SCHEDULED" } });
    expect((await submitPick(prisma, s.entrant.id, { ...ids, teamId: s.villa.id })).ok).toBe(true);
  });

  it("abstain: no legs written, a CardPlay records the abstention", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "ABSTAIN" });
    const r = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, card: "ABSTAIN" });
    expect(r.ok).toBe(true);
    const picks = await prisma.pick.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(picks).toHaveLength(0);
    const play = await prisma.cardPlay.findFirstOrThrow({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(play.cardType).toBe("ABSTAIN");
  });

  it("wildcard: reuses an already-used team; a plain re-pick is still rejected", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "WILDCARD" });
    // Use Arsenal in a resolved earlier round.
    const gw2 = await makeGameweek(prisma, 2);
    const fAr = await makeFixture(prisma, { gameweekId: gw2.id, homeTeamId: s.arsenal.id, awayTeamId: s.chelsea.id, kickoffUtc: LATER });
    const round2 = await prisma.round.create({
      data: { competitionId: s.competition.id, gameweekId: gw2.id, roundNumber: 2, picksLockAt: LATER, status: "RESOLVED" },
    });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: round2.id, teamId: s.arsenal.id, fixtureId: fAr.id, result: "WIN" });

    const plain = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.arsenal.id });
    expect(plain.ok).toBe(false);

    const wild = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, card: "WILDCARD", teamId: s.arsenal.id });
    expect(wild.ok).toBe(true);
    const legs = await prisma.pick.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(legs).toHaveLength(1);
    expect(legs[0].isWildcard).toBe(true);
  });

  it("wildcard is rejected for a team that has NOT been used", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "WILDCARD" });
    const r = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, card: "WILDCARD", teamId: s.arsenal.id });
    expect(r.ok).toBe(false);
  });

  it("switching from a card pick to a plain pick clears the CardPlay", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "DOUBLE_CHANCE" });
    await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, card: "DOUBLE_CHANCE", teamId: s.arsenal.id, secondTeamId: s.leeds.id });
    const r = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.chelsea.id });
    expect(r.ok).toBe(true);
    const picks = await prisma.pick.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    const plays = await prisma.cardPlay.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(picks.map((p) => p.teamId)).toEqual([s.chelsea.id]);
    expect(plays).toHaveLength(0);
  });

  it("re-submitting the same single-use card in the same round re-targets it", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "DOUBLE_CHANCE" }); // walletCount 1
    await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, card: "DOUBLE_CHANCE", teamId: s.arsenal.id, secondTeamId: s.leeds.id });
    // The round's own CardPlay must not count as spent — the resubmit replaces it.
    const r = await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, card: "DOUBLE_CHANCE", teamId: s.chelsea.id, secondTeamId: s.villa.id });
    expect(r).toEqual({ ok: true, data: { pickId: expect.any(String) } });
    const picks = await prisma.pick.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    const plays = await prisma.cardPlay.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(picks.map((p) => p.teamId).sort()).toEqual([s.chelsea.id, s.villa.id].sort());
    expect(plays).toHaveLength(1);
  });

  it("peek: writes a normal pick and a CardPlay when enabled", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "PEEK" });
    const r = await submitPick(prisma, s.entrant.id, {
      competitionId: s.competition.id, roundId: s.round.id, card: "PEEK", teamId: s.arsenal.id,
    });
    expect(r.ok).toBe(true);
    const picks = await prisma.pick.findMany({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(picks).toHaveLength(1);
    expect(picks[0].teamId).toBe(s.arsenal.id);
    expect(picks[0].isWildcard).toBe(false);
    const play = await prisma.cardPlay.findFirstOrThrow({ where: { entrantId: s.entrant.id, roundId: s.round.id } });
    expect(play.cardType).toBe("PEEK");
  });

  it("peek is rejected when the card is not enabled", async () => {
    const s = await setup();
    const r = await submitPick(prisma, s.entrant.id, {
      competitionId: s.competition.id, roundId: s.round.id, card: "PEEK", teamId: s.arsenal.id,
    });
    expect(r.ok).toBe(false);
  });

  it("cards are disabled once fewer than the configured number of entrants remain", async () => {
    const s = await setup();
    await makeCompetitionCard(prisma, { competitionId: s.competition.id, cardType: "WILDCARD" });
    const other = await makeUser(prisma, "other@example.test");
    const otherEntrant = await makeEntrant(prisma, s.competition.id, other.id);
    await prisma.competition.update({ where: { id: s.competition.id }, data: { cardsDisabledBelowEntrants: 2 } });

    // Use Arsenal in a resolved earlier round so the wildcard has a team to reuse.
    const gw2 = await makeGameweek(prisma, 2);
    const fAr = await makeFixture(prisma, { gameweekId: gw2.id, homeTeamId: s.arsenal.id, awayTeamId: s.chelsea.id, kickoffUtc: LATER });
    const round2 = await prisma.round.create({
      data: { competitionId: s.competition.id, gameweekId: gw2.id, roundNumber: 2, picksLockAt: LATER, status: "RESOLVED" },
    });
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: round2.id, teamId: s.arsenal.id, fixtureId: fAr.id, result: "WIN" });

    // 2 ALIVE entrants, cutoff is 2 → 2 is not below 2, so the card still works.
    const stillEnabled = await submitPick(prisma, s.entrant.id, {
      competitionId: s.competition.id, roundId: s.round.id, card: "WILDCARD", teamId: s.arsenal.id,
    });
    expect(stillEnabled.ok).toBe(true);

    // Eliminate one entrant so only 1 remains ALIVE — now below the cutoff.
    await prisma.entrant.update({ where: { id: otherEntrant.id }, data: { status: "ELIMINATED" } });
    const disabled = await submitPick(prisma, s.entrant.id, {
      competitionId: s.competition.id, roundId: s.round.id, card: "WILDCARD", teamId: s.arsenal.id,
    });
    expect(disabled.ok).toBe(false);
    if (!disabled.ok) expect(disabled.error).toMatch(/too few players/i);
  });

  it("a double gameweek lists each team once, at its first match", async () => {
    const s = await setup();
    const { matches } = await pickBoard(prisma, s.entrant.id, s.round.id);
    expect(matches.map((m) => m.fixtureId).sort()).toEqual([s.f1.id, s.f2.id].sort());
  });

  it("only offers the new opponent when one team plays again", async () => {
    const s = await setup();
    await prisma.fixture.update({ where: { id: s.fDouble.id }, data: { awayTeamId: s.everton.id } });
    const { matches } = await pickBoard(prisma, s.entrant.id, s.round.id);
    expect(matches.find((m) => m.fixtureId === s.f1.id)?.home.playsEarlier).toBe(false);
    expect(matches.find((m) => m.fixtureId === s.fDouble.id)).toMatchObject({
      home: { playsEarlier: true }, away: { playsEarlier: false },
    });
  });

  // Round 1 is settled with Arsenal used; round 2 (open) has only Arsenal v Chelsea.
  async function weekTwo(allowTeamReuse = false) {
    const s = await setup();
    if (allowTeamReuse) await prisma.competition.update({ where: { id: s.competition.id }, data: { allowTeamReuse } });
    await prisma.round.update({ where: { id: s.round.id }, data: { status: "RESOLVED" } });
    const gw2 = await makeGameweek(prisma, 2);
    const fixture = await makeFixture(prisma, { gameweekId: gw2.id, homeTeamId: s.arsenal.id, awayTeamId: s.chelsea.id, kickoffUtc: LATER });
    const round2 = await prisma.round.create({
      data: { competitionId: s.competition.id, gameweekId: gw2.id, roundNumber: 2, picksLockAt: LATER },
    });
    const usedTeam = (teamId: string, fixtureId: string) =>
      makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round.id, teamId, fixtureId, result: "WIN", allowTeamReuse });
    await usedTeam(s.arsenal.id, s.f1.id);
    return { ...s, fixture, round2, usedTeam, pick: (teamId: string) => submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: round2.id, teamId }) };
  }

  it("reuse on: the same team can be picked again", async () => {
    const s = await weekTwo(true);
    expect((await s.pick(s.arsenal.id)).ok).toBe(true);
    const { matches } = await pickBoard(prisma, s.entrant.id, s.round2.id);
    expect(matches[0].home.usedInRound).toBeNull();
  });

  it("never moves a missing or stale submission onto the next week's saved pick and extra", async () => {
    const s = await weekTwo(true);
    const competitionId = s.competition.id;
    await makeCompetitionCard(prisma, { competitionId, cardType: "DOUBLE_CHANCE" });
    const saved = await submitPick(prisma, s.entrant.id, {
      competitionId, roundId: s.round2.id, teamId: s.arsenal.id, secondTeamId: s.chelsea.id, card: "DOUBLE_CHANCE",
    });
    expect(saved.ok).toBe(true);
    const where = { roundId: s.round2.id, entrantId: s.entrant.id };
    const before = await prisma.pick.findMany({ where, orderBy: { id: "asc" } });
    for (const roundId of [undefined, s.round.id]) {
      expect((await submitPick(prisma, s.entrant.id, { competitionId, roundId, teamId: s.chelsea.id })).ok).toBe(false);
    }
    expect(await prisma.pick.findMany({ where, orderBy: { id: "asc" } })).toEqual(before);
    expect(await prisma.cardPlay.findFirst({ where })).toMatchObject({ cardType: "DOUBLE_CHANCE" });
  });

  it("reuse off: it can't", async () => {
    const s = await weekTwo();
    expect(await s.pick(s.arsenal.id)).toEqual({ ok: false, error: "You've already used that team." });
  });

  it("starts the list again once every team playing has been used", async () => {
    const s = await weekTwo();
    await s.usedTeam(s.chelsea.id, s.f1.id);
    expect((await pickBoard(prisma, s.entrant.id, s.round2.id)).restarted).toBe(true);
    expect((await s.pick(s.arsenal.id)).ok).toBe(true);
    // Changing to the other team before the deadline still works.
    expect((await s.pick(s.chelsea.id)).ok).toBe(true);
    const pick = await prisma.pick.findFirstOrThrow({ where: { roundId: s.round2.id } });
    expect(pick.teamCycle).toBe(1);
  });

  it("refuses a pick after the deadline even if the round hasn't been locked yet", async () => {
    const s = await setup();
    await prisma.round.update({ where: { id: s.round.id }, data: { picksLockAt: new Date(Date.now() - 1000) } });
    expect((await submitPick(prisma, s.entrant.id, { competitionId: s.competition.id, roundId: s.round.id, teamId: s.arsenal.id })).ok).toBe(false);
  });
});
