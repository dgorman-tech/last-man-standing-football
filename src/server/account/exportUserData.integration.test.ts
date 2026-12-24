import { describe, it, expect, beforeEach } from "vitest";
import { prisma as db } from "@/lib/db";
import { hasTestDatabase, truncateAll, makeUser, makeGameweek, makeCompetition, makeEntrant } from "@/test/factories";
import { exportUserData } from "./exportUserData";

describe.skipIf(!hasTestDatabase())("exportUserData", () => {
  beforeEach(() => truncateAll(db));

  it("returns only the requesting user's data", async () => {
    const org = await makeUser(db, "org@example.test");
    const gw = await makeGameweek(db, 1);
    const { competition } = await makeCompetition(db, { organizerUserId: org.id, gameweekId: gw.id, picksLockAt: new Date() });
    const dave = await makeUser(db, "dave@example.test");
    await makeEntrant(db, competition.id, dave.id);

    const data = await exportUserData(db, dave.id);
    expect(data.account.email).toBe("dave@example.test");
    expect(data.entrants).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain("org@example.test"); // no other user's data
  });
});
