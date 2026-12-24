import { expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { truncateAll } from "@/test/factories";
import { getOptionalUser } from "@/server/competitions/access";
import { deleteAccount } from "./deleteAccount";
import { retryDeletion, retryDueDeletions } from "./retryDeletion";

const erase = vi.hoisted(() => vi.fn());
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: "user_demo" }),
  clerkClient: async () => ({ users: { deleteUser: erase } }),
  currentUser: () => { throw new Error("Unexpected attempt to provision user"); },
}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));

it("blocks provisioning after timeout and retries independently", async () => {
  await truncateAll(prisma);
  const clerkId = "user_demo";
  const user = await prisma.user.create({ data: { clerkId, email: "demo@example.test" } });
  await deleteAccount(prisma, user.id, clerkId);
  erase.mockRejectedValueOnce(new Error("timeout"));
  expect(await retryDeletion(prisma, clerkId)).toBe(false);
  await expect(getOptionalUser()).rejects.toThrow("/deleting");
  await prisma.pendingDeletion.updateMany({ data: { retryAt: new Date(0) } });
  await retryDueDeletions(prisma);
  expect(erase).toHaveBeenCalledTimes(2);
  expect(await prisma.pendingDeletion.count()).toBe(0);
  expect(await prisma.user.count()).toBe(1);
  expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({ clerkId: null, name: null, deletedAt: expect.any(Date) });
});

it("accepts an already deleted provider account after a lost response", async () => {
  await truncateAll(prisma);
  const clerkId = "user_gone";
  await prisma.pendingDeletion.create({ data: { clerkId } });
  expect(await retryDeletion(prisma, clerkId, vi.fn().mockRejectedValue({ status: 404 }))).toBe(true);
  expect(await prisma.pendingDeletion.count()).toBe(0);
});
