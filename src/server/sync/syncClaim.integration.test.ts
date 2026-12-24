import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { hasTestDatabase } from "@/test/factories";
import { claimSync, markSyncStarted, VISIT_SYNC_INTERVAL_MS } from "./syncClaim";

const T0 = new Date("2026-08-15T14:00:00Z");
const after = (ms: number) => new Date(T0.getTime() + ms);

describe.skipIf(!hasTestDatabase())("claimSync", () => {
  beforeEach(() => markSyncStarted(prisma, T0));

  it("refuses until the interval has passed", async () => {
    expect(await claimSync(prisma, after(VISIT_SYNC_INTERVAL_MS - 1))).toBe(false);
    expect(await claimSync(prisma, after(VISIT_SYNC_INTERVAL_MS))).toBe(true);
  });

  it("lets exactly one of many simultaneous visitors through", async () => {
    const now = after(VISIT_SYNC_INTERVAL_MS);
    const claims = await Promise.all(Array.from({ length: 8 }, () => claimSync(prisma, now)));
    expect(claims.filter(Boolean)).toHaveLength(1);
  });
});
