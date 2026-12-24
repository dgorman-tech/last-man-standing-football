// Cron step: email ALIVE entrants who have not picked the OPEN round, once
// per round, when the lock is within REMINDER_LEAD_HOURS. Write-then-send
// with a compensating delete so a send failure retries next run. Idempotent
// via the NotificationLog unique constraint.
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { Mailer } from "./mailer";
import { REMINDER_LEAD_HOURS, reminderEmail } from "@/lib/notifications";
import { chooseChannels, pushToUser } from "./push";

export async function sendDueReminders(
  db: PrismaClient,
  mailer: Mailer | null, // null = email not configured; push still goes out
  appUrl: string,
  now: Date = new Date(),
): Promise<{ sent: number }> {
  const windowEnd = new Date(now.getTime() + REMINDER_LEAD_HOURS * 3_600_000);
  const rounds = await db.round.findMany({
    where: { status: "OPEN", picksLockAt: { gt: now, lte: windowEnd } },
    include: { competition: { select: { id: true, name: true } } },
  });

  let sent = 0;
  for (const round of rounds) {
    const entrants = await db.entrant.findMany({
      where: {
        competitionId: round.competitionId,
        status: "ALIVE",
        picks: { none: { roundId: round.id } },
        cardPlays: { none: { roundId: round.id, cardType: "ABSTAIN" } }, // sitting out is a decision, not a missed pick
        user: { deletedAt: null }, // GDPR: never notify a tombstoned (soft-deleted) user.
      },
      include: { user: { select: { email: true, _count: { select: { pushSubscriptions: true } } } } },
    });

    for (const entrant of entrants) {
      const subCount = entrant.user._count.pushSubscriptions;
      const channels = chooseChannels(subCount > 0);
      if (!channels.push && (!mailer || !entrant.user.email)) continue; // no way to reach them

      // Claim the send by writing the marker first; unique violation = already reminded.
      try {
        await db.notificationLog.create({
          data: { type: "ROUND_REMINDER", entrantId: entrant.id, roundId: round.id },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue;
        throw err;
      }

      const pickUrl = `${appUrl.replace(/\/+$/, "")}/c/${round.competitionId}/pick`;
      try {
        if (channels.push) {
          const delivered = await pushToUser(db, entrant.userId, {
            title: `Pick for week ${round.roundNumber}`,
            body: `${round.competition.name}: pick before the deadline`,
            url: pickUrl,
          });
          if (delivered === 0) throw new Error(`push delivered to 0 subscriptions for ${entrant.userId}`);
        } else if (mailer && entrant.user.email) {
          await mailer.send({
            to: entrant.user.email,
            ...reminderEmail({
              competitionName: round.competition.name,
              week: round.roundNumber,
              picksLockAt: round.picksLockAt,
              pickUrl,
            }),
          });
        }
        sent++;
      } catch {
        console.error("[reminders] send failed");
        // Undo the marker so the next run retries. If the rollback itself
        // fails, log and keep going — never abort the whole batch (that would
        // deny reminders to every remaining entrant this run).
        try {
          await db.notificationLog.delete({
            where: { type_entrantId_roundId: { type: "ROUND_REMINDER", entrantId: entrant.id, roundId: round.id } },
          });
        } catch {
          console.error("[reminders] rollback failed");
        }
      }
    }
  }

  return { sent };
}
