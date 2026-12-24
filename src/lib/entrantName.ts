// Single source of truth for how an entrant is named everywhere in the UI.
// Order: per-competition displayName → tombstone marker → account name → email local-part → "Player".
export function entrantName(e: {
  displayName: string | null;
  user: { name: string | null; email: string | null; deletedAt?: Date | null };
}): string {
  if (e.displayName) return e.displayName;
  if (e.user.deletedAt) return "Deleted player";
  return e.user.name ?? e.user.email?.split("@")[0] ?? "Player";
}
