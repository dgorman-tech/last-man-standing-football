"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { markSeenAction } from "@/app/actions";
import { nameList } from "@/lib/nudge";
import { winnerHeadline } from "@/lib/winnerHeadline";
import type { LeagueView, Person, RevealMatch, TeamChip } from "@/server/league/leagueView";
import { Crest } from "@/components/table/Crest";
import { Deadline } from "@/components/table/Deadline";
import { Man, Marks } from "@/components/table/Man";
import { MessageButton } from "@/components/table/MessageSheet";

type View = Omit<LeagueView, "locksAt"> & { locksAt: string | null };
type Props = {
  id: string; name: string; cause: string | null; isOrganiser: boolean; share: string | null; view: View; children: React.ReactNode;
};

const MAX_MEN = 30;
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/** You first in the queue for a place on the table, then whoever is still up. */
function onTable(all: Person[], fallen: ReadonlySet<string>): Person[] {
  if (all.length <= MAX_MEN) return all;
  const rank = (p: Person) => (p.isYou ? 0 : p.state !== "out" || fallen.has(p.id) ? 1 : 2);
  const chosen = new Set([...all].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_MEN).map((p) => p.id));
  return all.filter((p) => chosen.has(p.id));
}

type Stage = { at: number; scored: boolean; done: boolean };

/** Plays the week back one match at a time, then hands over to the finished page. */
function useReveal(id: string, reveal: View["reveal"]) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ at: -1, scored: false, done: reveal == null });
  const leaving = useRef(false);

  const finish = useCallback(async () => {
    if (!reveal || leaving.current) return;
    leaving.current = true;
    setStage({ at: reveal.matches.length, scored: true, done: true });
    await markSeenAction(id, reveal.week).catch(() => {});
    router.replace(`/c/${id}`, { scroll: false });
  }, [id, reveal, router]);

  useEffect(() => {
    if (!reveal) return;
    let live = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      await wait(400);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (const [at, m] of reveal.matches.entries()) {
          if (!live || leaving.current) return;
          setStage({ at, scored: false, done: false });
          await wait(m.yours ? 1700 : 700);
          if (!live || leaving.current) return;
          setStage({ at, scored: true, done: false });
          await wait(m.yours ? 1800 : m.people.some((p) => !p.through) ? 1400 : 1000);
        }
        if (reveal.noPick.length > 0 && live && !leaving.current) {
          setStage({ at: reveal.matches.length, scored: true, done: false });
          await wait(1800);
        }
      }
      if (live) await finish();
    })();
    return () => { live = false; };
  }, [reveal, finish]);

  return { stage, finish };
}

function Score({ m, stage }: { m: RevealMatch; stage: Stage }) {
  return (
    <span className="score plate">
      <Crest team={m.home} />
      {stage.scored
        ? m.score ? `${m.home.name} ${m.score} ${m.away.name}` : `${m.home.name} v ${m.away.name} was called off`
        : `${m.yours ? "Now yours. " : ""}${m.home.name} v ${m.away.name}`}
      <Crest team={m.away} />
    </span>
  );
}

