// Once-per-round pick receipt. Deduped via NotificationLog(PICK_RECEIPT).
// Best-effort: on any failure it logs and returns without throwing so the
// caller's pick still succeeds.
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { Mailer } from "./mailer";
import { receiptEmail } from "@/lib/notifications";

export async function sendPickReceipt(
  db: PrismaClient, mailer: Mailer, appUrl: string, entrantId: string, roundId: string,
): Promise<void> {
  try {
    await db.notificationLog.create({ data: { type: "PICK_RECEIPT", entrantId, roundId } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return; // already sent this round
    console.error("[receipt] log failed");
    return;
  }

  try {
    const picks = await db.pick.findMany({
      where: { entrantId, roundId },
      orderBy: { team: { name: "asc" } },
      include: {
        team: { select: { name: true } },
        round: { include: { competition: { select: { id: true, name: true } } } },
        entrant: { include: { user: { select: { email: true, deletedAt: true } } } },
      },
    });
    const [pick] = picks;
    if (!pick) throw new Error("pick not found");
    // GDPR: never email a tombstoned (soft-deleted) user's now-placeholder address.
    if (pick.entrant.user.deletedAt || !pick.entrant.user.email) return;
    const email = receiptEmail({
      competitionName: pick.round.competition.name,
      week: pick.round.roundNumber,
      teamName: picks.map((p) => p.team.name).join(" and "),
      picksLockAt: pick.round.picksLockAt,
      changeUrl: `${appUrl.replace(/\/+$/, "")}/c/${pick.round.competition.id}/pick`,
    });
    await mailer.send({ to: pick.entrant.user.email, ...email });
  } catch {
    console.error("[receipt] send failed");
    // Undo the marker so a later pick edit can still produce a receipt. Guard
    // the cleanup itself so a failed rollback can never escape (best-effort).
    try {
      await db.notificationLog.deleteMany({ where: { type: "PICK_RECEIPT", entrantId, roundId } });
    } catch {
      console.error("[receipt] cleanup failed");
    }
  }
}
