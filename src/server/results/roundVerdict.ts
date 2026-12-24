// What happened to one player in one resolved round, derived from history
// rather than from where they are today. Shared by the results page and
// lifetime stats so the two can never disagree.

export type Verdict =
  | "already_out" // went out in an earlier round
  | "out_lost"
  | "out_no_pick"
  | "won" // the league ended here and they won it
  | "sat_out" // played Abstain
  | "won_match"
  | "match_off" // their match was called off, so they stayed in
  | "reinstated" // picked and lost, but so did everyone else
  | "not_playing"; // no trace of them in this round

export type VerdictEntrant = {
  status: "ALIVE" | "ELIMINATED" | "WINNER";
  /** Round number they went out in, or null if they never did. */
  outInRound: number | null;
  eliminationReason: "LOST" | "NO_PICK" | null;
};

export type VerdictRound = { number: number; isFinal: boolean };

export function roundVerdict(
  entrant: VerdictEntrant,
  round: VerdictRound,
  results: readonly string[], // this round's pick results; two for Double Chance
  abstained: boolean,
): Verdict {
  if (entrant.outInRound != null && entrant.outInRound < round.number) return "already_out";
  if (entrant.outInRound === round.number) return entrant.eliminationReason === "NO_PICK" ? "out_no_pick" : "out_lost";
  if (round.isFinal && entrant.status === "WINNER") return "won";
  if (abstained) return "sat_out";
  if (results.includes("WIN")) return "won_match";
  if (results.includes("VOID")) return "match_off";
  return results.length > 0 ? "reinstated" : "not_playing";
}

/** Players still in once the given round had been settled. */
export function standingAfter(entrants: readonly { outInRound: number | null }[], roundNumber: number): number {
  return entrants.filter((e) => e.outInRound == null || e.outInRound > roundNumber).length;
}

/** The pick that decided the round: the leg that saved them, else the first. */
export function decidingPick<T extends { result: string }>(picks: readonly T[]): T | null {
  return picks.find((p) => p.result === "WIN") ?? picks.find((p) => p.result === "VOID") ?? picks[0] ?? null;
}
