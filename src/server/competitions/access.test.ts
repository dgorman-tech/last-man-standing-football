import { describe, it, expect, vi, beforeEach } from "vitest";

// redirect() normally throws a NEXT_REDIRECT control-flow error that Next's
// framework catches. We simulate that here so requireUser/requireEntrant/
// requireOrganizer short-circuit the same way they would in production,
// instead of falling through to code that assumes a session/entrant exists.
class MockRedirectError extends Error {
  constructor(public path: string) {
    super(`NEXT_REDIRECT:${path}`);
  }
}
const mockRedirect = vi.fn((path: string) => {
  throw new MockRedirectError(path);
});
vi.mock("next/navigation", () => ({ redirect: (path: string) => mockRedirect(path) }));

const mockAuth = vi.fn();
const mockCurrentUser = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => mockAuth(),
  currentUser: () => mockCurrentUser(),
}));

const mockUserFindUnique = vi.fn();
const mockUserUpsert = vi.fn();
const mockEntrantFindUnique = vi.fn();
const mockCompetitionFindUnique = vi.fn();
vi.mock("@/lib/db", () => ({
  prisma: {
    pendingDeletion: { findUnique: async () => null },
    user: {
      findUnique: (...args: unknown[]) => mockUserFindUnique(...args),
      upsert: (...args: unknown[]) => mockUserUpsert(...args),
    },
    entrant: { findUnique: (...args: unknown[]) => mockEntrantFindUnique(...args) },
    competition: { findUnique: (...args: unknown[]) => mockCompetitionFindUnique(...args) },
  },
}));

const mockGuestEntrant = vi.fn();
vi.mock("@/server/guests/session", () => ({ guestEntrant: (id: string) => mockGuestEntrant(id) }));

import { requireUser, requireEntrant, requireOrganizer } from "./access";

describe("requireUser", () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockAuth.mockReset();
    mockCurrentUser.mockReset();
    mockUserFindUnique.mockReset();
    mockUserUpsert.mockReset();
  });

  it("the local demo cannot impersonate an account and is ignored in production", async () => {
    try {
      vi.stubEnv("LMS_GUEST_DEMO", "1");
      vi.stubEnv("NODE_ENV", "development");
      await expect(requireUser()).rejects.toThrow(MockRedirectError);
      expect(mockAuth).not.toHaveBeenCalled();
      vi.stubEnv("NODE_ENV", "production");
      mockAuth.mockResolvedValue({ userId: "real" });
      mockUserFindUnique.mockResolvedValue({ id: "member" });
      expect(await requireUser()).toEqual({ id: "member" });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("returns the local user id when a Clerk session already has a matching row", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue({ id: "user-1" });

    const result = await requireUser();

    expect(result).toEqual({ id: "user-1" });
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(mockCurrentUser).not.toHaveBeenCalled();
  });

  it("claims/creates a local row by email on first sight of a Clerk user", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue(null);
    mockCurrentUser.mockResolvedValue({
      primaryEmailAddress: { verification: { status: "verified" }, emailAddress: "a@example.test" },
      emailAddresses: [],
      firstName: "A",
      lastName: null,
      imageUrl: null,
    });
    mockUserUpsert.mockResolvedValue({ id: "user-1" });

    const result = await requireUser();

    expect(result).toEqual({ id: "user-1" });
    expect(mockUserUpsert).toHaveBeenCalledWith({
      where: { email: "a@example.test", OR: [{ clerkId: null }, { clerkId: "clerk-1" }], deletedAt: null },
      update: { clerkId: "clerk-1" },
      create: { email: "a@example.test", clerkId: "clerk-1", name: "A", image: null },
      select: { id: true },
    });
  });

  it("does not attach a second identity to a linked email", async () => {
    mockAuth.mockResolvedValue({ userId: "second" });
    mockUserFindUnique.mockResolvedValue(null);
    mockCurrentUser.mockResolvedValue({ primaryEmailAddress: { verification: { status: "verified" }, emailAddress: "taken@example.test" } });
    mockUserUpsert.mockRejectedValue({ code: "P2002" });
    await expect(requireUser()).rejects.toThrow(MockRedirectError);
    expect(mockUserFindUnique).toHaveBeenLastCalledWith({ where: { clerkId: "second" }, select: { id: true } });
  });

  it("never claims a player by unverified email", async () => {
    mockAuth.mockResolvedValue({ userId: "new" });
    mockUserFindUnique.mockResolvedValue(null);
    mockCurrentUser.mockResolvedValue({ primaryEmailAddress: { emailAddress: "someone@example.test" } });
    await expect(requireUser()).rejects.toThrow(MockRedirectError);
    expect(mockUserUpsert).not.toHaveBeenCalled();
  });

  it("redirects to sign-in when there is no Clerk session", async () => {
    mockAuth.mockResolvedValue({ userId: null });

    await expect(requireUser()).rejects.toThrow(MockRedirectError);
    expect(mockRedirect).toHaveBeenCalledWith("/sign-in");
  });

  it("redirects to sign-in when a Clerk session has no resolvable email", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue(null);
    mockCurrentUser.mockResolvedValue({ primaryEmailAddress: null, emailAddresses: [] });

    await expect(requireUser()).rejects.toThrow(MockRedirectError);
    expect(mockRedirect).toHaveBeenCalledWith("/sign-in");
    expect(mockUserUpsert).not.toHaveBeenCalled();
  });
});

