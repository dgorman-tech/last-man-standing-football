import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Webhook } from "svix";
import { prisma } from "@/lib/db";
import { deleteAccount } from "@/server/account/deleteAccount";

interface ClerkUserEvent {
  type: string;
  data: {
    id: string;
    email_addresses?: { id: string; email_address: string }[];
    primary_email_address_id?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    image_url?: string | null;
  };
}

export async function POST(req: Request): Promise<Response> {
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[clerk webhook] CLERK_WEBHOOK_SECRET not configured");
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }

  const headerList = await headers();
  const svixId = headerList.get("svix-id");
  const svixTimestamp = headerList.get("svix-timestamp");
  const svixSignature = headerList.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: "missing svix headers" }, { status: 400 });
  }

  const body = await req.text();
  let event: ClerkUserEvent;
  try {
    event = new Webhook(secret).verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    }) as ClerkUserEvent;
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  const clerkId = event.data.id;

  if (!clerkId || typeof clerkId !== "string") return NextResponse.json({ error: "missing identity" }, { status: 400 });

  if (event.type === "user.updated") {
    const primaryEmail =
      event.data.email_addresses?.find((e) => e.id === event.data.primary_email_address_id)?.email_address ??
      event.data.email_addresses?.[0]?.email_address;
    const name = [event.data.first_name, event.data.last_name].filter(Boolean).join(" ") || null;
    await prisma.user.updateMany({
      where: { clerkId },
      data: { ...(primaryEmail ? { email: primaryEmail } : {}), name, image: event.data.image_url ?? null },
    });
  }

  if (event.type === "user.deleted") {
    await prisma.pendingDeletion.deleteMany({ where: { clerkId } });
    // Safety net for deletions initiated outside our app (e.g. the Clerk
    // dashboard). Our own deleteAccountAction already tombstones the row
    // before asking Clerk to delete the user, so this is a no-op for
    // app-initiated deletions — the deletedAt check keeps it idempotent.
    const user = await prisma.user.findUnique({ where: { clerkId }, select: { id: true, deletedAt: true } });
    if (user && !user.deletedAt) {
      await deleteAccount(prisma, user.id);
    }
  }

  return NextResponse.json({ received: true });
}
