"use client";

import { startTransition, useActionState, useState } from "react";
import { createCompetitionAction } from "@/app/actions";
import { TRADITIONAL } from "@/lib/leagueRules";
import { Poster } from "@/components/table/Poster";
import { Recap, RuleFields, toRules, type RuleState } from "@/components/table/RuleFields";

const OCCASIONS = [["PUB", "Down the pub"], ["OFFICE", "At work"], ["FRIENDS", "With friends"], ["GOOD_CAUSE", "A good cause"]] as const;

export function NewLeagueForm({ weeks }: { weeks: { number: number; label: string }[] }) {
  const [state, action, pending] = useActionState(createCompetitionAction, null);
  const [name, setName] = useState("");
  const [cause, setCause] = useState("");
  const [occasion, setOccasion] = useState("PUB");
  const [own, setOwn] = useState(false);
  const [rules, setRules] = useState<RuleState>({ reuse: false, extras: {}, cutoff: "" });

  return (
    <div className="wrap split page">
      {/* Submitted by hand so a refused form keeps what was typed. */}
      <form className="form" style={{ paddingTop: 0 }} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
        <h1>Start a league</h1>
        <div className="f">
          <label htmlFor="name">What&apos;s it called?</label>
          <input className="inp" id="name" name="name" required minLength={3} maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          <small>The pub, the office, the team. Whatever people will recognise.</small>
        </div>
        <div className="f">
          <label htmlFor="week">When does it start?</label>
          <select className="inp" id="week" name="startGameweekNumber">
            {weeks.map((w) => <option key={w.number} value={w.number}>{w.label}</option>)}
          </select>
          <small>People can join until the first kick-off that day.</small>
        </div>
        <fieldset className="f">
          <legend>What&apos;s the occasion?</legend>
          <div className="opts">
            {OCCASIONS.map(([v, label]) => (
              <label key={v} className="opt"><input type="radio" name="occasion" value={v} checked={occasion === v} onChange={() => setOccasion(v)} /><span>{label}</span></label>
            ))}
          </div>
        </fieldset>
        <div className="f">
          <label htmlFor="cause">{occasion === "GOOD_CAUSE" ? "What are you raising for?" : "Playing for anything?"}</label>
          <input className="inp" id="cause" name="cause" maxLength={80} autoComplete="off" value={cause} onChange={(e) => setCause(e.target.value)} />
          <small>Shows on the invite and the poster. Leave it blank if it&apos;s just for fun.</small>
        </div>
        <fieldset className="f">
          <legend>Rules</legend>
          <div className="opts">
            <label className="opt tall"><input type="radio" name="mode" value="trad" checked={!own} onChange={() => setOwn(false)} /><span>Traditional<em>The one everyone knows</em></span></label>
            <label className="opt tall"><input type="radio" name="mode" value="own" checked={own} onChange={() => setOwn(true)} /><span>Your own<em>Change a few things</em></span></label>
          </div>
          {own ? <RuleFields value={rules} onChange={setRules} /> : null}
        </fieldset>
        <Recap rules={own ? toRules(rules) : TRADITIONAL} />
        {state?.error ? <p className="err" role="alert">{state.error}</p> : null}
        <button className="btn wide" disabled={pending}>{pending ? "Making it…" : "Make the league"}</button>
      </form>
      <aside className="preview poster-col" aria-label="Your poster so far"><Poster name={name.trim() || "Your league"} cause={cause.trim() || null} url={null} /></aside>
    </div>
  );
}
