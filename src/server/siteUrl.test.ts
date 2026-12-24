import { afterEach, expect, it, vi } from "vitest";
import { siteUrl } from "./siteUrl";

afterEach(() => vi.unstubAllEnvs());

it("requires a configured origin for production recovery links", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
  await expect(siteUrl()).rejects.toThrow("NEXT_PUBLIC_APP_URL");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.test/");
  expect(await siteUrl()).toBe("https://example.test");
});
