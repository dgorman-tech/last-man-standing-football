import { describe, it, expect } from "vitest";
import { joinUrl } from "./appUrl";

describe("joinUrl", () => {
  it("builds an absolute join URL from base and code", () => {
    expect(joinUrl("https://lms.example.test", "abc123")).toBe("https://lms.example.test/join/abc123");
  });

  it("strips a trailing slash from the base", () => {
    expect(joinUrl("https://lms.example.test/", "abc123")).toBe("https://lms.example.test/join/abc123");
  });

  it("falls back to a relative path when base is empty", () => {
    expect(joinUrl("", "abc123")).toBe("/join/abc123");
  });
});
