// The rules engine. Pure: no I/O, no clock, no Prisma.
// The caller loads state and applies the outcome transactionally.

export type ResolveFixture = {
  id: string;
  status: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
};

export type ResolvePick = { id: string; entrantId: string; teamId: string; fixtureId: string };

export type ResolveInput = {
  aliveEntrants: { id: string }[]; // entrants ALIVE entering the round
  picks: ResolvePick[]; // this round's picks (one row per Double Chance leg)
  abstainerIds?: string[]; // entrants who played the Abstain card this round
  fixtures: ResolveFixture[]; // all fixtures in the round's gameweek
  isFinalGameweek: boolean; // no later gameweek with fixtures exists
};

export type PickOutcome = { pickId: string; result: "WIN" | "LOSS" | "DRAW" | "VOID" };
type PickResultValue = PickOutcome["result"];
export type Elimination = { entrantId: string; reason: "LOST" | "NO_PICK" };

export type ResolveOutcome =
  | { ready: false }
  | {
      ready: true;
      pickOutcomes: PickOutcome[];
      eliminations: Elimination[];
      reinstatedEntrantIds: string[];
      winnerEntrantIds: string[];
      competitionComplete: boolean;
    };

const SETTLED = new Set(["FINISHED", "POSTPONED", "CANCELLED"]);

export function resolveRound(input: ResolveInput): ResolveOutcome {
  if (input.fixtures.some((f) => !SETTLED.has(f.status))) return { ready: false };

  const fixturesById = new Map(input.fixtures.map((f) => [f.id, f]));

  const pickOutcomes: PickOutcome[] = input.picks.map((pick) => {
    const fixture = fixturesById.get(pick.fixtureId);
    if (!fixture || fixture.status !== "FINISHED" || fixture.homeScore == null || fixture.awayScore == null) {
      // Postponed/cancelled, or the feed moved the fixture out of this
      // gameweek entirely: void — survive, team refunded.
      return { pickId: pick.id, result: "VOID" };
    }
    if (fixture.homeScore === fixture.awayScore) return { pickId: pick.id, result: "DRAW" };
    const winnerTeamId = fixture.homeScore > fixture.awayScore ? fixture.homeTeamId : fixture.awayTeamId;
    return { pickId: pick.id, result: pick.teamId === winnerTeamId ? "WIN" : "LOSS" };
  });

  // Group leg results by entrant — Double Chance produces two legs, so an
  // entrant may have more than one. Survive if ANY leg is WIN or VOID.
  const legResultsByEntrant = new Map<string, PickResultValue[]>();
  input.picks.forEach((pick, i) => {
    const arr = legResultsByEntrant.get(pick.entrantId) ?? [];
    arr.push(pickOutcomes[i].result);
    legResultsByEntrant.set(pick.entrantId, arr);
  });
  const abstained = new Set(input.abstainerIds ?? []);
  const survivesLegs = (results: PickResultValue[]): boolean =>
    results.some((r) => r === "WIN" || r === "VOID");

  // Abstainers survive without a pick; entrants with neither a leg nor an
  // abstain are no-picks (final). Otherwise survive/lose by their legs.
  const noPickIds = input.aliveEntrants
    .filter((e) => !legResultsByEntrant.has(e.id) && !abstained.has(e.id))
    .map((e) => e.id);
  const survivorIds = input.aliveEntrants
    .filter((e) => abstained.has(e.id) || (legResultsByEntrant.has(e.id) && survivesLegs(legResultsByEntrant.get(e.id)!)))
    .map((e) => e.id);
  const lostIds = input.aliveEntrants
    .filter((e) => !abstained.has(e.id) && legResultsByEntrant.has(e.id) && !survivesLegs(legResultsByEntrant.get(e.id)!))
    .map((e) => e.id);

  // Dead heat: reinstate everyone who picked and lost. Their
  // picks stay consumed. No-pick eliminations are final and never roll over.
  const rolledOver = survivorIds.length === 0 && lostIds.length > 0;
  const finalSurvivorIds = rolledOver ? lostIds : survivorIds;
  const reinstatedEntrantIds = rolledOver ? lostIds : [];

  if (finalSurvivorIds.length === 0) {
    // Total collapse: nobody survived, nobody reinstatable (all no-picks).
    // Backstop: joint winners among entrants alive entering the round.
    return {
      ready: true,
      pickOutcomes,
      eliminations: [],
      reinstatedEntrantIds: [],
      winnerEntrantIds: input.aliveEntrants.map((e) => e.id),
      competitionComplete: true,
    };
  }

  const eliminations: Elimination[] = [
    ...noPickIds.map((entrantId) => ({ entrantId, reason: "NO_PICK" as const })),
    ...(rolledOver ? [] : lostIds.map((entrantId) => ({ entrantId, reason: "LOST" as const }))),
  ];

  const competitionComplete = finalSurvivorIds.length === 1 || input.isFinalGameweek;
  const winnerEntrantIds = competitionComplete ? finalSurvivorIds : [];

  return {
    ready: true,
    pickOutcomes,
    eliminations,
    reinstatedEntrantIds,
    winnerEntrantIds,
    competitionComplete,
  };
}
