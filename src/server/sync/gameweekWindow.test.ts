import { describe, it, expect } from "vitest";
import { fixturesThatCount, playableFixtures } from "./gameweekWindow";

const f = (id: string, iso: string, status = "TIMED") => ({ id, kickoffUtc: new Date(iso), status });
const ids = (fs: { id: string }[]) => fs.map((x) => x.id);

describe("gameweek window", () => {
  const weekend = [
    f("mon", "2026-10-12T19:00:00Z"),
    f("fri", "2026-10-09T19:00:00Z"),
    f("sat", "2026-10-10T14:00:00Z"),
  ];

  it("keeps a normal Friday to Monday gameweek, earliest first", () => {
    expect(ids(playableFixtures(weekend))).toEqual(["fri", "sat", "mon"]);
  });

  it("drops matches moved weeks earlier or later, and matches that are off", () => {
    const fixtures = [
      ...weekend,
      f("early", "2026-09-16T19:00:00Z", "FINISHED"),
      f("late", "2026-11-25T19:00:00Z"),
      f("off", "2026-10-10T14:00:00Z", "POSTPONED"),
    ];
    expect(ids(playableFixtures(fixtures))).toEqual(["fri", "sat", "mon"]);
  });

  it("stops waiting for an abandoned match after two days", () => {
    const fixtures = [f("a", "2026-10-10T14:00:00Z", "FINISHED"), f("b", "2026-10-10T14:00:00Z", "SUSPENDED")];
    expect(ids(fixturesThatCount(fixtures, new Date("2026-10-11T14:00:00Z")))).toEqual(["a", "b"]);
    expect(ids(fixturesThatCount(fixtures, new Date("2026-10-12T15:00:00Z")))).toEqual(["a"]);
  });

  it("handles an empty gameweek", () => {
    expect(playableFixtures([])).toEqual([]);
  });
});
