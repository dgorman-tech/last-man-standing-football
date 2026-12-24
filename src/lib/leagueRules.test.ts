import { describe, expect, it } from "vitest";
import { effectiveCards, isTraditional, rulesFor, TRADITIONAL } from "./leagueRules";
import { createCompetitionSchema } from "./validation";

describe("rulesFor", () => {
  it("traditional: each team once, no extras", () => {
    const text = rulesFor(TRADITIONAL).join(" ");
    expect(text).toContain("only use each team once");
    expect(text).not.toContain("each. ");
    expect(isTraditional(TRADITIONAL)).toBe(true);
  });
  it("reuse on: says so, and never mentions One more go", () => {
    const rules = { allowTeamReuse: true, cards: [{ cardType: "WILDCARD" as const, walletCount: 1 }, { cardType: "ABSTAIN" as const, walletCount: 2 }] };
    const text = rulesFor(rules).join(" ");
    expect(text).toContain("as often as you like");
    expect(text).not.toContain("One more go");
    expect(text).toContain("Sit one out, twice each");
    expect(effectiveCards(rules)).toHaveLength(1);
  });
  it("mentions the few-players cutoff only when there are extras", () => {
    expect(rulesFor({ allowTeamReuse: false, cards: [], cardsDisabledBelowEntrants: 4 }).join(" ")).not.toContain("fewer than");
    expect(rulesFor({ allowTeamReuse: false, cards: [{ cardType: "ABSTAIN", walletCount: 1 }], cardsDisabledBelowEntrants: 4 }).join(" ")).toContain("fewer than 4");
  });
});

describe("createCompetitionSchema", () => {
  const base = { name: "The Red Lion", startGameweekNumber: "5" };
  it("needs only a name and a week, and is traditional by default", () => {
    expect(createCompetitionSchema.parse(base)).toMatchObject({ allowTeamReuse: false, extras: [], cause: null, occasion: null });
  });
  it.each(["£10 each", "10 quid a head", "$5", "5 euros in"])("refuses an amount in what it's for: %s", (cause) => {
    expect(createCompetitionSchema.safeParse({ ...base, cause }).success).toBe(false);
  });
  it("allows ordinary text with numbers", () => {
    expect(createCompetitionSchema.parse({ ...base, cause: "New kit for the under-10s" }).cause).toBe("New kit for the under-10s");
  });
});
