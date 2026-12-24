import type { TeamChip } from "@/server/league/leagueView";
import { Crest } from "./Crest";

/** The one drawing of a table-football man. Rendered once per page; <Figure> reuses it. */
export function ManSymbol() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="man" viewBox="0 0 48 84">
        <g stroke="var(--mould,#14213A)" strokeWidth="2" strokeLinejoin="round">
          <rect x="1" y="28" width="6" height="11" rx="2" fill="var(--mould,#14213A)" />
          <rect x="41" y="28" width="6" height="11" rx="2" fill="var(--mould,#14213A)" />
          <path d="M16 58h16l1 15H15z" fill="var(--skin,#F1E3C8)" />
          <path d="M13 72h22l2 6q0 4-4 4H15q-4 0-4-4z" fill="var(--kit,#14213A)" />
          <path d="M11 47h26l-2 13H13z" fill="var(--kit,#14213A)" />
          <path d="M14 19h20q6 0 7 7l1 19q0 4-4 4H10q-4 0-4-4l1-19q1-7 7-7z" fill="var(--shirt,#fff)" />
          <circle cx="24" cy="11" r="9" fill="var(--skin,#F1E3C8)" />
          <path d="M15 10a9 9 0 0 1 18 0q-4-3-9-3t-9 3z" fill="var(--hair,var(--kit,#14213A))" />
        </g>
      </symbol>
    </svg>
  );
}

export function Figure({ team }: { team?: TeamChip | null }) {
  return (
    <span className="fig">
      <svg aria-hidden="true"><use href="#man" /></svg>
      {team ? <Crest key={team.shortName} team={team} /> : null}
    </span>
  );
}

/** Lets a long name split with a hyphen instead of being cut off. */
const breakable = (name: string) => name.replace(/(\p{L}{6})(?=\p{L}{3})/gu, "$1\u00AD");

export type Pose = "up" | "out" | "empty" | "won";

export function Man({ name, pose = "up", isYou, team, motion }: {
  name?: string; pose?: Pose; isYou?: boolean; team?: TeamChip | null; motion?: string;
}) {
  const cls = ["man", isYou && "you", pose === "out" && "out", pose === "empty" && "ghost", pose === "won" && "won", motion];
  return (
    <div className={cls.filter(Boolean).join(" ")}>
      <Figure team={team} />
      {name != null ? <span className="nm">{breakable(name)}</span> : null}
    </div>
  );
}

/** Pitch markings behind the men. */
export function Marks() {
  return (
    <svg className="marks" aria-hidden="true">
      <g fill="none" stroke="var(--field-line)" strokeWidth="3">
        <line x1="50%" x2="50%" y1="0" y2="100%" /><circle cx="50%" cy="50%" r="118" />
      </g>
    </svg>
  );
}
