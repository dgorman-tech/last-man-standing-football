// Minimal self-hosted product telemetry. Server-side only — no client script,
// no cookies, no PII. Best-effort: track() must never throw or block a request.
import { type PrismaClient, type Prisma } from "@/generated/prisma/client";

export const EVENT_TYPES = [
  "invite_opened",
  "signin_started",
  "account_created",
  "competition_created",
  "join_completed",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export async function track(
  db: PrismaClient,
  event: { type: EventType; userId?: string | null; competitionId?: string | null; meta?: Record<string, unknown> },
): Promise<void> {
  try {
    await db.event.create({
      data: {
        type: event.type,
        userId: event.userId ?? null,
        competitionId: event.competitionId ?? null,
        ...(event.meta ? { meta: event.meta as Prisma.InputJsonValue } : {}),
      },
    });
  } catch (err) {
    console.error("[telemetry] track failed", event.type, err);
  }
}
