// Run under tsx so the browser test can exercise the real reminder and
// resolution pipeline with synthetic scores and no external services.
import assert from "node:assert/strict";
import { prisma as db } from "../src/lib/db";
import { createFakeMailer } from "../src/server/notify/mailer";
import { sendDueReminders } from "../src/server/notify/sendReminders";
import { lockDueRounds } from "../src/server/sync/rounds";
import { resolveDueRounds } from "../src/server/resolution/resolveDueRounds";

async function advance(step: string) {
  assert(process.env.TEST_DATABASE_URL && process.env.DATABASE_URL === process.env.TEST_DATABASE_URL);
  const league = await db.competition.findUniqueOrThrow({
    where: { inviteCode: "e2e-friends" },
    include: { rounds: { where: { roundNumber: 1 } } },
  });
  assert.equal(league.season, "friends");
  const [round] = league.rounds;
  if (step === "remind") {
    const mailer = createFakeMailer();
    await sendDueReminders(db, mailer, "http://localhost:3100");
    await sendDueReminders(db, mailer, "http://localhost:3100");
    assert.deepEqual(mailer.sent.map((m) => m.to), ["alex@example.test"]);
  } else if (step === "deadline") {
    await db.round.update({ where: { id: round.id }, data: { picksLockAt: new Date(Date.now() - 1000) } });
  } else {
    assert.equal(step, "resolve");
    await lockDueRounds(db);
    // Both home teams win. Alex picked the away side.
    await db.fixture.updateMany({
      where: { gameweekId: round.gameweekId },
      data: { status: "FINISHED", homeScore: 2, awayScore: 0 },
    });
    const resolved = await resolveDueRounds(db);
    assert.equal(resolved.find((r) => r.roundId === round.id)?.eliminated, 1);
  }
}

advance(process.argv[2]).finally(() => db.$disconnect());
