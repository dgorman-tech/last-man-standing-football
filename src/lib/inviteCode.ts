import { randomBytes } from "node:crypto";

// No 0/O/1/l/i lookalikes — these codes get read out in pubs.
export const INVITE_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function generateInviteCode(length = 10): string {
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => INVITE_CODE_ALPHABET[b % INVITE_CODE_ALPHABET.length]).join("");
}
