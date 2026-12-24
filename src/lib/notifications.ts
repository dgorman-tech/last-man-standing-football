// Notification configuration and email-copy builders. Pure — no I/O, no
// Date.now(); callers pass `now`. Reminders are global (not per-competition)
// in this version.
import { formatDeadline } from "./time";

// Longer than the daily fallback sync interval, so at least one run always
// lands inside the window.
export const REMINDER_LEAD_HOURS = 36;

// Escape values interpolated into email HTML. competitionName/teamName are
// free text; without this a crafted name injects markup.
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type EmailContent = { subject: string; html: string; text: string };

export function reminderEmail(args: {
  competitionName: string;
  week: number;
  picksLockAt: Date;
  pickUrl: string;
}): EmailContent {
  const when = formatDeadline(args.picksLockAt);
  const subject = `Pick for week ${args.week}: ${args.competitionName}`;
  const text = `Your week ${args.week} pick in ${args.competitionName} locks ${when}. Miss it and you're out.\n\nPick now: ${args.pickUrl}`;
  const html = `<p>Your week ${args.week} pick in ${escapeHtml(args.competitionName)} locks ${when}. Miss it and you're out.</p><p><a href="${escapeHtml(args.pickUrl)}">Pick now</a></p>`;
  return { subject, text, html };
}

export function receiptEmail(args: {
  competitionName: string;
  week: number;
  teamName: string;
  picksLockAt: Date;
  changeUrl: string;
}): EmailContent {
  const when = formatDeadline(args.picksLockAt);
  const subject = `You picked ${args.teamName} for week ${args.week}`;
  const text = `You picked ${args.teamName} for week ${args.week} in ${args.competitionName}. You can change it until ${when}.\n\nChange your pick: ${args.changeUrl}`;
  const html = `<p>You picked ${escapeHtml(args.teamName)} for week ${args.week} in ${escapeHtml(args.competitionName)}. You can change it until ${when}.</p><p><a href="${escapeHtml(args.changeUrl)}">Change your pick</a></p>`;
  return { subject, text, html };
}
