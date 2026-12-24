// Draws the app icons: a yellow table-football man on the pitch blue.
// Run with `node scripts/gen-icons.mjs`. sharp comes with Next.js.
import sharp from "sharp";

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<rect width="120" height="120" fill="#A9D8EE"/>
<rect y="49" width="120" height="9" fill="#8495A8"/><rect y="49" width="120" height="2.5" fill="#fff"/><rect y="55.5" width="120" height="2.5" fill="#5D6D82"/>
<g transform="translate(34 14) scale(1.09)" stroke="#14213A" stroke-width="2.4" stroke-linejoin="round">
<rect x="1" y="28" width="6" height="11" rx="2" fill="#14213A"/><rect x="41" y="28" width="6" height="11" rx="2" fill="#14213A"/>
<path d="M16 58h16l1 15H15z" fill="#F1E3C8"/><path d="M13 72h22l2 6q0 4-4 4H15q-4 0-4-4z" fill="#14213A"/>
<path d="M11 47h26l-2 13H13z" fill="#14213A"/><path d="M14 19h20q6 0 7 7l1 19q0 4-4 4H10q-4 0-4-4l1-19q1-7 7-7z" fill="#FFD02E"/>
<circle cx="24" cy="11" r="9" fill="#F1E3C8"/><path d="M15 10a9 9 0 0 1 18 0q-4-3-9-3t-9 3z" fill="#14213A"/>
</g></svg>`;

for (const size of [192, 512]) {
  await sharp(Buffer.from(icon), { density: 400 }).resize(size, size).png().toFile(`public/icon-${size}.png`);
}
