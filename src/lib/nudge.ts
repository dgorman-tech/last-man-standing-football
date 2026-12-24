// Ready-made messages for the group chat. Plain text, editable before sending,
// and never an amount of money.
const MAX_NAMES = 40;

export function nameList(names: readonly string[]): string {
  if (names.length > MAX_NAMES) return `${names.slice(0, MAX_NAMES).join(", ")} and ${names.length - MAX_NAMES} more`;
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function pickNudge(a: { league: string; names: readonly string[]; locks: string; url: string }): string {
  return `${a.league}: still waiting on a pick from ${nameList(a.names)}.\n\nPicks lock ${a.locks}. No pick and you're out.\n\n${a.url}`;
}

export function payNudge(a: { league: string; names: readonly string[]; cause: string | null; url: string }): string {
  return `${a.league}: still to settle up: ${nameList(a.names)}.${a.cause ? `\n\nIt's for: ${a.cause}` : ""}\n\nGive me a shout when it's done.\n\n${a.url}`;
}

export function inviteText(a: { league: string; cause: string | null; locks: string | null; url: string }): string {
  return `${a.league}: Last Man Standing${a.cause ? `\nPlaying for: ${a.cause}` : ""}\n\nPick one team a week. Win and you stay standing.${a.locks ? `\nFirst picks lock ${a.locks}.` : ""}\n\nJoin here: ${a.url}`;
}

export function resultsText(a: {
  league: string; week: number; out: readonly string[]; standing: readonly string[]; nextLocks: string | null; url: string;
}): string {
  return `${a.league}, week ${a.week}\n\nOut: ${a.out.length ? nameList(a.out) : "nobody"}\nStill standing: ${nameList(a.standing)}${
    a.nextLocks ? `\n\nNext picks lock ${a.nextLocks}.` : ""}\n\n${a.url}`;
}

export const whatsappUrl = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`;
