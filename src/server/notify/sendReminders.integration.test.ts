import { describe, it, expect, beforeEach, vi } from "vitest";
vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() } }));
import webpush from "web-push";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition, makeEntrant, makePick,
} from "@/test/factories";
import { createFakeMailer, type Mailer } from "./mailer";
import { sendDueReminders } from "./sendReminders";

// picksLockAt 12h out → inside the 36h window relative to NOW.
const NOW = new Date("2026-08-15T02:00:00Z");
const LOCK_SOON = new Date("2026-08-15T14:00:00Z");
const LOCK_FAR = new Date("2026-08-20T14:00:00Z");

describe.skipIf(!hasTestDatabase())("sendDueReminders", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function setup(picksLockAt: Date) {
    const org = await makeUser(prisma, "org@example.test");
    const other = await makeUser(prisma, "player@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    const fixture = await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: picksLockAt });
    const { competition, round } = await makeCompetition(prisma, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt });
    const entrant2 = await makeEntrant(prisma, competition.id, other.id);
    return { competition, round, gw, fixture, a, entrant2, org, other };
  }

  it("emails every ALIVE entrant without a pick and logs each once", async () => {
    await setup(LOCK_SOON);
    const mailer = createFakeMailer();
    const result = await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    expect(result.sent).toBe(2); // organizer + entrant2, neither picked
    expect(mailer.sent).toHaveLength(2);
    expect(await prisma.notificationLog.count({ where: { type: "ROUND_REMINDER" } })).toBe(2);
  });

  it("is idempotent — a second run sends nothing", async () => {
    await setup(LOCK_SOON);
    const mailer = createFakeMailer();
    await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    const again = await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    expect(again.sent).toBe(0);
    expect(mailer.sent).toHaveLength(2);
  });

  it("never reminds an ALIVE entrant whose user is tombstoned (deletedAt set)", async () => {
    const s = await setup(LOCK_SOON);
    await prisma.user.update({ where: { id: s.other.id }, data: { deletedAt: new Date() } });
    const mailer = createFakeMailer();
    const result = await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    expect(result.sent).toBe(1); // only the organizer; 'other' is tombstoned
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe("org@example.test");
    const otherEntrant = await prisma.entrant.findFirstOrThrow({ where: { userId: s.other.id } });
    expect(await prisma.notificationLog.count({ where: { type: "ROUND_REMINDER", entrantId: otherEntrant.id } })).toBe(0);
  });

  it("skips entrants who already picked", async () => {
    const s = await setup(LOCK_SOON);
    await makePick(prisma, { competitionId: s.competition.id, entrantId: s.entrant2.id, roundId: s.round.id, teamId: s.a.id, fixtureId: s.fixture.id });
    const mailer = createFakeMailer();
    const result = await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    expect(result.sent).toBe(1); // only the organizer, who has no pick
  });

  it("skips entrants who played Abstain", async () => {
    const s = await setup(LOCK_SOON);
    await prisma.cardPlay.create({ data: { competitionId: s.competition.id, entrantId: s.entrant2.id, roundId: s.round.id, cardType: "ABSTAIN" } });
    const mailer = createFakeMailer();
    expect((await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW)).sent).toBe(1);
  });

  it("ignores rounds whose lock is outside the window", async () => {
    await setup(LOCK_FAR);
    const mailer = createFakeMailer();
    const result = await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    expect(result.sent).toBe(0);
  });

  it("rolls back the log row when the send throws, so a retry re-sends", async () => {
    await setup(LOCK_SOON);
    const throwing = { sent: [] as unknown[], async send() { throw new Error("smtp down"); } };
    // partial mailer for the failure path
    const result = await sendDueReminders(prisma, throwing as unknown as Mailer, "https://lms.example.test", NOW);
    expect(result.sent).toBe(0);
    expect(await prisma.notificationLog.count()).toBe(0); // markers rolled back
  });

  it("delivers via push when the user has a subscription, not email", async () => {
    const s = await setup(LOCK_SOON);
    await prisma.pushSubscription.create({ data: { userId: s.other.id, endpoint: "ep-other", p256dh: "k", auth: "a" } });
    vi.mocked(webpush.sendNotification).mockResolvedValue({} as never);
    const mailer = createFakeMailer();
    const result = await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    // 'other' got push; organizer (no sub) got email
    expect(webpush.sendNotification).toHaveBeenCalledTimes(1);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe("org@example.test");
    expect(result.sent).toBe(2);
    expect(await prisma.notificationLog.count({ where: { type: "ROUND_REMINDER" } })).toBe(2);
  });

  it("still sends push when email isn't configured, and leaves email-only players unmarked", async () => {
    const s = await setup(LOCK_SOON);
    await prisma.pushSubscription.create({ data: { userId: s.other.id, endpoint: "ep-other", p256dh: "k", auth: "a" } });
    vi.mocked(webpush.sendNotification).mockResolvedValue({} as never);
    const result = await sendDueReminders(prisma, null, "https://lms.example.test", NOW);
    expect(result.sent).toBe(1);
    expect(await prisma.notificationLog.count({ where: { type: "ROUND_REMINDER" } })).toBe(1);
  });

  it("rolls back the marker when a push delivers to zero subscriptions", async () => {
    const s = await setup(LOCK_SOON);
    await prisma.pushSubscription.create({ data: { userId: s.other.id, endpoint: "ep-fail", p256dh: "k", auth: "a" } });
    vi.mocked(webpush.sendNotification).mockRejectedValue({ statusCode: 500 });
    const mailer = createFakeMailer();
    const result = await sendDueReminders(prisma, mailer, "https://lms.example.test", NOW);
    // organizer still emailed (sent=1); 'other' push failed → marker rolled back
    expect(result.sent).toBe(1);
    expect(mailer.sent).toHaveLength(1);
    const otherEntrant = await prisma.entrant.findFirstOrThrow({ where: { userId: s.other.id } });
    expect(await prisma.notificationLog.count({ where: { type: "ROUND_REMINDER", entrantId: otherEntrant.id } })).toBe(0);
  });
});
