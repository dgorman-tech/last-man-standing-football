import { describe, it, expect } from "vitest";
import { generateInviteCode, INVITE_CODE_ALPHABET } from "./inviteCode";

describe("generateInviteCode", () => {
  it("generates 10-char codes from the unambiguous alphabet", () => {
    const code = generateInviteCode();
    expect(code).toHaveLength(10);
    for (const ch of code) expect(INVITE_CODE_ALPHABET).toContain(ch);
  });

  it("generates distinct codes", () => {
    const codes = new Set(Array.from({ length: 100 }, () => generateInviteCode()));
    expect(codes.size).toBe(100);
  });
});