export function LeagueTable({ id, name, cause, isOrganiser, share, view, children }: Props) {
  const { reveal, phase } = view;
  const { stage, finish } = useReveal(id, reveal);
  const playing = reveal != null && !stage.done;

  // Who has already come down, at this point in the playback.
  const settledIds = new Map<string, boolean>();
  if (reveal) {
    reveal.matches.forEach((m, i) => {
      if (i < stage.at || (i === stage.at && stage.scored)) m.people.forEach((p) => settledIds.set(p.id, p.through));
    });
    if (stage.at >= reveal.matches.length) reveal.noPick.forEach((p) => settledIds.set(p, false));
  }
  const inPlay = new Set(playing ? (reveal.matches[stage.at]?.people.map((p) => p.id) ?? reveal.noPick) : []);
  const fallsThisWeek = new Set(reveal ? [...reveal.matches.flatMap((m) => m.people.filter((p) => !p.through).map((p) => p.id)), ...reveal.noPick] : []);
  const isDown = (p: Person) => (playing && fallsThisWeek.has(p.id) ? settledIds.get(p.id) === false : p.state === "out");

  // Keep up with the match being played when the table is taller than the screen.
  const table = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (playing && stage.at >= 0) table.current?.querySelector(".man.on")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [playing, stage.at]);

  const men = onTable(view.people, fallsThisWeek);
  const up = view.people.filter((p) => !isDown(p));
  const down = view.people.filter(isDown);
  const winners = view.people.filter((p) => p.state === "won");
  const you = view.people.find((p) => p.isYou);
  const current = playing ? reveal.matches[stage.at] : undefined;

  const heading = playing ? `${up.length} still standing`
    : phase === "done" ? winnerHeadline(winners.map((w) => w.name))
    : phase === "joining" ? `${people(view.people.length)} in`
    : phase === "results" ? `${view.standing} started week ${view.week}`
    : phase === "past" ? `After week ${view.settled}`
    : `${view.standing} still standing`;

  return (
    <div className="cols">
      <section className="field on-field">
        <div className="wrap">
          <div className="phead">
            <p>{name}{cause ? `. ${cause}` : ""}</p>
            <h1>{heading}</h1>
          </div>
          {phase === "done" && !playing && winners.length > 0 ? (
            <Champions winners={winners} />
          ) : (
            <div ref={table} className={`men ${inPlay.size > 0 ? "focus" : ""}`} aria-hidden="true">
              <Marks />
              {men.map((p) => (
                <Man key={p.id} name={p.name} isYou={p.isYou} pose={isDown(p) ? "out" : "up"}
                  team={playing || !isDown(p) ? p.shirt : null}
                  motion={inPlay.has(p.id) ? `on ${settledIds.has(p.id) ? (settledIds.get(p.id) ? "hop" : "fall") : ""}` : undefined} />
              ))}
              {phase === "joining" ? Array.from({ length: Math.max(0, 12 - men.length) }, (_, i) => <Man key={i} name="" pose="empty" />) : null}
            </div>
          )}
          {view.people.length > men.length && phase !== "done" ? <p>and {view.people.length - men.length} more, all on the list</p> : null}

          <div className="foot-bar">
          <div className="tick" role="status">
            {current ? <Score m={current} stage={stage} />
              : playing && stage.at >= reveal.matches.length && reveal.noPick.length > 0
                ? `No pick from ${nameList(view.people.filter((p) => reveal.noPick.includes(p.id)).map((p) => p.name))}.`
              : playing ? `Week ${reveal.week} results`
              : <Status view={view} />}
          </div>
          <div className="act row">
            {playing
              ? <button type="button" className="btn alt" onClick={finish}>Skip to the end</button>
              : <Actions id={id} view={view} isOrganiser={isOrganiser} share={share} out={you?.state === "out"} />}
          </div>
          </div>
        </div>
      </section>

      <section className="wrap list plate">
        <h2>{phase === "joining" ? "Who's in" : phase === "results" || phase === "locked" ? `Week ${view.week} picks` : phase === "done" ? "Everyone's run" : "Standing"}</h2>
        {up.map((p) => <PersonRow key={p.id} person={p} playing={playing} settled={settledIds.get(p.id)} />)}
        {down.length > 0 ? (
          <>
            <h2 className="gap">Out</h2>
            {down.map((p) => <PersonRow key={p.id} person={p} playing={false} />)}
          </>
        ) : null}
        {view.weeks.length > 0 && !playing ? (
          <nav className="gap" aria-label="Look back">
            <h3>Look back at a week</h3>
            <div className="years">
              {phase === "past" ? <Link className="all" href={`/c/${id}`}>Back to now</Link> : null}
              {view.weeks.map((w) => (
                <Link key={w} href={`/c/${id}?round=${w}`} aria-label={`Week ${w}`} aria-current={phase === "past" && w === view.settled ? "page" : undefined}>{w}</Link>
              ))}
            </div>
            {phase !== "past" ? <p><Link className="lk" href={`/c/${id}?show=${view.settled}`}>Watch week {view.settled} again</Link></p> : null}
          </nav>
        ) : null}
        {children}
      </section>
    </div>
  );
}

function Champions({ winners }: { winners: Person[] }) {
  const shown = winners.slice(0, 3);
  return (
    <div className="champ" aria-hidden="true">
      <i className="rod" />
      {shown.length === 1 ? <Man pose="out" /> : null}
      {shown.map((w) => <Man key={w.id} pose="won" isYou={w.isYou} team={w.shirt} />)}
      {shown.length === 1 ? <Man pose="out" /> : null}
    </div>
  );
}

