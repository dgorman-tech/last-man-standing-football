// football-data.org fixtures adapter (free tier). One request fetches the
// whole PL season: fixtures, kickoffs, statuses, scores — and we derive the
// team list from the matches (no second call).
// Docs: https://docs.football-data.org/general/v4/match.html
import type { FeedFixture, FeedFixtureStatus, FeedSeason, FeedTeam, FixtureProvider } from "./provider";
import { CURRENT_SEASON, FD_SEASON_PARAM } from "@/lib/season";

const BASE_URL = "https://api.football-data.org/v4";
const COMPETITION_CODE = "PL";

type RawTeam = { id: number; name: string; shortName: string | null; tla: string | null; crest: string | null };
type RawMatch = {
  id: number;
  utcDate: string;
  status: string;
  matchday: number | null;
  homeTeam: RawTeam;
  awayTeam: RawTeam;
  score: { fullTime: { home: number | null; away: number | null } };
};

// AWARDED = result given without play (e.g. forfeit) — a final result for us.
// Anything unrecognised degrades to SCHEDULED: the fixture stays unsettled,
// so no round resolves on data we don't understand.
const STATUS_MAP: Record<string, FeedFixtureStatus> = {
  SCHEDULED: "SCHEDULED",
  TIMED: "TIMED",
  IN_PLAY: "IN_PLAY",
  PAUSED: "PAUSED",
  FINISHED: "FINISHED",
  AWARDED: "FINISHED",
  POSTPONED: "POSTPONED",
  SUSPENDED: "SUSPENDED",
  CANCELLED: "CANCELLED",
};

export function createFootballDataProvider(apiKey: string): FixtureProvider {
  return {
    async fetchSeason(): Promise<FeedSeason> {
      const url = `${BASE_URL}/competitions/${COMPETITION_CODE}/matches?season=${FD_SEASON_PARAM}`;
      const res = await fetch(url, { headers: { "X-Auth-Token": apiKey }, cache: "no-store" });
      if (!res.ok) {
        throw new Error(`football-data.org ${res.status}`);
      }

      const data = (await res.json()) as { matches?: RawMatch[] };
      const teams = new Map<number, FeedTeam>();
      const fixtures: FeedFixture[] = [];

      for (const m of data.matches ?? []) {
        if (m.matchday == null) continue;
        for (const t of [m.homeTeam, m.awayTeam]) {
          if (!teams.has(t.id)) {
            teams.set(t.id, {
              feedTeamRef: t.id,
              name: t.name,
              shortName: t.tla ?? t.shortName ?? t.name,
              crestUrl: t.crest,
            });
          }
        }
        fixtures.push({
          feedMatchRef: m.id,
          matchday: m.matchday,
          kickoffUtc: m.utcDate,
          homeTeamRef: m.homeTeam.id,
          awayTeamRef: m.awayTeam.id,
          status: STATUS_MAP[m.status] ?? "SCHEDULED",
          homeScore: m.score.fullTime.home,
          awayScore: m.score.fullTime.away,
        });
      }

      return { season: CURRENT_SEASON, teams: [...teams.values()], fixtures };
    },
  };
}
