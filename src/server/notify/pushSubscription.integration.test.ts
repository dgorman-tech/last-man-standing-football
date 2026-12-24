import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { hasTestDatabase, truncateAll, makeUser } from "@/test/factories";

describe.skipIf(!hasTestDatabase())("PushSubscription", () => {
  beforeEach(async () => { await truncateAll(prisma); });

  it("upserts by endpoint and player and stores keys", async () => {
    const user = await makeUser(prisma, "push@example.test");
    await prisma.pushSubscription.upsert({
      where: { endpoint_userId: { endpoint: "https://push.example/abc", userId: user.id } },
      update: { userId: user.id, p256dh: "k1", auth: "a1" },
      create: { userId: user.id, endpoint: "https://push.example/abc", p256dh: "k1", auth: "a1" },
    });
    await prisma.pushSubscription.upsert({
      where: { endpoint_userId: { endpoint: "https://push.example/abc", userId: user.id } },
      update: { userId: user.id, p256dh: "k2", auth: "a2" },
      create: { userId: user.id, endpoint: "https://push.example/abc", p256dh: "k2", auth: "a2" },
    });
    const rows = await prisma.pushSubscription.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].p256dh).toBe("k2");
  });
});
