"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { addPlayerAction, createReturnLinkAction, setEntrantPaidAction } from "@/app/actions";
import { nameList, payNudge, pickNudge } from "@/lib/nudge";
import type { BoardPlayer } from "@/server/competitions/organiserBoard";
import { MessageButton, MessageSheet } from "@/components/table/MessageSheet";

type Props = {
  id: string; league: string; cause: string | null; url: string; started: boolean;
  week: { number: number; open: boolean; locks: string } | null; players: BoardPlayer[];
};
type Filter = "all" | "pick" | "pay";

export function RunBoard({ id, league, cause, url, started, week, players }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  // Ticks show at once; a refused one goes back and says why.
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [, start] = useTransition();
  const paid = (p: BoardPlayer) => ticks[p.id] ?? p.hasPaid;

  function tick(p: BoardPlayer, next: boolean) {
    setTicks((t) => ({ ...t, [p.id]: next }));
    setError("");
    start(async () => {
      const result = await setEntrantPaidAction(id, p.id, next).catch(() => ({ error: "That didn't save. Check your signal and try again." }));
      if (result?.error) {
        setTicks((t) => ({ ...t, [p.id]: !next }));
        setError(`${p.name}: ${result.error}`);
      }
    });
  }

  const toPick = week?.open ? players.filter((p) => p.state === "in" && !p.pickIn) : [];
  const chase = toPick.filter((p) => p.canChase && !p.youPickForThem);
  const toPay = players.filter((p) => !paid(p));
  const owing = toPay.filter((p) => !p.isYou);
  const name = (p: BoardPlayer) => (p.isYou ? "you" : p.name);
  const youOwePick = toPick.some((p) => p.isYou);
  // Anyone just ticked stays on the list until the filter changes, so a slip can be undone.
  const rows = players.filter((p) => filter === "all" || (filter === "pick" ? toPick.includes(p) : !p.hasPaid || p.id in ticks));

  return (
    <>
      <div className="todo">
        <div className="job">
          <strong>{!week ? "No week on yet" : !week.open ? `Week ${week.number} is locked` : toPick.length > 0 ? `${toPick.length} still to pick` : "Every pick is in"}</strong>
          <p>{!week?.open ? "Nothing to chase until the next week opens." : toPick.length > 0 ? `Waiting on ${nameList(toPick.map(name))}. Picks lock ${week.locks}.` : "Nothing to chase this week."}</p>
          {week?.open && chase.length > 0
            ? <MessageButton label="Nudge them on WhatsApp" title="Nudge the stragglers" message={pickNudge({ league, names: chase.map((p) => p.name), locks: week.locks, url })} />
            : youOwePick ? <Link className="btn" href={`/c/${id}/pick`}>Pick your team</Link> : null}
        </div>
        <div className="job">
          <strong>{toPay.length > 0 ? `${toPay.length} still to pay` : "Everyone's paid up"}</strong>
          <p>{toPay.length > 0 ? `That's ${nameList(toPay.map(name))}.` : "Good group, that."} The money stays between you. This is only a tick list.</p>
          {owing.length > 0 ? <MessageButton quiet label="Write them a message" title="Ask about the money" message={payNudge({ league, names: owing.map((p) => p.name), cause, url })} /> : null}
        </div>
      </div>

      <section className="gap">
        <h2>Tick list</h2>
        <div className="seg" role="group" aria-label="Who to show">
          {([["all", "Everyone"], ["pick", "To pick"], ["pay", "To pay"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
        <p className="err" role="alert">{error}</p>
        <div className="ticks">
          {rows.length === 0 ? <p className="soft">Nobody left on this list.</p> : rows.map((p) => (
            <div key={p.id} className="tl">
              <span>
                {p.name}{p.isYou ? " (you)" : ""}
                <small>
                  {p.state === "out" ? "Out" : p.state === "won" ? "Last one standing" : !week?.open ? "Still in" : p.pickIn ? "Picked" : <b>Not picked yet</b>}
                  {p.youPickForThem ? ", added by you" : p.isGuest ? ", guest" : ""}
                </small>
                {p.youPickForThem && week?.open && p.state === "in" ? <Link className="lk" href={`/c/${id}/pick?for=${p.id}`}>{p.pickIn ? "Change their pick" : "Pick for them"}</Link> : null}
              </span>
              <label className="paid">
                <input type="checkbox" checked={paid(p)} onChange={(e) => tick(p, e.target.checked)} aria-label={`${p.name} has paid`} />
                <span aria-hidden="true">{paid(p) ? "Paid" : "Not paid"}</span>
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="gap">
        {started ? null : <AddPlayer id={id} />}
        <LinkBackIn id={id} league={league} guests={players.filter((p) => p.isGuest)} />
      </section>
    </>
  );
}

function AddPlayer({ id }: { id: string }) {
  const [state, action, pending] = useActionState(addPlayerAction.bind(null, id), null);
  return (
    <details className="more">
      <summary>Add someone without a phone</summary>
      <div>
        <p className="soft">You put their picks in for them. If they want to take over later, send them a link.</p>
        <form className="row" action={action}>
          <label className="f" style={{ flex: "1 1 200px" }}><span className="lab">Their name</span><input className="inp" name="name" required maxLength={20} autoComplete="off" /></label>
          <button className="btn alt" disabled={pending} style={{ alignSelf: "end" }}>Add them</button>
        </form>
        <p role="status" className={state?.error ? "err" : ""}>{state?.error ?? state?.done ?? ""}</p>
      </div>
    </details>
  );
}

function LinkBackIn({ id, league, guests }: { id: string; league: string; guests: BoardPlayer[] }) {
  const [who, setWho] = useState(guests[0]?.id ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (guests.length === 0) return null;
  return (
    <details className="more">
      <summary>Someone&apos;s forgotten their PIN</summary>
      <div>
        <p className="soft">Send them a link to set a new one. It works once and lasts two days. You never see their PIN.</p>
        <label className="f">
          <span className="lab">Who?</span>
          <select className="inp" value={who} onChange={(e) => setWho(e.target.value)}>{guests.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        </label>
        <p>
          <button type="button" className="btn alt" disabled={pending} onClick={() => start(async () => {
            setError("");
            const result = await createReturnLinkAction(id, who);
            if ("error" in result) setError(result.error);
            else setMessage(`Here's your way back into ${league}, ${guests.find((g) => g.id === who)?.name}. Set a new PIN and you're in. It works once and lasts two days.\n\n${result.url}`);
          })}>Make a link</button>
        </p>
        <p role="alert" className="err">{error}</p>
        {message ? <MessageSheet title="Send them this" note="Send it straight to them, not the group. Whoever opens it plays as them." message={message} onClose={() => setMessage(null)} /> : null}
      </div>
    </details>
  );
}
