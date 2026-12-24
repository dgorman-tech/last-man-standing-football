// Web-push send + channel policy. A subscribed user gets push instead of
// email; everyone else gets email. Expired endpoints (410/404) are pruned.
import webpush from "web-push";
import { type PrismaClient } from "@/generated/prisma/client";

export function chooseChannels(hasPushSubscription: boolean): { push: boolean; email: boolean } {
  return hasPushSubscription ? { push: true, email: false } : { push: false, email: true };
}

export function configureWebPush(publicKey: string, privateKey: string, subject: string): void {
  webpush.setVapidDetails(subject, publicKey, privateKey);
}

export async function pushToUser(
  db: PrismaClient, userId: string, payload: { title: string; body: string; url: string },
): Promise<number> {
  const subs = await db.pushSubscription.findMany({ where: { userId } });
  let delivered = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
      );
      delivered++;
    } catch (err: unknown) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await db.pushSubscription.delete({ where: { id: sub.id } });
      } else {
        console.error("[push] send failed");
      }
    }
  }
  return delivered;
}
