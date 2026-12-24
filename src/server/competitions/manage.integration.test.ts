import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma } from "@/lib/db";
import {
  hasTestDatabase, truncateAll, makeUser, makeTeams, makeGameweek,
  makeFixture, makeCompetition, makeEntrant,
} from "@/test/factories";
import { renameCompetition, closeJoining, removeEntrant, deleteCompetition } from "./manage";

const FUTURE = new Date(Date.now() + 14 * 86_400_000);

describe.skipIf(!hasTestDatabase())("organizer controls", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
  });

  async function setup() {
    const org = await makeUser(prisma, "org@example.test");
    const other = await makeUser(prisma, "player@example.test");
    const [a, b] = await makeTeams(prisma, ["Arsenal", "Chelsea"]);
    const gw = await makeGameweek(prisma, 1);
    await makeFixture(prisma, { gameweekId: gw.id, homeTeamId: a.id, awayTeamId: b.id, kickoffUtc: FUTURE });
    const { competition, entrant: orgEntrant } = await makeCompetition(prisma, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: FUTURE });
    const playerEntrant = await makeEntrant(prisma, competition.id, other.id);
    return { org, competition, orgEntrant, playerEntrant };
  }

  it("renames a competition", async () => {
    const s = await setup();
    const r = await renameCompetition(prisma, s.org.id, { competitionId: s.competition.id, name: "New Name" });
    expect(r.ok).toBe(true);
    const c = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(c.name).toBe("New Name");
  });

  it("closes joining", async () => {
    const s = await setup();
    const r = await closeJoining(prisma, s.org.id, { competitionId: s.competition.id });
    expect(r.ok).toBe(true);
    const c = await prisma.competition.findUniqueOrThrow({ where: { id: s.competition.id } });
    expect(c.joiningClosedAt).not.toBeNull();
  });

  it("removes an entrant while OPEN", async () => {
    const s = await setup();
    const r = await removeEntrant(prisma, s.org.id, { competitionId: s.competition.id, entrantId: s.playerEntrant.id });
    expect(r.ok).toBe(true);
    expect(await prisma.entrant.findUnique({ where: { id: s.playerEntrant.id } })).toBeNull();
  });

  it("refuses to remove the organizer", async () => {
    const s = await setup();
    const r = await removeEntrant(prisma, s.org.id, { competitionId: s.competition.id, entrantId: s.orgEntrant.id });
    expect(r.ok).toBe(false);
  });

  it.each([0, 3_600_000])("refuses removal %i ms after kick-off even before sync", async (elapsed) => {
    const s = await setup();
    const clock = vi.spyOn(Date, "now").mockReturnValue(FUTURE.getTime() + elapsed);
    try {
      const result = await removeEntrant(prisma, s.org.id, { competitionId: s.competition.id, entrantId: s.playerEntrant.id });
      expect(result).toEqual({ ok: false, error: expect.stringContaining("before the first week") });
      expect(await prisma.entrant.findUnique({ where: { id: s.playerEntrant.id } })).not.toBeNull();
    } finally {
      clock.mockRestore();
    }
  });

  it("refuses to remove an entrant once the competition is ACTIVE", async () => {
    const s = await setup();
    await prisma.competition.update({ where: { id: s.competition.id }, data: { status: "ACTIVE" } });
    const r = await removeEntrant(prisma, s.org.id, { competitionId: s.competition.id, entrantId: s.playerEntrant.id });
    expect(r.ok).toBe(false);
  });

  it("rejects a non-organizer actor", async () => {
    const s = await setup();
    const stranger = await makeUser(prisma, "stranger@example.test");
    const r = await renameCompetition(prisma, stranger.id, { competitionId: s.competition.id, name: "Hax" });
    expect(r.ok).toBe(false);
  });

  it("deletes a competition and cascades", async () => {
    const s = await setup();
    const r = await deleteCompetition(prisma, s.org.id, { competitionId: s.competition.id });
    expect(r.ok).toBe(true);
    expect(await prisma.competition.findUnique({ where: { id: s.competition.id } })).toBeNull();
    expect(await prisma.entrant.count({ where: { competitionId: s.competition.id } })).toBe(0);
  });
});
