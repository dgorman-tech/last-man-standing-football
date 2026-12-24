"use client";

import { useSyncExternalStore } from "react";
import { longDeadline, ukTime } from "@/lib/time";

const never = () => () => {};

/** The deadline in UK time, plus the viewer's own time when theirs is different. */
export function Deadline({ iso }: { iso: string }) {
  const date = new Date(iso);
  const local = useSyncExternalStore(
    never,
    () => date.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
    () => "",
  );
  const elsewhere = local !== "" && !local.endsWith(ukTime(date));
  return <time dateTime={iso}>{elsewhere ? `${local} where you are (${longDeadline(date)} UK time)` : `${longDeadline(date)} UK time`}</time>;
}
