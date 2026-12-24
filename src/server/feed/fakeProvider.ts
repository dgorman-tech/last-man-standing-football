import type { FeedFixture, FeedFixtureStatus, FeedSeason, FixtureProvider } from "./provider";
import { CURRENT_SEASON } from "@/lib/season";

export type FakeFixtureSpec = {
  ref: number;
  gw: number;
  home: string; // team name — must appear in teamNames
  away: string;
  kickoffUtc: string;
  status?: FeedFixtureStatus;
  homeScore?: number;
  awayScore?: number;
};

// Scripted provider for tests, local dev, and E2E. Team refs are assigned
// from array order (1-based) so specs can reference teams by name.
export function createFakeProvider(teamNames: string[], fixtures: FakeFixtureSpec[]): FixtureProvider {
  const refByName = new Map(teamNames.map((name, i) => [name, i + 1]));

  const toFeedFixture = (spec: FakeFixtureSpec): FeedFixture => {
    const homeTeamRef = refByName.get(spec.home);
    const awayTeamRef = refByName.get(spec.away);
    if (!homeTeamRef || !awayTeamRef) throw new Error(`Unknown team in fixture ${spec.ref}`);
    return {
      feedMatchRef: spec.ref,
      matchday: spec.gw,
      kickoffUtc: spec.kickoffUtc,
      homeTeamRef,
      awayTeamRef,
      status: spec.status ?? "SCHEDULED",
      homeScore: spec.homeScore ?? null,
      awayScore: spec.awayScore ?? null,
    };
  };

  return {
    async fetchSeason(): Promise<FeedSeason> {
      return {
        season: CURRENT_SEASON,
        teams: teamNames.map((name, i) => ({
          feedTeamRef: i + 1,
          name,
          shortName: name.slice(0, 3).toUpperCase(),
          crestUrl: null,
        })),
        fixtures: fixtures.map(toFeedFixture),
      };
    },
  };
}
