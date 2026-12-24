import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { hasTestDatabase, makeCardPlay, makeCompetition, makeEntrant, makeFixture, makeGameweek, makePick, makeTeams, makeUser, truncateAll } from "@/test/factories";
import { deleteAccount } from "@/server/account/deleteAccount";
import { leagueView } from "./leagueView";

const PAST = new Date("2026-08-15T14:00:00Z");
const FUTURE = new Date(Date.now() + 14 * 86_400_000);

describe.skipIf(!hasTestDatabase())("leagueView", () => {
  beforeEach(async () => { await truncateAll(prisma); });

  // Week 1 settled: sam won with Arsenal, ann lost with Chelsea, bob had no pick.
  // Week 2 open: sam hasn't picked, cat has picked Leeds.
  async function setup() {
    const [sam, ann, bob, cat] = await Promise.all(["sam", "ann", "bob", "cat"].map((n) => makeUser(prisma, `${n}@example.test`)));
    const [ars, che, lee, eve] = await makeTeams(prisma, ["Arsenal", "Chelsea", "Leeds", "Everton"]);
    const gw1 = await makeGameweek(prisma, 1);
    const gw2 = await makeGameweek(prisma, 2);
    const f1 = await makeFixture(prisma, { gameweekId: gw1.id, homeTeamId: ars.id, awayTeamId: che.id, kickoffUtc: PAST, status: "FINISHED", homeScore: 2, awayScore: 0 });
    const f2 = await makeFixture(prisma, { gameweekId: gw2.id, homeTeamId: lee.id, awayTeamId: eve.id, kickoffUtc: FUTURE });
    const { competition: c, round: r1, entrant: eSam } = await makeCompetition(prisma, { organizerUserId: sam.id, gameweekId: gw1.id, picksLockAt: PAST });
    const [eAnn, eBob, eCat] = [await makeEntrant(prisma, c.id, ann.id), await makeEntrant(prisma, c.id, bob.id), await makeEntrant(prisma, c.id, cat.id)];
    const r2 = await prisma.round.create({ data: { competitionId: c.id, gameweekId: gw2.id, roundNumber: 2, picksLockAt: FUTURE } });
    await prisma.round.update({ where: { id: r1.id }, data: { status: "RESOLVED" } });
    const p1 = { competitionId: c.id, roundId: r1.id, fixtureId: f1.id };
    await makePick(prisma, { ...p1, entrantId: eSam.id, teamId: ars.id, result: "WIN" });
    await makePick(prisma, { ...p1, entrantId: eCat.id, teamId: ars.id, result: "WIN" });
    await makePick(prisma, { ...p1, entrantId: eAnn.id, teamId: che.id, result: "LOSS" });
    await makePick(prisma, { competitionId: c.id, roundId: r2.id, fixtureId: f2.id, entrantId: eCat.id, teamId: lee.id });
    const out = (id: string, reason: "LOST" | "NO_PICK") =>
      prisma.entrant.update({ where: { id }, data: { status: "ELIMINATED", eliminationReason: reason, eliminatedInRoundId: r1.id } });
    await out(eAnn.id, "LOST");
    await out(eBob.id, "NO_PICK");
    const view = (args: Partial<Parameters<typeof leagueView>[1]> = {}) =>
      leagueView(prisma, { competitionId: c.id, entrantId: eSam.id, seen: 0, ...args });
    return { c, r1, r2, ann, eSam, eAnn, eBob, eCat, view };
  }

  it("keeps results back until they're asked for", async () => {
    const s = await setup();
    const v = await s.view();
    expect(v).toMatchObject({ phase: "results", settled: 0, week: 1, standing: 4, reveal: null, weeks: [], you: { verdict: null } });
    expect(v.people.every((p) => p.state === "in")).toBe(true);
    // Week 1 picks are public now, but nothing that gives away how they went.
    expect(v.people.find((p) => p.name === "ann")?.line).toBe("Week 1: Chelsea");
    expect(JSON.stringify(v)).not.toMatch(/beat|lost|2-0|\bout\b/i);
  });

  it("asking for a later week by address doesn't get round it", async () => {
    const s = await setup();
    expect((await s.view({ lookBack: 1 })).phase).toBe("results");
    expect((await s.view({ show: 9 })).phase).toBe("results");
  });

  it("the reveal groups people by match, saves yours for last and lists missed picks", async () => {
    const s = await setup();
    const v = await s.view({ show: 1 });
    expect(v.reveal).toMatchObject({ week: 1, noPick: [s.eBob.id], everyoneBack: false });
    expect(v.reveal!.matches).toHaveLength(1);
    expect(v.reveal!.matches[0]).toMatchObject({ score: "2-0", yours: true });
    expect(v.reveal!.matches[0].people).toContainEqual({ id: s.eAnn.id, through: false });
    expect(v.you.verdict).toEqual({ title: "You're through.", detail: "Arsenal beat Chelsea 2-0." });
  });

  it("never shows a rival's open pick", async () => {
    const s = await setup();
    const v = await s.view({ seen: 1 });
    expect(v).toMatchObject({ phase: "open", settled: 1, week: 2, standing: 2 });
    expect(v.people.find((p) => p.name === "cat")?.line).toBe("Pick is in");
    expect(JSON.stringify(v)).not.toContain("Leeds");
    expect(v.people.find((p) => p.name === "ann")).toMatchObject({ state: "out", shirt: null, line: "Week 1. Chelsea lost to Arsenal 0-2" });
    expect(v.people.find((p) => p.name === "bob")?.line).toBe("Week 1. No pick before the deadline");
  });

  it("shows everyone's picks once the clock passes the deadline", async () => {
    const s = await setup();
    const v = await s.view({ seen: 1, now: new Date("2027-04-01T14:00:01Z") });
    expect(v.phase).toBe("locked");
    expect(v.people.find((p) => p.name === "cat")).toMatchObject({ line: "Week 2: Leeds", shirt: { name: "Leeds" } });
    expect(v.people.find((p) => p.name === "sam")?.line).toBe("Week 2: no pick");
  });

  it("doesn't let on that someone is sitting out until the deadline", async () => {
    const s = await setup();
    await prisma.pick.deleteMany({ where: { roundId: s.r2.id } });
    await makeCardPlay(prisma, { competitionId: s.c.id, entrantId: s.eCat.id, roundId: s.r2.id, cardType: "ABSTAIN" });
    expect((await s.view({ seen: 1 })).people.find((p) => p.name === "cat")?.line).toBe("Pick is in");
  });

  it("names the winner at the end, and shows deleted players as such", async () => {
    const s = await setup();
    await deleteAccount(prisma, s.ann.id);
    await prisma.round.delete({ where: { id: s.r2.id } });
    await prisma.entrant.update({ where: { id: s.eCat.id }, data: { status: "ELIMINATED", eliminationReason: "LOST", eliminatedInRoundId: s.r1.id } });
    await prisma.entrant.update({ where: { id: s.eSam.id }, data: { status: "WINNER" } });
    await prisma.competition.update({ where: { id: s.c.id }, data: { status: "COMPLETE" } });
    const v = await s.view({ seen: 1 });
    expect(v.phase).toBe("done");
    expect(v.people.filter((p) => p.state === "won").map((p) => p.name)).toEqual(["sam"]);
    expect(v.people.map((p) => p.name)).toContain("Deleted player");
  });
});
