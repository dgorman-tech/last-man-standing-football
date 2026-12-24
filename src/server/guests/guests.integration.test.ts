import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { hasTestDatabase, makeCompetition, makeFixture, makeGameweek, makeTeams, makeUser, truncateAll } from "@/test/factories";
import { addPlayer, createReturnLink, joinAsGuest, pickForPlayer, playerToPickFor, readReturnLink, redeemReturnLink, returnAsGuest } from "./guests";
import { createSession, entrantForSession } from "./tokens";
import { purgeGuestLeftovers } from "./throttle";
import { joinCompetition } from "@/server/competitions/joinCompetition";
import { deleteCompetition, removeEntrant } from "@/server/competitions/manage";
import { setDisplayName } from "@/server/competitions/profile";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);
vi.stubEnv("GUEST_AUTH_SECRET", "test-secret-that-is-at-least-32-characters");

describe.skipIf(!hasTestDatabase())("guests", () => {
  beforeEach(async () => { await truncateAll(prisma); });

  async function setup() {
    const organiser = await makeUser(prisma, "sam@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: FUTURE });
    const made = await makeCompetition(prisma, { organizerUserId: organiser.id, gameweekId: gw.id, picksLockAt: FUTURE });
    const { inviteCode, id: competitionId } = made.competition;
    return {
      ...made, competitionId, inviteCode, organiser, team: a,
      join: (name: string, pin = "4821") => joinAsGuest(prisma, { inviteCode, name, pin, address: "192.0.2.1" }),
      back: (name: string, pin: string, now?: Date) => returnAsGuest(prisma, { competitionId, name, pin, address: "192.0.2.1" }, now),
    };
  }
  async function joined(s: Awaited<ReturnType<typeof setup>>, name = "Dave") {
    const r = await s.join(name);
    if (!r.ok) throw new Error(r.error);
    return r.data.entrantId;
  }

  it("joins with a name and PIN, stores no readable PIN, and gets back in", async () => {
    const s = await setup();
    const id = await joined(s, "  Dave   H ");
    const entrant = await prisma.entrant.findUniqueOrThrow({ where: { id }, include: { user: true, guestCredential: true } });
    expect(entrant).toMatchObject({ displayName: "Dave H", guestNameKey: "dave h", user: { email: null, clerkId: null } });
    expect(entrant.guestCredential!.pinHash).not.toContain("4821");
    expect(await s.back("DAVE h", "4821")).toEqual({ ok: true, data: { entrantId: id } });
    expect((await s.back("Dave H", "4822")).ok).toBe(false);
  });

  it("refuses a name in use by a guest or by someone with an account", async () => {
    const s = await setup();
    await joined(s);
    expect((await s.join("dave")).ok).toBe(false);
    expect((await s.join("Sam")).ok).toBe(false); // the organiser's account name
  });

  it("two people taking one name at once: one gets it", async () => {
    const s = await setup();
    const results = await Promise.all([s.join("Dave"), s.join("Dave"), s.join("DAVE")]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await prisma.user.count()).toBe(2); // no leftovers from the losers
  });

  it("an account player can't take a guest's name, or rename to it", async () => {
    const s = await setup();
    await joined(s);
    const other = await makeUser(prisma, "x@example.test");
    expect((await joinCompetition(prisma, other.id, { inviteCode: s.inviteCode, displayName: "Dave" })).ok).toBe(false);
    expect((await setDisplayName(prisma, s.organiser.id, { entrantId: s.entrant.id, displayName: "DAVE" })).ok).toBe(false);
  });

  it("a guest who changes name gets back in with the new one", async () => {
    const s = await setup();
    const id = await joined(s);
    const { userId } = await prisma.entrant.findUniqueOrThrow({ where: { id } });
    expect((await setDisplayName(prisma, userId, { entrantId: id, displayName: "Big Dave" })).ok).toBe(true);
    expect((await s.back("big dave", "4821")).ok).toBe(true);
    expect((await s.back("Dave", "4821")).ok).toBe(false);
  });

  it.each(["1111", "1234", "9876", "12", "abcd"])("refuses PIN %s", async (pin) => {
    expect((await (await setup()).join("Dave", pin)).ok).toBe(false);
  });

  it("refuses to join after the first deadline or once joining is closed", async () => {
    const s = await setup();
    await prisma.competition.update({ where: { id: s.competitionId }, data: { joiningClosedAt: new Date() } });
    expect((await s.join("Dave")).ok).toBe(false);
    await prisma.competition.update({ where: { id: s.competitionId }, data: { joiningClosedAt: null } });
    await prisma.round.updateMany({ data: { picksLockAt: new Date(Date.now() - 1000) } });
    expect((await s.join("Dave")).ok).toBe(false);
  });

  it("blocks guessing after five tries, even when they're sent together", async () => {
    const s = await setup();
    await joined(s);
    await Promise.all(Array.from({ length: 12 }, (_, i) => s.back("Dave", String(5000 + i))));
    const [row] = await prisma.authThrottle.findMany({ where: { key: { startsWith: "name:" } } });
    expect(row.attempts).toBe(5);
    // The right PIN is held off too, until the wait is over.
    expect(await s.back("Dave", "4821")).toMatchObject({ ok: false, error: expect.stringContaining("Too many tries") });
    expect((await s.back("Dave", "4821", new Date(Date.now() + 16 * 60_000))).ok).toBe(true);
    expect(await prisma.authThrottle.count({ where: { key: { startsWith: "name:" } } })).toBe(0);
  });

  it("says the same thing for an unknown name as for a wrong PIN", async () => {
    const s = await setup();
    await joined(s);
    expect(await s.back("Nobody", "4821")).toEqual(await s.back("Dave", "9999"));
  });

  it("sessions work only for their own league and until they expire", async () => {
    const s = await setup();
    const id = await joined(s);
    const { token } = await createSession(prisma, id, false);
    expect((await entrantForSession(prisma, s.competitionId, token))?.id).toBe(id);
    expect(await entrantForSession(prisma, "another-league", token)).toBeNull();
    const shared = await createSession(prisma, id, true);
    const later = new Date(Date.now() + 31 * 60_000);
    expect(await entrantForSession(prisma, s.competitionId, shared.token, later)).toBeNull();
    await purgeGuestLeftovers(prisma, later);
    expect(await prisma.guestSession.count()).toBe(1);
  });

  it("concurrent replacements leave just one return link", async () => {
    const s = await setup();
    const entrantId = await joined(s);
    const issue = () => createReturnLink(prisma, s.organiser.id, { competitionId: s.competitionId, entrantId });
    const links = await Promise.all([issue(), issue(), issue()]);
    expect(links.every((link) => link.ok)).toBe(true);
    expect(await prisma.guestReturnLink.count({ where: { entrantId } })).toBe(1);
  });

  it("a return link works once, sets a new PIN and signs other devices out", async () => {
    const s = await setup();
    const id = await joined(s);
    const old = await createSession(prisma, id, false);
    const link = await createReturnLink(prisma, s.organiser.id, { competitionId: s.competitionId, entrantId: id });
    if (!link.ok) throw new Error(link.error);
    const { token } = link.data;
    expect((await readReturnLink(prisma, token))?.displayName).toBe("Dave");
    expect((await redeemReturnLink(prisma, { token, pin: "1111" })).ok).toBe(false); // bad PIN doesn't use it up
    const both = await Promise.all([redeemReturnLink(prisma, { token, pin: "7350" }), redeemReturnLink(prisma, { token, pin: "7350" })]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(await readReturnLink(prisma, token)).toBeNull();
    expect(await entrantForSession(prisma, s.competitionId, old.token)).toBeNull();
    expect((await s.back("Dave", "4821")).ok).toBe(false);
    expect((await s.back("Dave", "7350")).ok).toBe(true);
    expect((await prisma.guestCredential.findUniqueOrThrow({ where: { entrantId: id } })).resetAt).not.toBeNull();
  });

  it("only the organiser can make a return link, and never for someone with an account", async () => {
    const s = await setup();
    const id = await joined(s);
    const other = await makeUser(prisma, "x@example.test");
    expect((await createReturnLink(prisma, other.id, { competitionId: s.competitionId, entrantId: id })).ok).toBe(false);
    expect((await createReturnLink(prisma, s.organiser.id, { competitionId: s.competitionId, entrantId: s.entrant.id })).ok).toBe(false);
  });

  it("the organiser picks for hand-added players only, and only until they take over", async () => {
    const s = await setup();
    const guest = await joined(s);
    const added = await addPlayer(prisma, s.organiser.id, { competitionId: s.competitionId, name: "Old Tom" });
    if (!added.ok) throw new Error(added.error);
    const tom = added.data.entrantId;
    const pick = (entrantId: string) => pickForPlayer(prisma, s.organiser.id, { competitionId: s.competitionId, roundId: s.round.id, entrantId, teamId: s.team.id });
    expect((await pick(guest)).ok).toBe(false);
    const stale = await pickForPlayer(prisma, s.organiser.id, {
      competitionId: s.competitionId, roundId: "previous-week", entrantId: tom, teamId: s.team.id,
    });
    expect(stale.ok).toBe(false);
    expect((await pick(tom)).ok).toBe(true);
    expect(await prisma.auditLog.count({ where: { action: "pick_for_player" } })).toBe(1);

    const link = await createReturnLink(prisma, s.organiser.id, { competitionId: s.competitionId, entrantId: tom });
    if (!link.ok) throw new Error(link.error);
    await redeemReturnLink(prisma, { token: link.data.token, pin: "7350" });
    expect(await playerToPickFor(prisma, s.organiser.id, s.competitionId, tom)).toBeNull();
  });

  it("removing a guest, or deleting the league, leaves no guest user behind", async () => {
    const s = await setup();
    const id = await joined(s);
    await joined(s, "Jo");
    expect((await removeEntrant(prisma, s.organiser.id, { competitionId: s.competitionId, entrantId: id })).ok).toBe(true);
    expect(await prisma.user.count()).toBe(2);
    expect((await deleteCompetition(prisma, s.organiser.id, { competitionId: s.competitionId })).ok).toBe(true);
    expect((await prisma.user.findMany()).map((u) => u.id)).toEqual([s.organiser.id]);
  });
});
