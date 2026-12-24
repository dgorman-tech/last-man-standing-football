// Which week's results this device has watched, so the server can hold the rest
// back. A cookie rather than a column: it is about a screen, not a person.
import { cookies } from "next/headers";

const name = (competitionId: string) => `lms-seen-${competitionId}`;

export async function seenWeek(competitionId: string): Promise<number> {
  const n = Number((await cookies()).get(name(competitionId))?.value);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export async function markSeen(competitionId: string, week: number): Promise<void> {
  if (!Number.isInteger(week) || week < 1 || week > 60 || !/^[a-z0-9]{10,40}$/i.test(competitionId)) return;
  if (week <= (await seenWeek(competitionId))) return;
  (await cookies()).set(name(competitionId), String(week), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 300,
  });
}
