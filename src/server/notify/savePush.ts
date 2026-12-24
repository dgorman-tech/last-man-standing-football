import type { PrismaClient } from "@/generated/prisma/client";

// Reminders are sent by our server to the address the browser gives us, so only
// the real push services are accepted.
const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const MAX_DEVICES = 10;

export type PushDetails = { endpoint: string; p256dh: string; auth: string };

export function isPushService(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.username && !url.password && url.port === "" && HOSTS.test(url.hostname) && endpoint.length < 1000;
  } catch {
    return false;
  }
}

export async function savePush(db: PrismaClient, userId: string, sub: PushDetails): Promise<boolean> {
  if (!sub || typeof sub.endpoint !== "string" || typeof sub.p256dh !== "string" || typeof sub.auth !== "string") return false;
  const { endpoint, p256dh, auth } = sub;
  if (!isPushService(endpoint)) return false;
  if (p256dh.length < 1 || p256dh.length > 200) return false;
  if (auth.length < 1 || auth.length > 100) return false;
  await db.pushSubscription.upsert({
    where: { endpoint_userId: { endpoint, userId } }, update: { p256dh, auth }, create: { userId, endpoint, p256dh, auth },
  });
  const old = await db.pushSubscription.findMany({
    where: { userId }, orderBy: { createdAt: "desc" }, skip: MAX_DEVICES, select: { id: true },
  });
  if (old.length) await db.pushSubscription.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  return true;
}
