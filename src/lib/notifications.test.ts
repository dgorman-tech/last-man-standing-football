import { describe, it, expect } from "vitest";
import { reminderEmail, receiptEmail } from "./notifications";

describe("reminderEmail", () => {
  it("renders subject, text and html for a BST date", () => {
    const email = reminderEmail({
      competitionName: "The Red Lion", week: 3,
      picksLockAt: new Date("2026-08-15T14:00:00Z"), pickUrl: "https://lms.example.test/c/1/pick",
    });
    expect(email.subject).toBe("Pick for week 3: The Red Lion");
    expect(email.text).toContain("15:00 UK"); // BST = UTC+1, labelled
    expect(email.html).toContain("https://lms.example.test/c/1/pick");
  });

  it("formats a GMT (winter) date correctly", () => {
    const email = reminderEmail({
      competitionName: "X", week: 20,
      picksLockAt: new Date("2027-01-02T14:00:00Z"), pickUrl: "u",
    });
    expect(email.text).toContain("14:00 UK"); // GMT = UTC+0, labelled
  });

  it("escapes HTML in competitionName but leaves the text version raw", () => {
    const email = reminderEmail({
      competitionName: "<img src=x onerror=alert(1)>", week: 1,
      picksLockAt: new Date("2026-08-15T14:00:00Z"), pickUrl: "u",
    });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;img");
    expect(email.text).toContain("<img"); // text is not HTML
  });
});

describe("receiptEmail", () => {
  it("escapes HTML in teamName and competitionName", () => {
    const email = receiptEmail({
      competitionName: "<b>C</b>", teamName: "<i>T</i>", week: 5,
      picksLockAt: new Date("2026-08-15T14:00:00Z"), changeUrl: "u",
    });
    expect(email.html).not.toContain("<b>");
    expect(email.html).not.toContain("<i>");
    expect(email.html).toContain("&lt;b&gt;");
    expect(email.subject).toBe("You picked <i>T</i> for week 5"); // subject is not HTML
  });
});
