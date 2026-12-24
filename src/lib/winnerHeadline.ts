import { nameList } from "./nudge";

export function winnerHeadline(names: readonly string[]): string {
  if (names.length === 0) return "That's the end of it";
  return names.length === 1 ? `${names[0]}'s the last one standing` : `${nameList(names)} share it`;
}
