"use server";

// Session-aware wrappers around the testable core functions. All redirects and
// cookies happen here, never in cores.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { retryDeletion } from "@/server/account/retryDeletion";
import { prisma } from "@/lib/db";
import { track } from "@/lib/telemetry";
import { siteUrl } from "@/server/siteUrl";
import { EXTRA_KEYS } from "@/lib/leagueRules";
import { requireUser, requireEntrant, requireOrganizer } from "@/server/competitions/access";
import { createCompetition } from "@/server/competitions/createCompetition";
import { joinCompetition } from "@/server/competitions/joinCompetition";
import { submitPick } from "@/server/picks/submitPick";
import {
  renameCompetition, closeJoining, removeEntrant, deleteCompetition, setEntrantPaid, setSettlementNote, configureRules,
} from "@/server/competitions/manage";
import { setDisplayName } from "@/server/competitions/profile";
import { addPlayer, createReturnLink, joinAsGuest, pickForPlayer, redeemReturnLink, returnAsGuest } from "@/server/guests/guests";
import { clientAddress, endGuestSession, startGuestSession } from "@/server/guests/session";
import { markSeen } from "@/server/league/seen";
import { createResendMailer } from "@/server/notify/mailer";
import { sendPickReceipt } from "@/server/notify/sendReceipt";
import { savePush, type PushDetails } from "@/server/notify/savePush";
import { deleteAccount } from "@/server/account/deleteAccount";
import { exportUserData } from "@/server/account/exportUserData";

export type FormState = { error?: string; done?: string } | null;

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

// ── Leagues ──

export async function createCompetitionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser("/competitions/new");
  const custom = formData.get("mode") === "own";
  const result = await createCompetition(prisma, user.id, {
    name: formData.get("name"),
    startGameweekNumber: formData.get("startGameweekNumber"),
    occasion: formData.get("occasion"),
    cause: formData.get("cause"),
    allowTeamReuse: custom && formData.get("reuse") === "on",
    extras: custom ? EXTRA_KEYS.filter((k) => formData.get(k) === "on") : [],
  });
  if (!result.ok) return { error: result.error };
  await track(prisma, { type: "competition_created", userId: user.id, competitionId: result.data.competitionId });
  redirect(`/c/${result.data.competitionId}/invite`);
}

export async function joinCompetitionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const result = await joinCompetition(prisma, user.id, {
    inviteCode: formData.get("inviteCode"),
    displayName: formData.get("displayName"),
  });
  if (!result.ok) return { error: result.error };
  await track(prisma, { type: "join_completed", userId: user.id, competitionId: result.data.competitionId });
  redirect(`/c/${result.data.competitionId}/pick`);
}

/** Takes a typed code, or a whole pasted link, to the join page. */
export async function findLeagueAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const code = text(formData, "code").trim().toLowerCase().replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").at(-1) ?? "";
  const league = code && code.length <= 60 ? await prisma.competition.findUnique({ where: { inviteCode: code }, select: { id: true } }) : null;
  if (!league) return { error: "We can't find a league with that code. Check it and try again." };
  redirect(`/join/${encodeURIComponent(code)}`);
}

export async function markSeenAction(competitionId: string, week: number): Promise<void> {
  await markSeen(competitionId, week);
}

// ── Guests ──

export async function joinAsGuestAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await joinAsGuest(prisma, {
    inviteCode: text(formData, "inviteCode"), name: text(formData, "name"), pin: text(formData, "pin"), address: await clientAddress(),
  });
  if (!result.ok) return { error: result.error };
  const { competitionId, entrantId } = result.data;
  await startGuestSession(competitionId, entrantId, formData.get("shared") === "on");
  await track(prisma, { type: "join_completed", competitionId });
  return { done: competitionId };
}

export async function returnAsGuestAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const competitionId = text(formData, "competitionId");
  const result = await returnAsGuest(prisma, {
    competitionId, name: text(formData, "name"), pin: text(formData, "pin"), address: await clientAddress(),
  });
  if (!result.ok) return { error: result.error };
  await startGuestSession(competitionId, result.data.entrantId, formData.get("shared") === "on");
  redirect(`/c/${competitionId}`);
}

export async function redeemReturnLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const result = await redeemReturnLink(prisma, { token: text(formData, "token"), pin: text(formData, "pin") });
  if (!result.ok) return { error: result.error };
  await startGuestSession(result.data.competitionId, result.data.entrantId, formData.get("shared") === "on");
  redirect(`/c/${result.data.competitionId}`);
}

export async function notYouAction(competitionId: string): Promise<void> {
  await endGuestSession(competitionId);
  redirect(`/return/${encodeURIComponent(competitionId)}`);
}

export async function removeMeAction(competitionId: string): Promise<FormState> {
  const entrant = await requireEntrant(competitionId);
  if (entrant.guestNameKey == null) return { error: "Use your account page for that." };
  const result = await deleteAccount(prisma, entrant.userId);
  if (!result.ok) return { error: result.error };
  await endGuestSession(competitionId);
  redirect("/");
}

// ── Picks ──

