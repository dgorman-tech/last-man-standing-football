import { expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { truncateAll } from "./factories";

it.each(["postgres", "lms_dev", "lms_test", "lms_test_" + "a".repeat(32)])("refuses to reset %s", async (name) => {
  const execute = vi.fn();
  const client = { $queryRaw: async () => [{ name }], $executeRawUnsafe: execute };
  await expect(truncateAll(client as unknown as PrismaClient)).rejects.toThrow("Refusing");
  expect(execute).not.toHaveBeenCalled();
});
