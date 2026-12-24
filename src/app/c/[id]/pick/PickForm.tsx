"use client";

import { useActionState, useRef, useState } from "react";
import { submitPickAction } from "@/app/actions";
import { EXTRAS, type ExtraKey } from "@/lib/leagueRules";
import type { PickTeam } from "@/server/picks/eligibility";
import { Crest } from "@/components/table/Crest";
import { Deadline } from "@/components/table/Deadline";
import { Figure } from "@/components/table/Man";

type Match = { fixtureId: string; time: string; home: PickTeam; away: PickTeam };
type Props = {
  competitionId: string;
  roundId: string;
  forEntrant: { id: string; name: string } | null;
  week: number;
  locksAt: string;
  days: { day: string; matches: Match[] }[];
  restarted: boolean;
  extras: { key: ExtraKey; left: number }[];
  current: { teams: string[]; extra: ExtraKey | null };
};

const HELP: Record<ExtraKey, string> = {
  DOUBLE_CHANCE: "Tap two teams. If either wins, you're through.",
  ABSTAIN: "No team needed. You stay in, whatever happens.",
  WILDCARD: "Tap a team you've already used.",
};

export function PickForm({ competitionId, roundId, forEntrant, week, locksAt, days, restarted, extras, current }: Props) {
  const [state, action, pending] = useActionState(submitPickAction, null);
  const [extra, setExtra] = useState<ExtraKey | null>(current.extra);
  const [chosen, setChosen] = useState<string[]>(current.teams);
  const [note, setNote] = useState("");
  const shirt = useRef<HTMLDivElement>(null);

  const teams = new Map(days.flatMap((d) => d.matches.flatMap((m) => [m.home, m.away]))
    .filter((t) => !t.playsEarlier).map((t) => [t.id, t]));
  const picked = chosen.map((c) => teams.get(c)).filter((t) => t != null);
  const need = extra === "ABSTAIN" ? 0 : extra === "DOUBLE_CHANCE" ? 2 : 1;
  const ready = picked.length === need;
  const names = picked.map((t) => t.name).join(" and ");
  const unchanged = ready && extra === current.extra && chosen.join() === current.teams.join() && (need > 0 || current.extra === "ABSTAIN");

  const blocked = (t: PickTeam) => (extra === "WILDCARD" ? t.usedInRound == null : t.usedInRound != null);

  function choose(t: PickTeam, from: HTMLElement) {
    if (extra === "ABSTAIN") return;
    if (blocked(t)) {
      setNote(extra === "WILDCARD" ? `You haven't used ${t.name} yet, so just pick them as normal.` : `You used ${t.name} in week ${t.usedInRound}.`);
      return;
    }
    setNote("");
    setChosen((now) => (need === 2 ? (now.includes(t.id) ? now.filter((x) => x !== t.id) : [...now, t.id].slice(-2)) : [t.id]));
    dress(from);
  }

  /** The crest flies from the button to the shirt. Decoration only. */
  function dress(from: HTMLElement) {
    const crest = from.querySelector(".crest");
    const target = shirt.current?.querySelector(".fig")?.getBoundingClientRect();
    if (!crest || !target || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = crest.getBoundingClientRect();
    const ghost = crest.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, { position: "fixed", left: `${start.left}px`, top: `${start.top}px`, width: `${start.width}px`, height: `${start.height}px`, zIndex: "50", padding: "0", background: "none", pointerEvents: "none" });
    document.body.append(ghost);
    const dx = target.left + target.width / 2 - start.left - start.width / 2;
    const dy = target.top + target.height * 0.41 - start.top - start.height / 2;
    ghost.animate([{ transform: "none" }, { transform: `translate(${dx}px,${dy}px) scale(${(target.width * 0.44) / start.width})` }], { duration: 340, easing: "cubic-bezier(.3,.8,.3,1)" })
      .finished.catch(() => {}).then(() => ghost.remove());
  }

  function changeExtra(next: ExtraKey | null) {
    setExtra(next);
    setNote("");
    setChosen((now) => {
      if (next === "ABSTAIN") return [];
      const ok = now.filter((id) => (next === "WILDCARD" ? teams.get(id)?.usedInRound != null : teams.get(id)?.usedInRound == null));
      return next === "DOUBLE_CHANCE" ? ok : ok.slice(0, 1);
    });
  }

  const side = (t: PickTeam, away: boolean) => {
    const used = t.usedInRound != null;
    return (
      <button type="button" className={`tm ${away ? "away" : ""}`} disabled={t.playsEarlier || pending}
        aria-pressed={!t.playsEarlier && chosen.includes(t.id)} aria-disabled={t.playsEarlier || extra === "ABSTAIN" || blocked(t) || undefined}
        onClick={(e) => choose(t, e.currentTarget)}>
        <Crest team={t} />
        <span><span className="n">{t.name}</span><small>{t.playsEarlier ? "Only first match counts" : used ? `Used week ${t.usedInRound}` : away ? "Away" : "Home"}</small></span>
      </button>
    );
  };

  const label = pending ? "Saving…" : unchanged ? `Stick with ${need === 0 ? "sitting out" : names}`
    : !ready ? (need === 2 ? (picked.length === 1 ? "Tap one more team" : "Tap two teams") : "Tap a team first")
    : need === 0 ? `Sit out week ${week}` : `Pick ${names}`;

  return (
    <form action={action}>
      <input type="hidden" name="competitionId" value={competitionId} />
      <input type="hidden" name="roundId" value={roundId} />
      {forEntrant ? <input type="hidden" name="for" value={forEntrant.id} /> : null}
      <input type="hidden" name="card" value={extra ?? ""} />
      {need > 0 ? <input type="hidden" name="teamId" value={chosen[0] ?? ""} /> : null}
      {need === 2 ? <input type="hidden" name="secondTeamId" value={chosen[1] ?? ""} /> : null}

      <div className="field wear">
        <div className="wrap">
          <div ref={shirt} className="solo man you" style={{ padding: 0, width: "auto" }} aria-hidden="true"><Figure team={picked[0]} /></div>
          <div className="say">
            <p>{forEntrant ? `Picking for ${forEntrant.name}` : `Week ${week}, locks `}{forEntrant ? null : <Deadline iso={locksAt} />}</p>
            <h1 aria-live="polite">{need === 0 ? "Sitting this one out" : names || (need === 2 ? "Tap two teams" : "Tap a team to win")}</h1>
          </div>
        </div>
      </div>

      <div className="wrap plate">
        {restarted ? <p className="note" style={{ marginTop: 16 }}>You&apos;ve used every team playing this week, so your list starts again. Pick anyone.</p> : null}
        {extras.length > 0 ? (
          <details className="more" open={current.extra != null}>
            <summary>{extra ? `Using ${EXTRAS[extra].name}` : `Use an extra (${extras.length} to choose from)`}</summary>
            <fieldset className="f" disabled={pending}>
            <legend className="sr">Which extra?</legend>
            <div className="x-opts">
              <label className="opt tall"><input type="radio" name="extra" checked={extra === null} onChange={() => changeExtra(null)} /><span>No, just one team</span></label>
              {extras.map((x) => (
                <label key={x.key} className="opt tall">
                  <input type="radio" name="extra" checked={extra === x.key} onChange={() => changeExtra(x.key)} />
                  <span>{EXTRAS[x.key].name}<em>{HELP[x.key]} {x.left} left.</em></span>
                </label>
              ))}
            </div>
            </fieldset>
          </details>
        ) : null}
        <div className="fxs">
          {days.map(({ day, matches }) => (
            <div key={day} style={{ display: "contents" }}>
              <h2 className="day" style={{ font: "600 1rem var(--text)" }}>{day} · UK time</h2>
              {matches.map((m) => (
                <div key={m.fixtureId} className="fx">{side(m.home, false)}<span className="mid">{m.time}</span>{side(m.away, true)}</div>
              ))}
            </div>
          ))}
        </div>
        <div className="dock">
          <p role="status" className="err">{note || state?.error || ""}</p>
          <button className="btn wide" disabled={pending || !ready}>{label}</button>
          <p className="hint">Change it any time before the deadline.</p>
        </div>
      </div>
    </form>
  );
}
