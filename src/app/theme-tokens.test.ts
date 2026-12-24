import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";

// Every colour pairing the app paints, checked in both themes, so a palette
// tweak can't quietly make something unreadable.
const css = readFileSync(fileURLToPath(new URL("./globals.css", import.meta.url)), "utf8");

function token(name: string, theme: "light" | "dark"): string {
  const value = css.match(new RegExp(`--${name}:\\s*(?:light-dark\\((#\\w{6}),\\s*(#\\w{6})\\)|(#\\w{6}))`));
  if (!value) throw new Error(`globals.css has no hex colour called --${name}`);
  return value[3] ?? (theme === "light" ? value[1] : value[2]);
}

const TEXT = 4.5; // SC 1.4.3
const EDGE = 3; // SC 1.4.11, for borders and drawings you need to see

const PAIRS: [string, string, number][] = [
  ...["ground", "sheet", "recess", "field"].map((bg): [string, string, number] => ["ink", bg, TEXT]),
  ...["ground", "sheet", "recess"].map((bg): [string, string, number] => ["soft", bg, TEXT]),
  ...["ground", "sheet", "recess"].map((bg): [string, string, number] => ["link", bg, TEXT]),
  ["field-soft", "field", TEXT],
  ["out", "out-bg", TEXT],
  ["out", "ground", TEXT],
  ["on-you", "you", TEXT],
  ["on-you", "you-press", TEXT],
  ["control", "ground", EDGE],
  ["control", "sheet", EDGE],
  ["link", "field", EDGE],
];

describe.each(["light", "dark"] as const)("%s theme", (theme) => {
  it.each(PAIRS)("%s on %s", (fg, bg, floor) => {
    expect(contrastRatio(token(fg, theme), token(bg, theme))).toBeGreaterThanOrEqual(floor);
  });

  it("the outline of a man who is out shows against the table", () => {
    const outline = css.match(/\.man\.out[^{]*\{[^}]*--mould:light-dark\((#\w{6}),\s*(#\w{6})\)/) ?? css.match(/--mould:light-dark\((#\w{6}),\s*(#\w{6})\)/);
    expect(contrastRatio(outline![theme === "light" ? 1 : 2], token("field", theme))).toBeGreaterThanOrEqual(EDGE);
  });
});
