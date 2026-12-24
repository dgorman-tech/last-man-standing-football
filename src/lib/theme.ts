// Pure theme-preference logic, dependency-free like the rest of src/lib.
//
// "light" is the default with no cookie set. "system" is an explicit opt-in a
// user picks from the account page, and it is the only preference that
// contributes no class: bare :root carries `color-scheme: light dark`, so the
// light-dark() tokens in globals.css follow the device setting. "light" and
// "dark" are overrides that pin the page regardless of that setting, expressed
// as a class on <html> that pins `color-scheme` to one or the other.

export const THEME_COOKIE_NAME = "theme";

export const THEME_VALUES = ["light", "dark", "system"] as const;

export type ThemePreference = (typeof THEME_VALUES)[number];

export function isThemePreference(
  value: string | undefined | null,
): value is ThemePreference {
  return value != null && (THEME_VALUES as readonly string[]).includes(value);
}

export function resolveThemePreference(
  cookieValue: string | undefined | null,
): ThemePreference {
  return isThemePreference(cookieValue) ? cookieValue : "light";
}

// "system" contributes no class, which leaves <html> on the bare :root rule and
// its `color-scheme: light dark`. The browser picks the half.
export function themeHtmlClassName(preference: ThemePreference): string {
  return preference === "system" ? "" : preference;
}
