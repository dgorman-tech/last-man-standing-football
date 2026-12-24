// Everything the league screen shows, worked out on the server. Two things must
// never reach the browser early: other people's picks before the deadline, and
// results this player hasn't asked to see yet.
import type { PrismaClient } from "@/generated/prisma/client";
import { entrantName } from "@/lib/entrantName";
import { decidingPick, roundVerdict, type Verdict } from "@/server/results/roundVerdict";

export type TeamChip = { name: string; shortName: string; crestUrl: string | null };
export type RunWeek = { week: number; teams: TeamChip[]; note: string; out: boolean };
export type Person = {
  id: string;
  name: string;
  isYou: boolean;
  state: "in" | "out" | "won";
  shirt: TeamChip | null;
  line: string;
  run: RunWeek[];
};
export type RevealMatch = {
  id: string;
  home: TeamChip;
  away: TeamChip;
  /** Null when the match was called off. */
  score: string | null;
  yours: boolean;
  people: { id: string; through: boolean }[];
};
export type Reveal = { week: number; matches: RevealMatch[]; noPick: string[]; everyoneBack: boolean };

export type Phase =
  | "joining" // before the first deadline
  | "open" // picks open
  | "locked" // deadline passed, matches on
  | "results" // settled, but this player hasn't watched yet
  | "past" // looking back
  | "waiting" // settled, next week not up yet
  | "done";

export type LeagueView = {
  phase: Phase;
  /** Last week whose results are on show; 0 before any. */
  settled: number;
  /** The week being picked, played or revealed next. */
  week: number | null;
  locksAt: Date | null;
  people: Person[];
  standing: number;
  you: { pick: TeamChip[]; satOut: boolean; verdict: { title: string; detail: string } | null; match: string | null };
  /** Settled weeks this player can look back on. */
  weeks: number[];
  reveal: Reveal | null;
};

const list = (names: string[]) => names.join(" or ");
const weeksText = (n: number) => (n === 1 ? "1 week" : `${n} weeks`);

type PickRow = {
  teamId: string;
  result: string;
  team: TeamChip;
  fixture: { id: string; kickoffUtc: Date; homeTeamId: string; homeScore: number | null; awayScore: number | null; homeTeam: TeamChip; awayTeam: TeamChip };
};

/** "Arsenal drew 1-1 with Everton" */
function resultText(p: PickRow): string {
  const { fixture: f } = p;
  const home = f.homeTeamId === p.teamId;
  const opponent = (home ? f.awayTeam : f.homeTeam).name;
  if (p.result === "VOID") return `${p.team.name}'s match was called off`;
  const verb = p.result === "WIN" ? "beat" : p.result === "LOSS" ? "lost to" : "drew with";
  const score = f.homeScore == null || f.awayScore == null ? "" : home ? ` ${f.homeScore}-${f.awayScore}` : ` ${f.awayScore}-${f.homeScore}`;
  return `${p.team.name} ${verb} ${opponent}${score}`;
}

