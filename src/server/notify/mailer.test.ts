import { describe, it, expect, vi, afterEach } from "vitest";
import { createResendMailer, createFakeMailer } from "./mailer";

afterEach(() => vi.unstubAllGlobals());

describe("createFakeMailer", () => {
  it("records sent messages", async () => {
    const mailer = createFakeMailer();
    await mailer.send({ to: "a@example.test", subject: "Hi", html: "<p>Hi</p>", text: "Hi" });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe("a@example.test");
  });
});

describe("createResendMailer", () => {
  it("POSTs to the Resend API with the from address and auth header", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, text: async () => "" });
    vi.stubGlobal("fetch", fetchFn);
    await createResendMailer("key", "LMS <mail@example.test>").send({
      to: "x@example.test", subject: "S", html: "<p>H</p>", text: "H",
    });
    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, opts] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(opts.headers.Authorization).toBe("Bearer key");
    expect(JSON.parse(opts.body).from).toBe("LMS <mail@example.test>");
  });

  it("throws with status only on a non-OK response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 422, text: async () => "bad from" }));
    await expect(
      createResendMailer("key", "bad").send({ to: "x@example.test", subject: "S", html: "H", text: "H" }),
    ).rejects.toThrow(/^Resend 422$/);
  });
});