export async function submitPickAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const competitionId = text(formData, "competitionId");
  const roundId = text(formData, "roundId");
  if (!roundId) return { error: "This page is out of date. Reload to see the current week." };
  const pickFor = text(formData, "for");
  if (pickFor) {
    const { userId } = await requireOrganizer(competitionId);
    const result = await pickForPlayer(prisma, userId, { competitionId, roundId, entrantId: pickFor, teamId: text(formData, "teamId") });
    if (!result.ok) return { error: result.error };
    revalidatePath(`/c/${competitionId}`);
    redirect(`/c/${competitionId}/manage`);
  }

  const entrant = await requireEntrant(competitionId);
  const card = text(formData, "card");
  const result = await submitPick(prisma, entrant.id, {
    competitionId, roundId, card: card || null, teamId: formData.get("teamId"), secondTeamId: formData.get("secondTeamId"),
  });
  if (!result.ok) return { error: result.error };

  // Sitting out leaves no pick to confirm, so no receipt.
  const resendKey = process.env.AUTH_RESEND_KEY;
  const emailFrom = process.env.AUTH_EMAIL_FROM;
  if (card !== "ABSTAIN" && resendKey && emailFrom) {
    await sendPickReceipt(prisma, createResendMailer(resendKey, emailFrom), await siteUrl(), entrant.id, roundId);
  }
  revalidatePath(`/c/${competitionId}`);
  redirect(`/c/${competitionId}`);
}

// ── Organiser ──

/** Runs an organiser action and refreshes the league's pages. */
async function organise(
  competitionId: string, run: (userId: string) => Promise<{ ok: true } | { ok: false; error: string }>, done?: string,
): Promise<FormState> {
  const { userId } = await requireOrganizer(competitionId);
  const result = await run(userId);
  if (!result.ok) return { error: result.error };
  revalidatePath(`/c/${competitionId}`, "layout");
  return done ? { done } : null;
}

export async function renameCompetitionAction(competitionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return organise(competitionId, (id) =>
    renameCompetition(prisma, id, { competitionId, name: formData.get("name"), cause: text(formData, "cause") }), "Saved.");
}

export async function closeJoiningAction(competitionId: string): Promise<FormState> {
  return organise(competitionId, (id) => closeJoining(prisma, id, { competitionId }));
}

export async function removeEntrantAction(competitionId: string, entrantId: string): Promise<FormState> {
  return organise(competitionId, (id) => removeEntrant(prisma, id, { competitionId, entrantId }));
}

export async function configureRulesAction(competitionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return organise(competitionId, (id) => configureRules(prisma, id, {
    competitionId,
    allowTeamReuse: formData.get("reuse") === "on",
    cards: EXTRA_KEYS.filter((k) => formData.get(k) === "on").map((k) => ({ cardType: k, walletCount: Number(formData.get(`${k}_count`) ?? 1) })),
    cardsDisabledBelowEntrants: text(formData, "cutoff") || null,
  }), "Saved. Everyone sees the new rules now.");
}

export async function deleteCompetitionAction(competitionId: string): Promise<FormState> {
  const { userId } = await requireOrganizer(competitionId);
  const result = await deleteCompetition(prisma, userId, { competitionId });
  if (!result.ok) return { error: result.error };
  redirect("/");
}

export async function setEntrantPaidAction(competitionId: string, entrantId: string, hasPaid: boolean): Promise<FormState> {
  return organise(competitionId, (id) => setEntrantPaid(prisma, id, { competitionId, entrantId, hasPaid }));
}

export async function setSettlementNoteAction(competitionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return organise(competitionId, (id) => setSettlementNote(prisma, id, { competitionId, note: formData.get("note") }), "Saved.");
}

export async function addPlayerAction(competitionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData, "name");
  return organise(competitionId, (id) => addPlayer(prisma, id, { competitionId, name }), `${name.trim()} is in.`);
}

export async function createReturnLinkAction(competitionId: string, entrantId: string): Promise<{ url: string } | { error: string }> {
  const { userId } = await requireOrganizer(competitionId);
  const result = await createReturnLink(prisma, userId, { competitionId, entrantId });
  return result.ok ? { url: `${await siteUrl()}/back-in/${result.data.token}` } : { error: result.error };
}

// ── You ──

export async function setDisplayNameAction(competitionId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const entrant = await requireEntrant(competitionId);
  const result = await setDisplayName(prisma, entrant.userId, { entrantId: entrant.id, displayName: formData.get("displayName") });
  if (!result.ok) return { error: result.error };
  revalidatePath(`/c/${competitionId}`, "layout");
  return { done: "Saved." };
}

/** The account, or with a competitionId the player in that league, guest or not. */
async function currentUserId(competitionId?: string): Promise<string> {
  return competitionId ? (await requireEntrant(competitionId)).userId : (await requireUser()).id;
}

export async function savePushSubscriptionAction(sub: PushDetails, competitionId?: string): Promise<boolean> {
  return savePush(prisma, await currentUserId(competitionId), sub);
}

export async function removePushSubscriptionAction(endpoint: string, competitionId?: string): Promise<void> {
  if (typeof endpoint !== "string" || !endpoint) return;
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: await currentUserId(competitionId) } });
}

export async function hasPushSubscriptionAction(endpoint: string, competitionId?: string): Promise<boolean> {
  if (typeof endpoint !== "string" || !endpoint) return false;
  return (await prisma.pushSubscription.count({ where: { endpoint, userId: await currentUserId(competitionId) } })) > 0;
}

export async function deleteAccountAction(): Promise<void> {
  const user = await requireUser();
  const localUser = await prisma.user.findUnique({ where: { id: user.id }, select: { clerkId: true } });

  if (!localUser?.clerkId) redirect("/");
  await deleteAccount(prisma, user.id, localUser.clerkId);
  if (!(await retryDeletion(prisma, localUser.clerkId))) redirect("/deleting");
  redirect("/");
}

export async function exportUserDataAction(competitionId?: string): Promise<string> {
  return JSON.stringify(await exportUserData(prisma, await currentUserId(competitionId)), null, 2);
}
