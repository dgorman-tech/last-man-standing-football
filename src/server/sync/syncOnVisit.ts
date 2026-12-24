// GitHub's scheduler is best-effort and can go most of a day without firing.
// Whenever someone opens a competition we refresh in the background, after
// their page has been sent, so results arrive when people are looking.
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { claimSync } from "./syncClaim";
import { runSync } from "./runSync";

export function syncOnVisit(): void {
  const apiKey = process.env.FOOTBALL_API_KEY;
  if (!apiKey) return;
  after(async () => {
    try {
      if (await claimSync(prisma)) await runSync(prisma, apiKey);
    } catch {
      console.error("[sync on visit] failed");
    }
  });
}
