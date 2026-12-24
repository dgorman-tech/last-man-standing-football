import { expect, it } from "vitest";
import { waitAfter } from "./throttle";

it("gives five tries, then three at a time with growing waits", () => {
  const min = 60_000;
  expect([1, 4, 5, 6, 8, 11, 14, 17].map((n) => waitAfter(n) / min)).toEqual([0, 0, 15, 0, 60, 360, 1440, 1440]);
});
