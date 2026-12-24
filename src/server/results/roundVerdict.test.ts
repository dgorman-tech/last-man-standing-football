import { describe, expect, it } from "vitest";
import { decidingPick, roundVerdict, standingAfter, type VerdictEntrant } from "./roundVerdict";

const alive: VerdictEntrant = { status: "ALIVE", outInRound: null, eliminationReason: null };
const out = (n: number, reason: "LOST" | "NO_PICK" = "LOST"): VerdictEntrant => ({ status: "ELIMINATED", outInRound: n, eliminationReason: reason });
const r = (number: number, isFinal = false) => ({ number, isFinal });

describe("roundVerdict", () => {
  it("does not tell someone out in round 5 that they went out in round 3, which they won", () => {
    expect(roundVerdict(out(5), r(3), ["WIN"], false)).toBe("won_match");
  });
  it.each([
    [out(5), r(5), ["LOSS"], false, "out_lost"],
    [out(5, "NO_PICK"), r(5), [], false, "out_no_pick"],
    [out(5), r(6), [], false, "already_out"],
    [alive, r(2), [], true, "sat_out"],
    [alive, r(2), ["LOSS", "WIN"], false, "won_match"],
    [alive, r(2), ["LOSS", "VOID"], false, "match_off"],
    [alive, r(2), ["LOSS"], false, "reinstated"],
    [out(4), r(2), ["DRAW"], false, "reinstated"],
    [alive, r(2), [], false, "not_playing"],
    [{ ...alive, status: "WINNER" as const }, r(4, true), ["WIN"], false, "won"],
    [{ ...alive, status: "WINNER" as const }, r(3), ["WIN"], false, "won_match"],
    [{ ...alive, status: "WINNER" as const }, r(4, true), [], false, "won"],
  ] as const)("case %#", (e, round, results, abstained, expected) => {
    expect(roundVerdict(e, round, results, abstained)).toBe(expected);
  });
});

it("counts who was standing then, not now", () => {
  const all = [{ outInRound: null }, { outInRound: 2 }, { outInRound: 5 }];
  expect([1, 2, 4, 5].map((n) => standingAfter(all, n))).toEqual([3, 2, 2, 1]);
});

it("shows the leg that saved a Double Chance player", () => {
  expect(decidingPick([{ result: "LOSS", id: 1 }, { result: "WIN", id: 2 }])).toEqual({ result: "WIN", id: 2 });
  expect(decidingPick([])).toBeNull();
});
