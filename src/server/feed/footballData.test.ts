import { describe, it, expect, vi, afterEach } from "vitest";
import { createFootballDataProvider } from "./footballData";

const rawMatch = (over: Record<string, unknown> = {}) => ({
  id: 501,
  utcDate: "2026-08-15T14:00:00Z",
  status: "TIMED",
  matchday: 1,
  homeTeam: { id: 57, name: "Arsenal FC", shortName: "Arsenal", tla: "ARS", crest: "https://x/ars.png" },
  awayTeam: { id: 61, name: "Chelsea FC", shortName: "Chelsea", tla: "CHE", crest: "https://x/che.png" },
  score: { fullTime: { home: null, away: null } },
  ...over,
});

function stubFetch(matches: unknown[]) {
  const fn = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ matches }),
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("createFootballDataProvider", () => {
  it("maps matches to feed fixtures and derives the team list", async () => {
    stubFetch([rawMatch()]);
    const season = await createFootballDataProvider("key").fetchSeason();
    expect(season.teams).toHaveLength(2);
    expect(season.teams[0]).toEqual({ feedTeamRef: 57, name: "Arsenal FC", shortName: "ARS", crestUrl: "https://x/ars.png" });
    expect(season.fixtures[0]).toMatchObject({ feedMatchRef: 501, matchday: 1, homeTeamRef: 57, awayTeamRef: 61, status: "TIMED" });
  });

  it("maps AWARDED to FINISHED and unknown statuses to SCHEDULED", async () => {
    stubFetch([
      rawMatch({ id: 1, status: "AWARDED", score: { fullTime: { home: 3, away: 0 } } }),
      rawMatch({ id: 2, status: "SOMETHING_NEW" }),
    ]);
    const season = await createFootballDataProvider("key").fetchSeason();
    expect(season.fixtures[0].status).toBe("FINISHED");
    expect(season.fixtures[0].homeScore).toBe(3);
    expect(season.fixtures[1].status).toBe("SCHEDULED");
  });

  it("skips matches with a null matchday", async () => {
    stubFetch([rawMatch({ matchday: null })]);
    const season = await createFootballDataProvider("key").fetchSeason();
    expect(season.fixtures).toHaveLength(0);
  });

  it("throws with status only on a non-OK response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429, text: async () => "rate limited" }));
    await expect(createFootballDataProvider("key").fetchSeason()).rejects.toThrow(/^football-data.org 429$/);
  });
});
