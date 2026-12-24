import { expect, it } from "vitest";
import { inviteText, nameList, payNudge, pickNudge, whatsappUrl } from "./nudge";

it("lists names naturally and caps a long list", () => {
  expect(nameList(["Al"])).toBe("Al");
  expect(nameList(["Al", "Bo", "Cy"])).toBe("Al, Bo and Cy");
  expect(nameList(Array.from({ length: 45 }, (_, i) => `P${i}`))).toMatch(/and 5 more$/);
});
it("messages carry no currency", () => {
  const url = "https://x.test/c/1";
  const all = [
    pickNudge({ league: "L", names: ["Al"], locks: "Saturday", url }), payNudge({ league: "L", names: ["Al"], cause: "New kit", url }),
    inviteText({ league: "L", cause: null, locks: null, url }),
  ].join();
  expect(all).not.toMatch(/[£€$]/);
  expect(all).not.toContain("null");
});
it("encodes names safely into the WhatsApp link", () => {
  expect(whatsappUrl("Tom & Jo #1\n?")).toBe("https://wa.me/?text=Tom%20%26%20Jo%20%231%0A%3F");
});
