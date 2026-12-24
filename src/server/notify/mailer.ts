// Transactional messages via the Resend REST API.
export type EmailMessage = { to: string; subject: string; html: string; text: string };

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

export function createResendMailer(apiKey: string, from: string): Mailer {
  return {
    async send(message: EmailMessage): Promise<void> {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      });
      if (!res.ok) {
        throw new Error(`Resend ${res.status}`);
      }
    },
  };
}

export type FakeMailer = Mailer & { sent: EmailMessage[] };

// For tests and local dev: records messages instead of sending.
export function createFakeMailer(): FakeMailer {
  const sent: EmailMessage[] = [];
  return {
    sent,
    async send(message: EmailMessage): Promise<void> {
      sent.push(message);
    },
  };
}
