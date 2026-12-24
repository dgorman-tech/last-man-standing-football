import { longDay } from "@/lib/time";

export function RulesList({ rules, changedAt }: { rules: string[]; changedAt?: Date | null }) {
  return (
    <>
      <ol className="rules">{rules.map((r) => <li key={r}>{r}</li>)}</ol>
      {changedAt ? <p className="hint">Rules changed on {longDay(changedAt)}.</p> : null}
    </>
  );
}
