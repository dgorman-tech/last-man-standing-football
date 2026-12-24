import { describe, it, expect, beforeEach } from "vitest";
import { prisma as db } from "@/lib/db";
import {
  hasTestDatabase,
  truncateAll,
  makeUser,
  makeGameweek,
  makeCompetition,
  makeEntrant,
  makeTeams,
  makeFixture,
  makePick,
} from "@/test/factories";
import { deleteAccount } from "./deleteAccount";

describe.skipIf(!hasTestDatabase())("deleteAccount", () => {
  beforeEach(() => truncateAll(db));

  it("tombstones the user but keeps their entrant and picks", async () => {
    const org = await makeUser(db, "org@example.test");
    const gw = await makeGameweek(db, 1);
    const [home, away] = await makeTeams(db, ["Arsenal", "Chelsea"]);
    const fixture = await makeFixture(db, {
      gameweekId: gw.id,
      homeTeamId: home!.id,
      awayTeamId: away!.id,
      kickoffUtc: new Date(),
    });
    const { competition, round } = await makeCompetition(db, {
      organizerUserId: org.id,
      gameweekId: gw.id,
      picksLockAt: new Date(),
    });
    const dave = await makeUser(db, "dave@example.test");
    const entrant = await makeEntrant(db, competition.id, dave.id);
    await makePick(db, {
      competitionId: competition.id,
      entrantId: entrant.id,
      roundId: round.id,
      teamId: home!.id,
      fixtureId: fixture.id,
      result: "WIN",
    });
    await db.pushSubscription.create({ data: { userId: dave.id, endpoint: "e1", p256dh: "p", auth: "a" } });

    await db.entrant.update({ where: { id: entrant.id }, data: { displayName: "Big Dave" } });

    await db.$executeRaw`INSERT INTO "Session" VALUES ('sample', ${dave.id}, NOW())`;
    await db.$executeRaw`INSERT INTO "Account" ("userId", type, provider, "providerAccountId")
      VALUES (${dave.id}, 'sample', 'sample', 'sample')`;
    await db.$executeRaw`INSERT INTO "VerificationToken" VALUES (${dave.email}, 'sample', NOW())`;
    await db.$executeRaw`UPDATE "User" SET "emailVerified" = NOW() WHERE id = ${dave.id}`;
    const res = await deleteAccount(db, dave.id);
    expect(await db.$queryRaw`SELECT 1 FROM "Session"`).toEqual([]);
    expect(await db.$queryRaw`SELECT 1 FROM "Account"`).toEqual([]);
    expect(await db.$queryRaw`SELECT 1 FROM "VerificationToken"`).toEqual([]);
    expect(await db.$queryRaw`SELECT 1 FROM "User" WHERE "emailVerified" IS NOT NULL`).toEqual([]);
    expect(res.ok).toBe(true);

    const user = await db.user.findUniqueOrThrow({ where: { id: dave.id } });
    expect(user.name).toBeNull();
    expect((await db.entrant.findUniqueOrThrow({ where: { id: entrant.id } })).displayName).toBeNull();
    expect(user.deletedAt).not.toBeNull();
    expect(user.email).toContain("@deleted.invalid");
    expect(await db.pushSubscription.count({ where: { userId: dave.id } })).toBe(0);
    expect(await db.entrant.count({ where: { id: entrant.id } })).toBe(1); // kept
    expect(await db.pick.count({ where: { entrantId: entrant.id } })).toBe(1); // kept
    const audits = await db.auditLog.findMany({ where: { action: "account_deleted" } });
    expect(audits).toHaveLength(1);
    expect(JSON.stringify(audits[0])).not.toContain("dave@example.test"); // no PII
  });
});
