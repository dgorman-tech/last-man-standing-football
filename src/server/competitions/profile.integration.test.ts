import { describe, it, expect, beforeEach } from "vitest";
import { prisma as db } from "@/lib/db";
import { hasTestDatabase, truncateAll, makeUser, makeGameweek, makeCompetition, makeEntrant } from "@/test/factories";
import { setDisplayName } from "./profile";

describe.skipIf(!hasTestDatabase())("setDisplayName", () => {
  beforeEach(() => truncateAll(db));

  it("sets an entrant's own display name", async () => {
    const org = await makeUser(db, "org@example.test");
    const gw = await makeGameweek(db, 1);
    const { competition } = await makeCompetition(db, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: new Date() });
    const dave = await makeUser(db, "dave@example.test");
    const entrant = await makeEntrant(db, competition.id, dave.id);

    const res = await setDisplayName(db, dave.id, { entrantId: entrant.id, displayName: "Big Dave" });
    expect(res.ok).toBe(true);
    const row = await db.entrant.findUniqueOrThrow({ where: { id: entrant.id } });
    expect(row.displayName).toBe("Big Dave");
  });

  it("rejects renaming another entrant", async () => {
    const org = await makeUser(db, "org2@example.test");
    const gw = await makeGameweek(db, 1);
    const { entrant: orgEntrant } = await makeCompetition(db, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: new Date() });
    const mallory = await makeUser(db, "mallory@example.test");

    const res = await setDisplayName(db, mallory.id, { entrantId: orgEntrant.id, displayName: "Hacked" });
    expect(res.ok).toBe(false);
  });
});
