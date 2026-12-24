import { z } from "zod";

// Uniform result envelope for all server actions and core functions.
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const CARD_TYPES = ["DOUBLE_CHANCE", "ABSTAIN", "WILDCARD", "PEEK"] as const;

export const OCCASIONS = ["PUB", "OFFICE", "FRIENDS", "GOOD_CAUSE"] as const;

// The app never records money amounts, so "what it's for" can't hold one.
const AMOUNT = /[£€$]\s*\d|\d\s*(?:[£€$]|(?:p|quid|pounds?|euros?|dollars?|bucks)\b)/i;

const nameSchema = z.string().trim().min(3, "Give it a name, three letters or more.").max(60, "Keep the name under 60 letters.");
const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const causeSchema = z
  .preprocess(blankToNull, z.string().trim().max(80, "Keep what it's for under 80 letters.").nullish())
  .transform((v) => v ?? null)
  .refine((v) => v == null || !AMOUNT.test(v), "Leave money amounts out. Sort those out between you.");

export const createCompetitionSchema = z.object({
  name: nameSchema,
  startGameweekNumber: z.coerce.number().int().min(1).max(38),
  occasion: z.preprocess(blankToNull, z.enum(OCCASIONS).nullish()).transform((v) => v ?? null),
  cause: causeSchema,
  allowTeamReuse: z.boolean().default(false),
  extras: z.array(z.enum(CARD_TYPES)).max(CARD_TYPES.length).default([]),
});

export const joinCompetitionSchema = z.object({
  inviteCode: z.string().trim().toLowerCase().min(6).max(20),
  displayName: z.string().trim().max(30).optional().transform((v) => (v && v.length ? v : null)),
});

export const submitPickSchema = z.object({
  competitionId: z.string().min(1),
  roundId: z.string().min(1),
  card: z.enum(CARD_TYPES).nullish(),
  teamId: z.string().min(1).nullish(),
  secondTeamId: z.string().min(1).nullish(),
});

export const renameCompetitionSchema = z.object({
  competitionId: z.string().min(1),
  name: nameSchema,
  /** Left out, it stays as it was; blank clears it. */
  cause: causeSchema.optional(),
});

export const entrantTargetSchema = z.object({
  competitionId: z.string().min(1),
  entrantId: z.string().min(1),
});

export const competitionTargetSchema = z.object({
  competitionId: z.string().min(1),
});

export const setDisplayNameSchema = z.object({
  entrantId: z.string().min(1),
  // Empty/whitespace → null (falls back to account name). Max 30.
  displayName: z.string().trim().max(30, "Keep it under 30 characters").transform((v) => (v.length ? v : null)),
});

export const setPaidSchema = z.object({
  competitionId: z.string().min(1),
  entrantId: z.string().min(1),
  hasPaid: z.boolean(),
});
export const settlementNoteSchema = z.object({
  competitionId: z.string().min(1),
  note: z.string().trim().max(500, "Keep the note under 500 characters").transform((v) => (v.length ? v : null)),
});

export const configureRulesSchema = z.object({
  competitionId: z.string().min(1),
  allowTeamReuse: z.boolean().default(false),
  cards: z
    .array(
      z.object({
        cardType: z.enum(CARD_TYPES),
        walletCount: z.coerce.number().int().min(1).max(5),
      }),
    )
    .max(CARD_TYPES.length),
  // Null/omitted = no cutoff. Once fewer than this many entrants are ALIVE,
  // no card (of any type) can be played.
  cardsDisabledBelowEntrants: z.coerce
    .number()
    .int()
    .min(2)
    .max(1000)
    .nullish()
    .transform((v) => v ?? null),
});
