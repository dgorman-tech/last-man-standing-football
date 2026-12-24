import { encode } from "uqr";
import { Man } from "./Man";

/** A QR code as one SVG path. Always black on white: phones need the contrast. */
export function QrCode({ url }: { url: string }) {
  const { data, size } = encode(url, { ecc: "M", border: 2 });
  const path = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code to join" shapeRendering="crispEdges">
      <path d={path} fill="#000" />
    </svg>
  );
}

/** The poster. Every measure is a share of its own width, so it prints at any size. */
export function Poster({ name, cause, url }: { name: string; cause: string | null; url: string | null }) {
  return (
    <div className="sheet-poster">
      <div>
        <h2 className={name.length > 22 ? "long" : undefined}>{name}</h2>
        <p className="cause">{cause ? `Playing for: ${cause}` : "Last Man Standing. Pick one team a week. Win and you stay up."}</p>
        <div className="trio" aria-hidden="true"><Man pose="out" /><Man isYou /><Man pose="out" /></div>
        <div className="foot-row">
          {url ? <QrCode url={url} /> : <span className="qr" style={{ margin: 0 }} />}
          <div>
            <b>Scan to join</b>
            <span>{url ? <>Or go to {url.replace(/^https?:\/\//, "")}</> : "Your QR code goes here once the league is made."}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
