import { describe, expect, it } from "vitest";
import { isThemePreference, resolveThemePreference, themeHtmlClassName } from "./theme";

describe("isThemePreference", () => {
  it("accepts the three known values", () => {
    expect(isThemePreference("light")).toBe(true);
    expect(isThemePreference("dark")).toBe(true);
    expect(isThemePreference("system")).toBe(true);
  });
  it("rejects anything else", () => {
    expect(isThemePreference("blue")).toBe(false);
    expect(isThemePreference(undefined)).toBe(false);
    expect(isThemePreference(null)).toBe(false);
    expect(isThemePreference("")).toBe(false);
  });
});

describe("resolveThemePreference", () => {
  it("passes through a known cookie value", () => {
    expect(resolveThemePreference("dark")).toBe("dark");
    expect(resolveThemePreference("light")).toBe("light");
  });
  it("falls back to light for a missing or unrecognized cookie", () => {
    expect(resolveThemePreference(undefined)).toBe("light");
    expect(resolveThemePreference(null)).toBe("light");
    expect(resolveThemePreference("neon")).toBe("light");
  });
});

describe("themeHtmlClassName", () => {
  it("maps light and dark straight through", () => {
    expect(themeHtmlClassName("light")).toBe("light");
    expect(themeHtmlClassName("dark")).toBe("dark");
  });
  it("maps system to no class, leaving the media query in control", () => {
    expect(themeHtmlClassName("system")).toBe("");
  });
});
