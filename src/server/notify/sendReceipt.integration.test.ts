import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition, makePick,
} from "@/test/factories";
import { createFakeMailer } from "./mailer";
import { sendPickReceipt } from "./sendReceipt";
import { deleteAccount } from "@/server/account/deleteAccount";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);

describe.skipIf(!hasTestDatabase())("sendPickReceipt", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function setup() {
    const user = await makeUser(prisma, "a@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    const fixture = await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: FUTURE });
    const { competition, round, entrant } = await makeCompetition(prisma, { organizerUserId: user.id, gameweekId: gw.id, picksLockAt: FUTURE });
    const pick = await makePick(prisma, { competitionId: competition.id, entrantId: entrant.id, roundId: round.id, teamId: a.id, fixtureId: fixture.id });
    return { competition, round, entrant, pick, b };
  }

  it("sends one receipt and logs it", async () => {
    const s = await setup();
    const mailer = createFakeMailer();
    await sendPickReceipt(prisma, mailer, "https://lms.example.test", s.entrant.id, s.round.id);
    expect(mailer.sent).toHaveLength(1);
    expect(await prisma.notificationLog.count({ where: { type: "PICK_RECEIPT" } })).toBe(1);
  });

  it("confirms both teams for a double chance", async () => {
    const s = await setup();
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant.id, roundId: s.round.id, teamId: s.b.id, fixtureId: s.pick.fixtureId });
    const mailer = createFakeMailer();
    await sendPickReceipt(prisma, mailer, "https://lms.example.test", s.entrant.id, s.round.id);
    expect(mailer.sent[0].text).toContain("Arsenal and Chelsea");
  });

  it("does not send a second receipt for the same round", async () => {
    const s = await setup();
    const mailer = createFakeMailer();
    await sendPickReceipt(prisma, mailer, "https://lms.example.test", s.entrant.id, s.round.id);
    await sendPickReceipt(prisma, mailer, "https://lms.example.test", s.entrant.id, s.round.id);
    expect(mailer.sent).toHaveLength(1);
  });

  it("never emails a tombstoned (GDPR-deleted) user", async () => {
    const s = await setup();
    await deleteAccount(prisma, s.entrant.userId);
    const mailer = createFakeMailer();
    await sendPickReceipt(prisma, mailer, "https://lms.example.test", s.entrant.id, s.round.id);
    expect(mailer.sent).toHaveLength(0);
  });
});
