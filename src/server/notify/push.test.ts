import { describe, it, expect } from "vitest";
import { chooseChannels } from "./push";

describe("chooseChannels", () => {
  it("prefers push when the user has a subscription", () => {
    expect(chooseChannels(true)).toEqual({ push: true, email: false });
  });
  it("falls back to email with no subscription", () => {
    expect(chooseChannels(false)).toEqual({ push: false, email: true });
  });
});