export async function leagueView(
  db: PrismaClient,
  args: { competitionId: string; entrantId: string; seen: number; show?: number; lookBack?: number; now?: Date },
): Promise<LeagueView> {
  const now = args.now ?? new Date();
  const chip = { select: { name: true, shortName: true, crestUrl: true } };
  const [competition, rounds, entrants, plays] = await Promise.all([
    db.competition.findUniqueOrThrow({ where: { id: args.competitionId }, select: { status: true } }),
    db.round.findMany({
      where: { competitionId: args.competitionId },
      orderBy: { roundNumber: "asc" },
      select: {
        id: true, roundNumber: true, status: true, picksLockAt: true,
        picks: {
          orderBy: { submittedAt: "asc" },
          select: {
            entrantId: true, teamId: true, result: true, team: chip,
            fixture: { select: { id: true, kickoffUtc: true, homeTeamId: true, homeScore: true, awayScore: true, homeTeam: chip, awayTeam: chip } },
          },
        },
      },
    }),
    db.entrant.findMany({
      where: { competitionId: args.competitionId },
      orderBy: { joinedAt: "asc" },
      select: {
        id: true, status: true, displayName: true, eliminationReason: true,
        eliminatedInRound: { select: { roundNumber: true } },
        user: { select: { name: true, email: true, deletedAt: true } },
      },
    }),
    db.cardPlay.findMany({ where: { competitionId: args.competitionId, cardType: "ABSTAIN" }, select: { roundId: true, entrantId: true } }),
  ]);

  const last = rounds.filter((r) => r.status === "RESOLVED").at(-1)?.roundNumber ?? 0;
  const resolved = (n?: number) => (n != null && n >= 1 && n <= last ? n : undefined);
  const show = resolved(args.show);
  const lookBack = args.lookBack != null && args.lookBack <= args.seen ? resolved(args.lookBack) : undefined;
  const hidden = show == null && lookBack == null && last > args.seen;
  const settled = show ?? lookBack ?? (hidden ? last - 1 : last);
  const complete = competition.status === "COMPLETE" && settled === last && last > 0;
  const next = rounds.find((r) => r.roundNumber === settled + 1);
  const started = next != null && (next.status !== "OPEN" || next.picksLockAt <= now);
  const lookingBack = settled < last && !hidden;
  const phase: Phase = hidden ? "results" : complete ? "done" : lookingBack ? "past" : !next ? "waiting"
    : started ? "locked" : settled === 0 ? "joining" : "open";

  const sat = new Set(plays.map((p) => `${p.roundId}:${p.entrantId}`));
  const reveal: Reveal | null = show == null ? null : { week: show, matches: [], noPick: [], everyoneBack: false };
  const matches = new Map<string, RevealMatch & { at: number }>();
  let mine: { verdict: Verdict; pick: PickRow | null; outInRound: number | null } | null = null;

  const people = entrants.map((e): Person => {
    const isYou = e.id === args.entrantId;
    const outInRound = e.eliminatedInRound?.roundNumber ?? null;
    const out = outInRound != null && outInRound <= settled;
    const won = complete && e.status === "WINNER";
    const run: RunWeek[] = [];
    let latest: PickRow | null = null;

    for (const r of rounds) {
      if (r.roundNumber > settled) break;
      const picks = r.picks.filter((p) => p.entrantId === e.id);
      const satOut = sat.has(`${r.id}:${e.id}`);
      const verdict = roundVerdict(
        { status: e.status, outInRound, eliminationReason: e.eliminationReason },
        { number: r.roundNumber, isFinal: complete && r.roundNumber === last },
        picks.map((p) => p.result),
        satOut,
      );
      const pick = decidingPick(picks);
      if (r.roundNumber === settled) {
        latest = pick;
        if (isYou) mine = { verdict, pick, outInRound };
      }
      if (verdict === "already_out" || verdict === "not_playing") continue;
      const isOut = verdict === "out_lost" || verdict === "out_no_pick";
      run.push({
        week: r.roundNumber,
        teams: picks.map((p) => p.team),
        note: verdict === "out_no_pick" ? "No pick, out" : isOut ? "Out" : satOut ? "Sat out" : `Week ${r.roundNumber}`,
        out: isOut,
      });
      if (reveal && r.roundNumber === show) {
        if (verdict === "reinstated") reveal.everyoneBack = true;
        if (verdict === "out_no_pick") reveal.noPick.push(e.id);
        else if (pick) {
          const f = pick.fixture;
          const m = matches.get(f.id) ?? {
            id: f.id, home: f.homeTeam, away: f.awayTeam, yours: false, people: [], at: f.kickoffUtc.getTime(),
            score: f.homeScore == null || f.awayScore == null || pick.result === "VOID" ? null : `${f.homeScore}-${f.awayScore}`,
          };
          m.yours ||= isYou;
          m.people.push({ id: e.id, through: !isOut && verdict !== "reinstated" });
          matches.set(f.id, m);
        }
      }
    }

    // The week after the last one on show. Other people's picks stay hidden
    // until its deadline, and its result until this player has watched it.
    const nextPicks = next ? next.picks.filter((p) => p.entrantId === e.id).map((p) => p.team) : [];
    const nextSat = next ? sat.has(`${next.id}:${e.id}`) : false;
    const canSeeNext = started || isYou;
    let line: string;
    if (won) line = "Last one standing";
    else if (out) {
      const outRound = rounds.find((r) => r.roundNumber === outInRound);
      const outPick = decidingPick(outRound?.picks.filter((p) => p.entrantId === e.id) ?? []);
      line = `Week ${outInRound}. ${e.eliminationReason === "NO_PICK" || !outPick ? "No pick before the deadline" : resultText(outPick)}`;
    } else if (!next || lookingBack || show != null) line = latest ? resultText(latest) : `Through week ${settled}`;
    else if (nextSat && canSeeNext) line = `Week ${next.roundNumber}: sitting this one out`;
    else if (nextPicks.length > 0 && canSeeNext) line = `Week ${next.roundNumber}: ${list(nextPicks.map((t) => t.name))}`;
    else if (started) line = `Week ${next.roundNumber}: no pick`;
    else if (isYou) line = "You haven't picked yet";
    else line = nextPicks.length > 0 || nextSat ? "Pick is in" : "No pick yet";

    const shirt = out && show !== outInRound ? null
      : show != null || !next || lookingBack ? ((latest as PickRow | null)?.team ?? null)
      // Between weeks everyone's shirt is blank until picks lock. Last week's crest
      // beside "Pick is in" would look like this week's pick.
      : canSeeNext ? (nextPicks[0] ?? null) : null;
    return { id: e.id, name: entrantName(e), isYou, state: won ? "won" : out ? "out" : "in", shirt, line, run };
  });

  if (reveal) {
    // Kick-off order, with this player's own match saved for last.
    reveal.matches = [...matches.values()]
      .sort((a, b) => Number(a.yours) - Number(b.yours) || a.at - b.at)
      .map((m) => ({ id: m.id, home: m.home, away: m.away, score: m.score, yours: m.yours, people: m.people }));
  }

  const myNext = next?.picks.filter((p) => p.entrantId === args.entrantId) ?? [];
  const myFixture = myNext[0]?.fixture;
  return {
    phase,
    settled,
    week: next?.roundNumber ?? null,
    locksAt: next?.picksLockAt ?? null,
    people,
    standing: people.filter((p) => p.state !== "out").length,
    you: {
      pick: myNext.map((p) => p.team),
      satOut: next ? sat.has(`${next.id}:${args.entrantId}`) : false,
      verdict: hidden || !mine ? null : verdictText(mine, settled),
      match: myFixture ? `${myFixture.homeTeam.name} v ${myFixture.awayTeam.name}` : null,
    },
    weeks: rounds.filter((r) => r.roundNumber <= Math.max(args.seen, show ?? 0) && r.roundNumber <= last).map((r) => r.roundNumber),
    reveal,
  };
}

function verdictText(
  m: { verdict: Verdict; pick: PickRow | null; outInRound: number | null }, week: number,
): { title: string; detail: string } {
  const result = m.pick ? `${resultText(m.pick)}.` : "";
  switch (m.verdict) {
    case "already_out": return { title: "You're out.", detail: `You went out in week ${m.outInRound}. You can still watch the rest of them sweat.` };
    case "not_playing": return { title: "Not in this one.", detail: "You weren't playing that week." };
    case "out_no_pick": return { title: "You're out.", detail: "No pick went in before the deadline." };
    case "out_lost": return { title: "You're out.", detail: `${result}${week > 1 ? ` ${weeksText(week - 1)} standing before that.` : ""}` };
    case "won": return { title: "You're the last one standing.", detail: result };
    case "sat_out": return { title: "You're through.", detail: "You sat this one out." };
    case "reinstated": return { title: "You're back in.", detail: `${result} But everyone went out, so you all play on.` };
    default: return { title: "You're through.", detail: result };
  }
}
