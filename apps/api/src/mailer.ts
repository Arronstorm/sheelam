/** Sends email through Resend's HTTP API (https://resend.com). Swapped for a fake in tests. */
export interface Mailer {
  send(to: string, subject: string, text: string, html: string): Promise<void>;
}

export function createResendMailer(apiKey: string, from: string): Mailer {
  return {
    async send(to, subject, text, html) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Resend: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    },
  };
}
