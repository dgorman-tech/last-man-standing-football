"use client";

import { useActionState, useState, useTransition } from "react";
import {
  closeJoiningAction, configureRulesAction, deleteCompetitionAction, removeEntrantAction, renameCompetitionAction, setSettlementNoteAction,
  type FormState,
} from "@/app/actions";
import { Recap, RuleFields, toRules, type RuleState } from "@/components/table/RuleFields";
import { ConfirmSheet } from "@/components/table/Sheet";

type Props = {
  id: string; name: string; cause: string | null; note: string | null; started: boolean; joiningClosed: boolean;
  rules: RuleState; players: { id: string; name: string }[];
};

function Saved({ state }: { state: FormState }) {
  return <p role="status" className={state?.error ? "err" : ""}>{state?.error ?? state?.done ?? ""}</p>;
}

export function Settings({ id, name, cause, note, started, joiningClosed, rules, players }: Props) {
  const [details, saveDetails, savingDetails] = useActionState(renameCompetitionAction.bind(null, id), null);
  const [noteState, saveNote, savingNote] = useActionState(setSettlementNoteAction.bind(null, id), null);
  const [rulesState, saveRules, savingRules] = useActionState(configureRulesAction.bind(null, id), null);
  const [draft, setDraft] = useState(rules);
  const [asking, setAsking] = useState<{ title: string; body: string; confirm: string; run: () => Promise<FormState> } | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [who, setWho] = useState(players[0]?.id ?? "");
  const target = players.find((p) => p.id === who) ?? players[0];

  return (
    <section>
      <h2 className="gap">Settings</h2>
      <details className="more">
        <summary>Name and what it&apos;s for</summary>
        <div>
          <form className="stack" action={saveDetails}>
            <label className="f"><span className="lab">League name</span><input className="inp" name="name" required minLength={3} maxLength={60} defaultValue={name} /></label>
            <label className="f"><span className="lab">What it&apos;s for</span><input className="inp" name="cause" maxLength={80} defaultValue={cause ?? ""} /></label>
            <button className="btn alt" disabled={savingDetails}>Save</button>
            <Saved state={details} />
          </form>
        </div>
      </details>
      <details className="more">
        <summary>Note for the players</summary>
        <div>
          <form className="stack" action={saveNote}>
            <label className="f"><span className="lab">Your note</span><textarea className="inp" style={{ minHeight: 120 }} name="note" maxLength={500} defaultValue={note ?? ""} /><small>Who to see, or where to meet. Everyone in the league can read it.</small></label>
            <button className="btn alt" disabled={savingNote}>Save</button>
            <Saved state={noteState} />
          </form>
        </div>
      </details>
      <details className="more">
        <summary>Rules</summary>
        <div>
          {started ? <><p className="soft">The rules are fixed now the first week has started.</p><Recap rules={toRules(rules)} /></> : (
            <form className="stack" action={saveRules}>
              <div style={{ justifySelf: "stretch" }}><RuleFields value={draft} onChange={setDraft} counts /></div>
              {Object.values(draft.extras).some(Boolean) ? (
                <label className="f"><span className="lab">Stop extras when few are left</span>
                  <select className="inp" name="cutoff" value={draft.cutoff} onChange={(e) => setDraft({ ...draft, cutoff: e.target.value })}>
                    <option value="">Never</option>
                    {[...new Set([2, 3, 4, 5, 6, 8, 10, ...(draft.cutoff ? [Number(draft.cutoff)] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>Fewer than {n} players</option>)}
                  </select>
                </label>
              ) : null}
              <Recap rules={toRules(draft)} />
              <button className="btn alt" disabled={savingRules}>Save the rules</button>
              <Saved state={rulesState} />
            </form>
          )}
        </div>
      </details>
      {started ? null : (
        <details className="more">
          <summary>Who can join</summary>
          <div>
            {joiningClosed ? <p>Joining is closed. You can still add people by hand until the first week starts.</p> : (
              <p><button type="button" className="btn alt" onClick={() => setAsking({
                title: "Close joining?", body: "The link and QR code will stop letting people in. This can't be undone.", confirm: "Close it", run: () => closeJoiningAction(id),
              })}>Close joining early</button></p>
            )}
            {target ? (
              <>
                <label className="f"><span className="lab">Take someone out</span><select className="inp" value={target.id} onChange={(e) => setWho(e.target.value)}>{players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                <p><button type="button" className="btn alt" onClick={() => setAsking({
                  title: `Take ${target.name} out?`, body: "Their pick goes too. They can join again with the link while joining is open.", confirm: "Take them out", run: () => removeEntrantAction(id, target.id),
                })}>Take them out</button></p>
              </>
            ) : null}
          </div>
        </details>
      )}
      <details className="more">
        <summary>Delete the league</summary>
        <div>
          <p className="soft">Everything goes: the picks, the results, and this league&apos;s part of everyone&apos;s stats.</p>
          <p><button type="button" className="btn danger" onClick={() => setAsking({
            title: `Delete ${name}?`, body: "It goes for everyone, from their stats too. This can't be undone.", confirm: "Delete it", run: () => deleteCompetitionAction(id),
          })}>Delete the league</button></p>
        </div>
      </details>
      {asking ? (
        <ConfirmSheet {...asking} pending={pending} error={askError} onClose={() => { setAsking(null); setAskError(null); }}
          onConfirm={() => start(async () => {
            const result = await asking.run();
            if (result?.error) setAskError(result.error);
            else { setAsking(null); setAskError(null); }
          })} />
      ) : null}
    </section>
  );
}
