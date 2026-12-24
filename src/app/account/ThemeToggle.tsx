"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { THEME_COOKIE_NAME, type ThemePreference, resolveThemePreference } from "@/lib/theme";

const LABELS: [ThemePreference, string][] = [["light", "Light"], ["dark", "Dark"], ["system", "Match phone"]];
const never = () => () => {};
const saved = () => resolveThemePreference(document.cookie.split("; ").find((c) => c.startsWith(`${THEME_COOKIE_NAME}=`))?.split("=")[1]);

export function ThemeToggle() {
  const router = useRouter();
  const [chosen, setChosen] = useState<ThemePreference | null>(null);
  const cookie = useSyncExternalStore<ThemePreference | null>(never, saved, () => null);
  const current = chosen ?? cookie;

  function apply(next: ThemePreference) {
    setChosen(next);
    // eslint-disable-next-line react-hooks/immutability -- runs on click, not during render
    document.cookie = `${THEME_COOKIE_NAME}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.classList.remove("light", "dark");
    if (next !== "system") document.documentElement.classList.add(next);
    router.refresh();
  }

  return (
    <div className="seg" role="group" aria-label="Colours">
      {LABELS.map(([value, label]) => (
        <button key={value} type="button" aria-pressed={current === value} onClick={() => apply(value)}>{label}</button>
      ))}
    </div>
  );
}
