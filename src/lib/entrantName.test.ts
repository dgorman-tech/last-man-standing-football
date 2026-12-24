import { describe, it, expect } from "vitest";
import { entrantName } from "./entrantName";

describe("entrantName", () => {
  it("prefers the per-competition displayName", () => {
    expect(entrantName({ displayName: "Big Dave", user: { name: "David", email: "d@example.test" } })).toBe("Big Dave");
  });
  it("falls back to the account name", () => {
    expect(entrantName({ displayName: null, user: { name: "David", email: "d@example.test" } })).toBe("David");
  });
  it("falls back to the email local-part when nameless", () => {
    expect(entrantName({ displayName: null, user: { name: null, email: "sam@example.test" } })).toBe("sam");
  });
  it("shows 'Deleted player' for a tombstoned user", () => {
    expect(entrantName({ displayName: null, user: { name: null, email: "deleted+abc@deleted.invalid", deletedAt: new Date() } })).toBe("Deleted player");
  });
});
