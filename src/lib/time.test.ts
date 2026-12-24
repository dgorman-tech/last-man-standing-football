import { describe, it, expect } from "vitest";
import { formatDeadline, ukTime, ukDay } from "./time";

describe("time formatters (Europe/London)", () => {
  it("formatDeadline carries a UK label, BST", () => {
    // 14:00 UTC in August = 15:00 BST
    expect(formatDeadline(new Date("2026-08-15T14:00:00Z"))).toBe("Sat 15 Aug, 15:00 UK");
  });

  it("formatDeadline is correct in winter GMT", () => {
    expect(formatDeadline(new Date("2027-01-02T14:00:00Z"))).toBe("Sat 2 Jan, 14:00 UK");
  });

  it("ukTime and ukDay are unlabelled parts", () => {
    expect(ukTime(new Date("2026-08-15T14:00:00Z"))).toBe("15:00");
    expect(ukDay(new Date("2026-08-15T14:00:00Z"))).toBe("SAT");
  });
});
