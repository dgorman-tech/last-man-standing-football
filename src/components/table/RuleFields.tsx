"use client";

import { EXTRA_KEYS, EXTRAS, rulesFor, type ExtraKey, type LeagueRules } from "@/lib/leagueRules";

export type RuleState = { reuse: boolean; extras: Partial<Record<ExtraKey, number>>; cutoff: string };

export function toRules(s: RuleState): LeagueRules {
  return {
    allowTeamReuse: s.reuse,
    cards: EXTRA_KEYS.flatMap((k) => (s.extras[k] ? [{ cardType: k, walletCount: s.extras[k] }] : [])),
    cardsDisabledBelowEntrants: s.cutoff ? Number(s.cutoff) : null,
  };
}

/** The switches for a league's own rules. `counts` adds how many of each extra. */
export function RuleFields({ value, onChange, counts }: { value: RuleState; onChange: (next: RuleState) => void; counts?: boolean }) {
  return (
    <div>
      <label className="sw">
        <span>Teams can be used again<small>Easier to follow, but a game can run longer.</small></span>
        <input type="checkbox" role="switch" name="reuse" checked={value.reuse} onChange={(e) => onChange({ ...value, reuse: e.target.checked })} />
      </label>
      {EXTRA_KEYS.map((k) => {
        const off = k === "WILDCARD" && value.reuse;
        const n = off ? 0 : value.extras[k] ?? 0;
        return (
          <div key={k}>
            <label className="sw">
              <span>{EXTRAS[k].name}<small>{off ? "Not needed when teams can be used again." : EXTRAS[k].blurb}</small></span>
              <input type="checkbox" role="switch" name={k} checked={n > 0} disabled={off}
                onChange={(e) => onChange({ ...value, extras: { ...value.extras, [k]: e.target.checked ? 1 : 0 } })} />
            </label>
            {counts && n > 0 ? (
              <label className="step">
                How many each?
                <select className="inp" name={`${k}_count`} value={n} onChange={(e) => onChange({ ...value, extras: { ...value.extras, [k]: Number(e.target.value) } })}>
                  {[1, 2, 3, 4, 5].map((i) => <option key={i}>{i}</option>)}
                </select>
              </label>
            ) : null}
          </div>
        );
      })}
      <p className="hint">Extras are for everyone. The rules lock when the first week starts.</p>
    </div>
  );
}

export function Recap({ rules }: { rules: LeagueRules }) {
  return (
    <div className="recap" aria-live="polite">
      <h3>How yours works</h3>
      <ol className="rules">{rulesFor(rules).map((r) => <li key={r}>{r}</li>)}</ol>
    </div>
  );
}