function Status({ view }: { view: View }) {
  const { you, phase } = view;
  const pickedNames = you.pick.map((t) => t.name).join(" or ");
  const deadline = view.locksAt ? <Deadline iso={view.locksAt} /> : null;
  if (phase === "joining") {
    return <p>{pickedNames ? `You've picked ${pickedNames}. Change it any time before ` : you.satOut ? "You're sitting this week out. Picks lock " : "Picks lock "}{deadline}.</p>;
  }
  if (phase === "results") return <p>Week {view.week} results are in.</p>;
  if (phase === "locked") {
    return (
      <p>
        <span className="big verdict">{pickedNames ? `You've got ${pickedNames}.` : "Picks are locked."}</span>
        {you.match ? `${you.match}. ` : ""}Results land here once the last match is done.
      </p>
    );
  }
  const verdict = you.verdict && phase !== "done" ? <><span className="big verdict">{you.verdict.title}</span>{you.verdict.detail}</> : null;
  if (phase === "done") return <p>{view.settled} {view.settled === 1 ? "week" : "weeks"}, {people(view.people.length)}.{you.verdict ? ` ${you.verdict.detail}` : ""}</p>;
  if (phase === "open" && !you.verdict?.title.startsWith("You're out")) {
    return (
      <p>
        {verdict}
        {pickedNames ? ` For week ${view.week} you've picked ${pickedNames}. Change it any time before ` : you.satOut ? ` You're sitting out week ${view.week}, which locks ` : ` Week ${view.week} locks `}
        {deadline}.
      </p>
    );
  }
  return <p>{verdict}{phase === "waiting" ? " The next week isn't up yet." : ""}</p>;
}

function Actions({ id, view, isOrganiser, share, out }: { id: string; view: View; isOrganiser: boolean; share: string | null; out: boolean }) {
  const { phase } = view;
  const hasPick = view.you.pick.length > 0 || view.you.satOut;
  const shareButton = share ? <MessageButton label={phase === "done" ? "Tell everyone" : `Share week ${view.settled}`} title="Share it" message={share} quiet={phase !== "done"} /> : null;
  const invite = (quiet: boolean) => <Link className={`btn ${quiet ? "alt" : ""}`} href={`/c/${id}/invite`}>Invite people</Link>;

  if (phase === "results") return <Link className="btn" href={`/c/${id}?show=${view.week}`}>Show me week {view.week}</Link>;
  if (phase === "joining") {
    return (
      <>
        <Link className={`btn ${hasPick ? "alt" : ""}`} href={`/c/${id}/pick`}>{hasPick ? "Change your pick" : "Pick your team"}</Link>
        {isOrganiser ? invite(!hasPick) : invite(true)}
      </>
    );
  }
  if (phase === "done") return <>{shareButton}<Link className="btn alt" href="/competitions/new">Go again</Link></>;
  if (phase === "past") return <Link className="btn" href={`/c/${id}`}>Back to now</Link>;
  if (phase === "open" && !out) {
    return (
      <>
        <Link className={`btn ${hasPick ? "alt" : ""}`} href={`/c/${id}/pick`}>{hasPick ? "Change your pick" : `Pick for week ${view.week}`}</Link>
        {shareButton}
      </>
    );
  }
  return <>{shareButton}{out ? <Link className="btn alt" href="/competitions/new">Start your own</Link> : null}</>;
}

function PersonRow({ person: p, playing, settled }: { person: Person; playing: boolean; settled?: boolean }) {
  // During playback the list keeps pace with the table instead of giving it away.
  const waiting = playing && settled == null;
  const lead: TeamChip | null = p.shirt ?? (p.state === "out" ? p.run.at(-1)?.teams[0] ?? null : null);
  const inner = (
    <>
      {lead ? <Crest team={lead} /> : <span className="none" aria-hidden="true">?</span>}
      <span className={`who ${p.isYou ? "me" : ""}`}>
        <b>{p.name}</b>
        <small>{waiting ? (p.shirt?.name ?? "Waiting") : p.line}</small>
      </span>
    </>
  );
  if (p.run.length === 0 || waiting) return <div className="pl"><div className="s">{inner}</div></div>;
  return (
    <details className="pl">
      <summary>{inner}<svg className="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 6 5-6" /></svg></summary>
      <div className="run">
        {p.run.map((w) => (
          <div key={w.week} className={`wk ${w.out ? "x" : ""}`}>
            {w.teams.length > 0 ? w.teams.map((t) => <Crest key={t.shortName} team={t} alt={t.name} />) : <span className="none" aria-hidden="true">{w.out ? "?" : "–"}</span>}
            {w.note}
          </div>
        ))}
      </div>
    </details>
  );
}
