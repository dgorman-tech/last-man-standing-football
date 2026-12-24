import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma } from "@/lib/db";
import { hasTestDatabase, truncateAll } from "@/test/factories";
import { GET, POST } from "./route";

const request = (secret: string) =>
  new Request("https://lms.example.test/api/cron/sync", { headers: { Authorization: `Bearer ${secret}` } });

describe.skipIf(!hasTestDatabase())("/api/cron/sync", () => {
  beforeEach(async () => {
    await truncateAll(prisma);
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("FOOTBALL_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ matches: [] })));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("rejects a wrong secret without calling the feed", async () => {
    expect((await POST(request("nope"))).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("runs for both GitHub (POST) and Vercel Cron (GET), and logs each sync", async () => {
    expect((await POST(request("test-secret"))).status).toBe(200);
    expect((await GET(request("test-secret"))).status).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: "feed_synced" } })).toBe(2);
  });
});
