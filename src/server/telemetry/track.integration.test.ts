import { describe, it, expect, beforeEach, vi } from "vitest";
import { type PrismaClient } from "@/generated/prisma/client";
import { prisma as db } from "@/lib/db";
import { hasTestDatabase, truncateAll } from "@/test/factories";
import { track } from "@/lib/telemetry";

describe.skipIf(!hasTestDatabase())("track", () => {
  beforeEach(() => truncateAll(db));

  it("writes an event row", async () => {
    await track(db, { type: "competition_created", userId: null, competitionId: "c1" });
    const rows = await db.event.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.type).toBe("competition_created");
  });

  it("never throws even if the write fails", async () => {
    const brokenDb = { event: { create: vi.fn().mockRejectedValue(new Error("db down")) } } as unknown as PrismaClient;
    await expect(track(brokenDb, { type: "invite_opened", competitionId: "c1" })).resolves.toBeUndefined();
  });
});
