// Dev/E2E helper: sync a small scripted season into whatever DATABASE_URL
// points at. GW1 kicks off far in the future so a round is always open.
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { createFakeProvider } from "../src/server/feed/fakeProvider";
import { syncFixtures } from "../src/server/sync/syncFixtures";

const TEAMS = ["Rovers", "Marsh End", "West Vale", "Dockside", "Hilltop", "Larkfield"];
const FIXTURES = [
  { ref: 1, gw: 1, home: "Rovers", away: "Marsh End", kickoffUtc: "2027-04-03T14:00:00Z" },
  { ref: 2, gw: 1, home: "West Vale", away: "Dockside", kickoffUtc: "2027-04-03T16:30:00Z" },
  { ref: 3, gw: 1, home: "Hilltop", away: "Larkfield", kickoffUtc: "2027-04-04T15:00:00Z" },
  { ref: 4, gw: 2, home: "Marsh End", away: "West Vale", kickoffUtc: "2027-04-10T14:00:00Z" },
  { ref: 5, gw: 2, home: "Dockside", away: "Rovers", kickoffUtc: "2027-04-10T16:30:00Z" },
  { ref: 6, gw: 2, home: "Larkfield", away: "Hilltop", kickoffUtc: "2027-04-11T15:00:00Z" },
];

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/lms_dev" || url.search || process.env.NODE_ENV === "production") {
    throw new Error("Fake fixtures require the local lms_dev database.");
  }
  const start = Date.now() + 7 * 86_400_000;
  const base = Date.parse(FIXTURES[0].kickoffUtc);
  for (const match of FIXTURES) match.kickoffUtc = new Date(start + Date.parse(match.kickoffUtc) - base).toISOString();
  const summary = await syncFixtures(prisma, createFakeProvider(TEAMS, FIXTURES));
  console.log("Seeded fake season:", summary);
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
