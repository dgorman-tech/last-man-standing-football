// Sync/resolve pipeline. Called with Authorization: Bearer
// $CRON_SECRET by GitHub Actions (POST, every 30 minutes at best) and by
// Vercel Cron (GET, once a day, see vercel.json) as a guaranteed floor.
// Visits to a competition also refresh it: see syncOnVisit.ts.
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { markSyncStarted } from "@/server/sync/syncClaim";
import { retryDueDeletions } from "@/server/account/retryDeletion";
import { runSync } from "@/server/sync/runSync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: "CRON_SECRET not configured." }, { status: 500 });
  }
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${expected}`);
  if (provided.length !== wanted.length || !timingSafeEqual(provided, wanted)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await retryDueDeletions(prisma);
  const apiKey = process.env.FOOTBALL_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "FOOTBALL_API_KEY not configured." }, { status: 500 });
  }

  try {
    await markSyncStarted(prisma);
    return NextResponse.json(await runSync(prisma, apiKey));
  } catch {
    console.error("[cron/sync] failed");
    return NextResponse.json({ error: "Sync failed. Check server logs." }, { status: 502 });
  }
}

export { handle as GET, handle as POST };
