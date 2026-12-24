"use client";

import { useState } from "react";

const SIZES = [
  { key: "A5", hint: "Tables and the bar", w: "148mm", h: "210mm" },
  { key: "A4", hint: "Any printer", w: "210mm", h: "297mm" },
  { key: "A3", hint: "The wall", w: "297mm", h: "420mm" },
  { key: "Letter", hint: "North America", w: "8.5in", h: "11in" },
] as const;

export function PrintPoster() {
  const [key, setKey] = useState<(typeof SIZES)[number]["key"]>("A4");
  const size = SIZES.find((s) => s.key === key)!;
  return (
    <div className="stack">
      <style>{`@page{size:${size.w} ${size.h};margin:0}:root{--paper-w:${size.w};--paper-h:${size.h}}`}</style>
      <fieldset className="f">
        <legend>Paper size</legend>
        <div className="opts">
          {SIZES.map((s) => (
            <label key={s.key} className="opt tall">
              <input type="radio" name="paper" checked={key === s.key} onChange={() => setKey(s.key)} />
              <span>{s.key}<em>{s.hint}</em></span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" className="btn alt" onClick={() => window.print()}>Print the poster</button>
      <p className="hint">If your print window asks, pick {key} there too. You can also save it as a PDF.</p>
    </div>
  );
}