describe("requireEntrant", () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockAuth.mockReset();
    mockUserFindUnique.mockReset();
    mockEntrantFindUnique.mockReset();
    mockGuestEntrant.mockReset().mockResolvedValue(null);
  });

  it("returns the entrant when the user is a member of the competition", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue({ id: "user-1" });
    const entrant = { id: "entrant-1", competitionId: "comp-1", userId: "user-1" };
    mockEntrantFindUnique.mockResolvedValue(entrant);

    const result = await requireEntrant("comp-1");

    expect(result).toBe(entrant);
    expect(mockEntrantFindUnique).toHaveBeenCalledWith({
      where: { competitionId_userId: { competitionId: "comp-1", userId: "user-1" } },
    });
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("sends someone who isn't in the league to the way back in", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue({ id: "user-1" });
    mockEntrantFindUnique.mockResolvedValue(null);

    await expect(requireEntrant("comp-1")).rejects.toThrow(MockRedirectError);
    expect(mockRedirect).toHaveBeenCalledWith("/return/comp-1");
  });

  it("lets a guest in on their cookie without an account", async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const guest = { id: "entrant-2", competitionId: "comp-1", userId: "guest-1" };
    mockGuestEntrant.mockResolvedValue(guest);
    expect(await requireEntrant("comp-1")).toBe(guest);
    expect(mockEntrantFindUnique).not.toHaveBeenCalled();
  });

  it("prefers the account over a guest cookie on the same phone", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue({ id: "user-1" });
    const entrant = { id: "entrant-1" };
    mockEntrantFindUnique.mockResolvedValue(entrant);
    mockGuestEntrant.mockResolvedValue({ id: "entrant-2" });
    expect(await requireEntrant("comp-1")).toBe(entrant);
  });

  it("asks for a name and PIN when there is no session at all", async () => {
    mockAuth.mockResolvedValue({ userId: null });

    await expect(requireEntrant("comp-1")).rejects.toThrow(MockRedirectError);
    expect(mockRedirect).toHaveBeenCalledWith("/return/comp-1");
    expect(mockEntrantFindUnique).not.toHaveBeenCalled();
  });
});

describe("requireOrganizer", () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockAuth.mockReset();
    mockUserFindUnique.mockReset();
    mockCompetitionFindUnique.mockReset();
  });

  it("returns the user id when they organize the competition", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-organizer-1" });
    mockUserFindUnique.mockResolvedValue({ id: "organizer-1" });
    mockCompetitionFindUnique.mockResolvedValue({ organizerId: "organizer-1" });

    const result = await requireOrganizer("comp-1");

    expect(result).toEqual({ userId: "organizer-1" });
    expect(mockCompetitionFindUnique).toHaveBeenCalledWith({
      where: { id: "comp-1" },
      select: { organizerId: true },
    });
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("redirects home when the competition does not exist", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue({ id: "user-1" });
    mockCompetitionFindUnique.mockResolvedValue(null);

    await expect(requireOrganizer("comp-1")).rejects.toThrow(MockRedirectError);
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("redirects home when the user is not the organizer", async () => {
    mockAuth.mockResolvedValue({ userId: "clerk-1" });
    mockUserFindUnique.mockResolvedValue({ id: "not-the-organizer" });
    mockCompetitionFindUnique.mockResolvedValue({ organizerId: "organizer-1" });

    await expect(requireOrganizer("comp-1")).rejects.toThrow(MockRedirectError);
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("redirects to sign-in before checking organizer status when there is no session", async () => {
    mockAuth.mockResolvedValue({ userId: null });

    await expect(requireOrganizer("comp-1")).rejects.toThrow(MockRedirectError);
    expect(mockRedirect).toHaveBeenCalledWith("/sign-in");
    expect(mockCompetitionFindUnique).not.toHaveBeenCalled();
  });
});
