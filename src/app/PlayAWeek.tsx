"use client";

import { useState } from "react";
import { Man, Marks } from "@/components/table/Man";

// Which men go down each week. Made up, and the same every time.
const FALL = [[2, 7, 8, 14], [0, 5, 10, 16], [3, 12, 13], [1, 6, 17], [4, 15], [9]];
const MEN = 18;
const YOU = 11;

/** The whole game in a few taps. */
export function PlayAWeek() {
  const [week, setWeek] = useState(0);
  const out = FALL.slice(0, week).flat();
  const left = MEN - out.length;
  const over = left === 1;
  return (
    <div className="wrap">
      <div className="men" aria-hidden="true">
        <Marks />
        {Array.from({ length: MEN }, (_, i) => (
          <Man key={i} isYou={i === YOU} pose={out.includes(i) ? "out" : "up"} motion={FALL[week - 1]?.includes(i) ? "fall" : undefined} />
        ))}
      </div>
      <div className="demo">
        <p role="status">{week === 0 ? "18 people, one team each. You're in yellow." : over ? `Week ${week}. You're the last one standing.` : `Week ${week}. ${left} still standing.`}</p>
        <button type="button" className="btn alt" onClick={() => setWeek(over ? 0 : week + 1)}>{over ? "Stand them up again" : week === 0 ? "Play a week" : "Play the next week"}</button>
      </div>
    </div>
  );
}
