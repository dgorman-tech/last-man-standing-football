import { describe, it, expect, beforeEach } from "vitest";
import { prisma as db } from "@/lib/db";
import { hasTestDatabase, truncateAll, makeUser, makeGameweek, makeCompetition, makeEntrant } from "@/test/factories";
import { setEntrantPaid, setSettlementNote } from "./manage";

describe.skipIf(!hasTestDatabase())("money checklist", () => {
  beforeEach(() => truncateAll(db));

  it("organizer marks an entrant paid; status is untouched", async () => {
    const org = await makeUser(db, "org@example.test");
    const gw = await makeGameweek(db, 1);
    const { competition } = await makeCompetition(db, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: new Date() });
    const dave = await makeUser(db, "dave@example.test");
    const entrant = await makeEntrant(db, competition.id, dave.id);

    const res = await setEntrantPaid(db, org.id, { competitionId: competition.id, entrantId: entrant.id, hasPaid: true });
    expect(res.ok).toBe(true);
    const row = await db.entrant.findUniqueOrThrow({ where: { id: entrant.id } });
    expect(row.hasPaid).toBe(true);
    expect(row.status).toBe("ALIVE"); // gameplay untouched
  });

  it("rejects a non-organizer toggling paid", async () => {
    const org = await makeUser(db, "org2@example.test");
    const gw = await makeGameweek(db, 1);
    const { competition } = await makeCompetition(db, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: new Date() });
    const mallory = await makeUser(db, "mallory@example.test");
    const entrant = await makeEntrant(db, competition.id, mallory.id);

    const res = await setEntrantPaid(db, mallory.id, { competitionId: competition.id, entrantId: entrant.id, hasPaid: true });
    expect(res.ok).toBe(false);
  });

  it("organizer sets the settlement note", async () => {
    const org = await makeUser(db, "org3@example.test");
    const gw = await makeGameweek(db, 1);
    const { competition } = await makeCompetition(db, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: new Date() });
    const res = await setSettlementNote(db, org.id, { competitionId: competition.id, note: "£10, pay me on Monzo" });
    expect(res.ok).toBe(true);
    const row = await db.competition.findUniqueOrThrow({ where: { id: competition.id } });
    expect(row.settlementNote).toBe("£10, pay me on Monzo");
  });

  it("rejects a non-organizer setting the settlement note", async () => {
    const org = await makeUser(db, "org4@example.test");
    const gw = await makeGameweek(db, 1);
    const { competition } = await makeCompetition(db, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: new Date() });
    const mallory = await makeUser(db, "mallory2@example.test");

    const res = await setSettlementNote(db, mallory.id, { competitionId: competition.id, note: "some note" });
    expect(res.ok).toBe(false);
  });
});
