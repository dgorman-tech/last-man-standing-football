// The one place league rules are worded. Create, join, rules and organiser
// screens all read from here, so what players see always matches the settings.
import type { CARD_TYPES } from "./validation";

export type CardKey = (typeof CARD_TYPES)[number];
export type LeagueRules = {
  allowTeamReuse: boolean;
  cards: { cardType: CardKey; walletCount: number }[];
  cardsDisabledBelowEntrants?: number | null;
};

export const TRADITIONAL: LeagueRules = { allowTeamReuse: false, cards: [] };

/** Sneak a Peek is retired: once picks lock, everyone can see them anyway. */
export type ExtraKey = Exclude<CardKey, "PEEK">;

export const EXTRAS: Record<ExtraKey, { name: string; blurb: string }> = {
  DOUBLE_CHANCE: { name: "Double chance", blurb: "Back two teams for one week. If either wins, you're through." },
  ABSTAIN: { name: "Sit one out", blurb: "Skip a week and stay standing." },
  WILDCARD: { name: "One more go", blurb: "Use a team you've already used." },
};

export const EXTRA_KEYS = ["DOUBLE_CHANCE", "ABSTAIN", "WILDCARD"] as const satisfies readonly ExtraKey[];

/** The extras that count. "One more go" means nothing when teams can be used again. */
export function effectiveCards(rules: LeagueRules): { cardType: ExtraKey; walletCount: number }[] {
  return EXTRA_KEYS.flatMap((cardType) => {
    const card = rules.cards.find((c) => c.cardType === cardType);
    return card && !(cardType === "WILDCARD" && rules.allowTeamReuse) ? [{ cardType, walletCount: card.walletCount }] : [];
  });
}

export function isTraditional(rules: LeagueRules): boolean {
  return !rules.allowTeamReuse && effectiveCards(rules).length === 0;
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** Short, plain sentences in the order someone new needs them. */
export function rulesFor(rules: LeagueRules): string[] {
  const cards = effectiveCards(rules);
  return [
    "Pick one team to win each week.",
    "They win, you stay standing. They draw or lose, you're out.",
    rules.allowTeamReuse
      ? "Use the same team as often as you like."
      : "You can only use each team once. If you run out, your list starts again.",
    "No pick by the first kick-off and you're out.",
    "If your team's match is called off, you stay in and get that team back.",
    "If everyone left goes out in the same week, everyone who picked plays on.",
    ...cards.map((c) => `${EXTRAS[c.cardType].name}, ${times(c.walletCount)} each. ${EXTRAS[c.cardType].blurb}`),
    ...(cards.length > 0 && rules.cardsDisabledBelowEntrants
      ? [`Extras stop when fewer than ${rules.cardsDisabledBelowEntrants} people are left.`]
      : []),
    "Last one standing wins. If the season ends first, whoever's left shares it.",
  ];
}
