import { ImageResponse } from "next/og";

export const shareSize = { width: 1200, height: 630 };

// Drawn by Satori, which needs `display: flex` on every div and can't use the
// page's stylesheet, so the colours are repeated from globals.css.
const MAN = (shirt: string) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 84"><g stroke="#14213A" stroke-width="2" stroke-linejoin="round"><rect x="1" y="28" width="6" height="11" rx="2" fill="#14213A"/><rect x="41" y="28" width="6" height="11" rx="2" fill="#14213A"/><path d="M16 58h16l1 15H15z" fill="#F1E3C8"/><path d="M13 72h22l2 6q0 4-4 4H15q-4 0-4-4z" fill="#14213A"/><path d="M11 47h26l-2 13H13z" fill="#14213A"/><path d="M14 19h20q6 0 7 7l1 19q0 4-4 4H10q-4 0-4-4l1-19q1-7 7-7z" fill="${shirt}"/><circle cx="24" cy="11" r="9" fill="#F1E3C8"/><path d="M15 10a9 9 0 0 1 18 0q-4-3-9-3t-9 3z" fill="#14213A"/></g></svg>`,
)}`;

export function shareImage({ small, big, foot }: { small: string; big: string; foot: string }) {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#A9D8EE", color: "#14213A", fontFamily: "sans-serif", position: "relative" }}>
        <div style={{ display: "flex", position: "absolute", left: 0, right: 0, top: 282, height: 22, background: "#8495A8" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 830, height: "100%", padding: "0 40px 0 70px", background: "#A9D8EE" }}>
          <div style={{ display: "flex", fontSize: 34, color: "#33425E" }}>{small}</div>
          <div style={{ display: "flex", fontSize: big.length > 40 ? 62 : 84, fontWeight: 800, lineHeight: 1.05, marginTop: 14 }}>{big}</div>
          <div style={{ display: "flex", fontSize: 34, marginTop: 26 }}>{foot}</div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn on the server, not a page */}
        <img src={MAN("#FFD02E")} width={250} height={438} style={{ position: "absolute", right: 80, top: 100 }} />
      </div>
    ),
    shareSize,
  );
}
