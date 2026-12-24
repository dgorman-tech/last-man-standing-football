// Feed-agnostic shapes. Competitions and picks never see these — the sync
// job translates them into our own Team/Gameweek/Fixture rows.

export type FeedFixtureStatus =
  | "SCHEDULED" | "TIMED" | "IN_PLAY" | "PAUSED"
  | "FINISHED" | "POSTPONED" | "SUSPENDED" | "CANCELLED";

export type FeedTeam = {
  feedTeamRef: number;
  name: string;
  shortName: string;
  crestUrl: string | null;
};

export type FeedFixture = {
  feedMatchRef: number;
  matchday: number; // 1..38
  kickoffUtc: string; // ISO 8601
  homeTeamRef: number;
  awayTeamRef: number;
  status: FeedFixtureStatus;
  homeScore: number | null;
  awayScore: number | null;
};

export type FeedSeason = {
  season: string;
  teams: FeedTeam[];
  fixtures: FeedFixture[];
};

export interface FixtureProvider {
  fetchSeason(): Promise<FeedSeason>;
}
