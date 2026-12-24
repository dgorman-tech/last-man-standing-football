import { describe, it, expect } from "vitest";
import { resolveRound, type ResolveInput } from "./resolveRound";

// Two teams per fixture: T1 vs T2, T3 vs T4, ...
const fixture = (id: string, home: string, away: string, status: string, homeScore: number | null = null, awayScore: number | null = null) =>
  ({ id, homeTeamId: home, awayTeamId: away, status, homeScore, awayScore });

const pick = (id: string, entrantId: string, teamId: string, fixtureId: string) =>
  ({ id, entrantId, teamId, fixtureId });

const base = (over: Partial<ResolveInput>): ResolveInput => ({
  aliveEntrants: [],
  picks: [],
  fixtures: [],
  isFinalGameweek: false,
  ...over,
});

const resultOf = (outcome: ReturnType<typeof resolveRound>, pickId: string) => {
  if (!outcome.ready) throw new Error("not ready");
  return outcome.pickOutcomes.find((p) => p.pickId === pickId)?.result;
};

describe("resolveRound", () => {
  it("is not ready while any fixture is unsettled", () => {
    const input = base({ fixtures: [fixture("f1", "t1", "t2", "IN_PLAY")] });
    expect(resolveRound(input)).toEqual({ ready: false });
    expect(resolveRound(base({ fixtures: [fixture("f1", "t1", "t2", "SUSPENDED")] }))).toEqual({ ready: false });
  });

  it("win survives, draw and loss eliminate with reason LOST", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }, { id: "e3" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 2, 0), fixture("f2", "t3", "t4", "FINISHED", 1, 1)],
      picks: [pick("p1", "e1", "t1", "f1"), pick("p2", "e2", "t2", "f1"), pick("p3", "e3", "t3", "f2")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(resultOf(outcome, "p1")).toBe("WIN");
    expect(resultOf(outcome, "p2")).toBe("LOSS");
    expect(resultOf(outcome, "p3")).toBe("DRAW");
    expect(outcome.eliminations).toEqual(
      expect.arrayContaining([
        { entrantId: "e2", reason: "LOST" },
        { entrantId: "e3", reason: "LOST" },
      ]),
    );
    expect(outcome.winnerEntrantIds).toEqual(["e1"]); // sole survivor wins
    expect(outcome.competitionComplete).toBe(true);
  });

  it("postponed fixture voids the pick and the entrant survives", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f1", "t1", "t2", "POSTPONED"), fixture("f2", "t3", "t4", "FINISHED", 1, 0)],
      picks: [pick("p1", "e1", "t1", "f1"), pick("p2", "e2", "t3", "f2")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(resultOf(outcome, "p1")).toBe("VOID");
    expect(outcome.eliminations).toEqual([]);
    expect(outcome.competitionComplete).toBe(false); // two survivors play on
  });

  it("no-pick eliminates with reason NO_PICK", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 1, 0)],
      picks: [pick("p1", "e1", "t1", "f1")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(outcome.eliminations).toEqual([{ entrantId: "e2", reason: "NO_PICK" }]);
    expect(outcome.winnerEntrantIds).toEqual(["e1"]);
  });

  it("dead heat: all picked-and-lost are reinstated; competition continues", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 0, 1)],
      picks: [pick("p1", "e1", "t1", "f1"), pick("p2", "e2", "t1", "f1")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(outcome.reinstatedEntrantIds.sort()).toEqual(["e1", "e2"]);
    expect(outcome.eliminations).toEqual([]);
    expect(outcome.winnerEntrantIds).toEqual([]);
    expect(outcome.competitionComplete).toBe(false);
  });

  it("dead heat does NOT reinstate no-picks; a sole reinstated entrant wins immediately", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }, { id: "e3" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 0, 1)],
      picks: [pick("p1", "e1", "t1", "f1")], // e2, e3 didn't pick
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(outcome.reinstatedEntrantIds).toEqual(["e1"]);
    expect(outcome.eliminations).toEqual(
      expect.arrayContaining([
        { entrantId: "e2", reason: "NO_PICK" },
        { entrantId: "e3", reason: "NO_PICK" },
      ]),
    );
    expect(outcome.winnerEntrantIds).toEqual(["e1"]);
    expect(outcome.competitionComplete).toBe(true);
  });

  it("total collapse (everyone no-picked): joint winners among entrants alive entering the round", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 1, 0)],
      picks: [],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(outcome.winnerEntrantIds.sort()).toEqual(["e1", "e2"]);
    expect(outcome.eliminations).toEqual([]);
    expect(outcome.competitionComplete).toBe(true);
  });

  it("final gameweek with multiple survivors: joint winners (season-end backstop)", () => {
    const outcome = resolveRound(base({
      isFinalGameweek: true,
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 2, 0), fixture("f2", "t3", "t4", "FINISHED", 3, 1)],
      picks: [pick("p1", "e1", "t1", "f1"), pick("p2", "e2", "t3", "f2")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(outcome.winnerEntrantIds.sort()).toEqual(["e1", "e2"]);
    expect(outcome.competitionComplete).toBe(true);
  });

  it("a pick whose fixture is missing from the round's fixture set is VOID", () => {
    // Feed moved the fixture to another gameweek after submission.
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f2", "t3", "t4", "FINISHED", 1, 0)],
      picks: [pick("p1", "e1", "t1", "f-gone"), pick("p2", "e2", "t3", "f2")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(resultOf(outcome, "p1")).toBe("VOID");
  });

  it("away wins count too", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 0, 3)],
      picks: [pick("p1", "e1", "t2", "f1"), pick("p2", "e2", "t1", "f1")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(resultOf(outcome, "p1")).toBe("WIN");
    expect(resultOf(outcome, "p2")).toBe("LOSS");
  });

  // ── Power cards ────────────────────────────────────────────────────

  it("abstain: entrant survives without a pick and is not reinstated", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      abstainerIds: ["e1"],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 0, 1)],
      picks: [pick("p2", "e2", "t1", "f1")], // e2 backed t1, which lost
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(outcome.eliminations).toEqual([{ entrantId: "e2", reason: "LOST" }]);
    expect(outcome.reinstatedEntrantIds).toEqual([]);
    expect(outcome.winnerEntrantIds).toEqual(["e1"]); // sole survivor
    expect(outcome.competitionComplete).toBe(true);
  });

  it("double chance: survives if either leg wins", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 2, 0), fixture("f2", "t3", "t4", "FINISHED", 0, 1)],
      // e1 plays two legs: t1 (win) and t3 (loss). e2 backs t2 (loss).
      picks: [pick("p1a", "e1", "t1", "f1"), pick("p1b", "e1", "t3", "f2"), pick("p2", "e2", "t2", "f1")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(resultOf(outcome, "p1a")).toBe("WIN");
    expect(resultOf(outcome, "p1b")).toBe("LOSS");
    expect(outcome.eliminations).toEqual([{ entrantId: "e2", reason: "LOST" }]);
    expect(outcome.winnerEntrantIds).toEqual(["e1"]);
  });

  it("double chance: both legs lose → picked-and-lost (reinstated in a dead heat)", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }],
      fixtures: [fixture("f1", "t1", "t2", "FINISHED", 0, 1), fixture("f2", "t3", "t4", "FINISHED", 0, 1)],
      picks: [pick("p1a", "e1", "t1", "f1"), pick("p1b", "e1", "t3", "f2")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(outcome.reinstatedEntrantIds).toEqual(["e1"]);
    expect(outcome.eliminations).toEqual([]);
  });

  it("double chance: a single VOID leg is enough to survive", () => {
    const outcome = resolveRound(base({
      aliveEntrants: [{ id: "e1" }, { id: "e2" }],
      fixtures: [
        fixture("f1", "t1", "t2", "FINISHED", 0, 1), // e1 leg t1 loses
        fixture("fp", "t3", "t4", "POSTPONED"), // e1 leg t3 voids
        fixture("f2", "t5", "t6", "FINISHED", 1, 0), // e2 t5 wins
      ],
      picks: [pick("p1a", "e1", "t1", "f1"), pick("p1b", "e1", "t3", "fp"), pick("p2", "e2", "t5", "f2")],
    }));
    if (!outcome.ready) throw new Error("not ready");
    expect(resultOf(outcome, "p1b")).toBe("VOID");
    expect(outcome.eliminations).toEqual([]);
  });
});
