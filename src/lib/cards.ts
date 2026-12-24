import type { Prisma, CardType } from "@/generated/prisma/client";
import { CARD_TYPES } from "@/lib/validation";

export { CARD_TYPES };

// Remaining wallet per card type, derived (never a stored balance):
// walletCount from the competition config minus the entrant's plays. A card
// type with no CompetitionCard row is disabled → 0.
export type CardWallet = Record<CardType, number>;

// `excludeRoundId` leaves the current round's play out of the spent count so an
// entrant can re-submit (re-target) a card before the deadline — submitPick
// deletes and recreates that round's CardPlay in the same transaction.
export async function cardWalletRemaining(
  db: Prisma.TransactionClient,
  competitionId: string,
  entrantId: string,
  excludeRoundId?: string,
): Promise<CardWallet> {
  const [configs, plays] = await Promise.all([
    db.competitionCard.findMany({ where: { competitionId } }),
    db.cardPlay.groupBy({
      by: ["cardType"],
      where: { entrantId, ...(excludeRoundId ? { roundId: { not: excludeRoundId } } : {}) },
      _count: true,
    }),
  ]);
  const spent = new Map(plays.map((p) => [p.cardType, p._count]));
  const wallet: CardWallet = { DOUBLE_CHANCE: 0, ABSTAIN: 0, WILDCARD: 0, PEEK: 0 };
  for (const c of configs) {
    wallet[c.cardType] = Math.max(0, c.walletCount - (spent.get(c.cardType) ?? 0));
  }
  return wallet;
}
