// The whole sync pipeline: feed, locks, reminders, results. Shared by the
// cron endpoint and the on-visit refresh (syncOnVisit.ts).
import type { PrismaClient } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { appBaseUrl } from "@/lib/appUrl";
import { createFootballDataProvider } from "@/server/feed/footballData";
import { createResendMailer } from "@/server/notify/mailer";
import { configureWebPush } from "@/server/notify/push";
import { sendDueReminders } from "@/server/notify/sendReminders";
import { resolveDueRounds } from "@/server/resolution/resolveDueRounds";
import { purgeGuestLeftovers } from "@/server/guests/throttle";
import { lockDueRounds, refreshOpenRoundLocks } from "./rounds";
import { syncFixtures } from "./syncFixtures";

export async function runSync(db: PrismaClient, apiKey: string) {
  const sync = await syncFixtures(db, createFootballDataProvider(apiKey));
  const locksRefreshed = await refreshOpenRoundLocks(db);
  const locked = await lockDueRounds(db);

  // Push and email are independent: either one is enough to send reminders.
  const { AUTH_RESEND_KEY, AUTH_EMAIL_FROM, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  const mailer = AUTH_RESEND_KEY && AUTH_EMAIL_FROM ? createResendMailer(AUTH_RESEND_KEY, AUTH_EMAIL_FROM) : null;
  // Push services want a contact: an email if we have one, otherwise the site.
  const subject = AUTH_EMAIL_FROM ? "mailto:" + AUTH_EMAIL_FROM.replace(/.*<|>.*/g, "") : appBaseUrl();
  const pushReady = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && subject);
  if (pushReady) configureWebPush(VAPID_PUBLIC_KEY!, VAPID_PRIVATE_KEY!, subject);
  const reminders = mailer || pushReady ? await sendDueReminders(db, mailer, appBaseUrl()) : { sent: 0 };

  const resolved = await resolveDueRounds(db);
  await purgeGuestLeftovers(db);
  await audit({
    action: "feed_synced",
    after: { ...sync, locksRefreshed, locked, reminders: reminders.sent, resolved: resolved.length },
  });
  return { ...sync, locksRefreshed, locked, reminders, resolved };
}
