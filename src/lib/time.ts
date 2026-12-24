// The one home for Europe/London date formatting. `formatDeadline` labels the
// value "UK" (deadline sites); `ukTime`/`ukDay` are raw parts for kickoff times.
const TZ = "Europe/London";

export function ukDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "short", timeZone: TZ }).toUpperCase();
}

export function ukTime(date: Date): string {
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
}

export function formatDeadline(date: Date): string {
  const day = date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
  return `${day}, ${time} UK`;
}

/** "Saturday 26 December, 12:30" */
export function longDeadline(date: Date): string {
  return `${longDay(date)}, ${ukTime(date)}`;
}

export function longDay(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).replace(",", "");
}
