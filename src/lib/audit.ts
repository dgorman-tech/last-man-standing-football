import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";

export const AUDIT_ACTIONS = [
  "competition_created",
  "entrant_joined",
  "round_resolved",
  "feed_synced",
  "competition_renamed",
  "joining_closed",
  "entrant_removed",
  "competition_deleted",
  "display_name_set",
  "account_deleted",
  "paid_toggled",
  "settlement_note_updated",
  "rules_configured",
  "guest_joined",
  "guest_added",
  "guest_return_link",
  "guest_deleted",
  "pick_for_player",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type AuditEntry = {
  actorId?: string | null;
  action: AuditAction;
  target?: string | null;
  before?: Prisma.InputJsonValue | null;
  after?: Prisma.InputJsonValue | null;
};

export async function audit(entry: AuditEntry): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      action: entry.action,
      target: entry.target ?? null,
      ...(entry.before != null && { before: entry.before }),
      ...(entry.after != null && { after: entry.after }),
    },
  });
}
