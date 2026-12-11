import { eq, telegramLinks, type DB } from "@sheelam/db";
import type { Mailer } from "./mailer";
import { escapeHtml, type TelegramSender } from "./notify";

export type ResetChannel = "email" | "telegram" | "both";

/** Which ways a reset link can be delivered, or null when "Forgot password" is off. */
export function resetChannel(mailer?: Mailer, telegram?: TelegramSender): ResetChannel | null {
  return mailer && telegram ? "both" : mailer ? "email" : telegram ? "telegram" : null;
}

/**
 * Delivers a password-reset link by email (if configured) and to the user's
 * linked Telegram chat (if any). Failures are logged, never shown, so the
 * response can't reveal whether an account exists.
 */
export function createResetSender(db: DB, opts: { mailer?: Mailer; telegram?: TelegramSender }) {
  if (!resetChannel(opts.mailer, opts.telegram)) return undefined;
  return async (to: { id: string; email: string; name: string }, url: string) => {
    const text = `Hi ${to.name},\n\nSomeone (hopefully you) asked to reset your Sheelam password. Open this link within an hour to choose a new one:\n\n${url}\n\nIf it wasn't you, ignore this message. Your password stays the same.`;
    if (opts.mailer) {
      const html = `<p>Hi ${escapeHtml(to.name)},</p><p>Someone (hopefully you) asked to reset your Sheelam password. This link works for an hour:</p><p><a href="${escapeHtml(url)}">Choose a new password</a></p><p>If it wasn't you, ignore this email. Your password stays the same.</p>`;
      await opts.mailer.send(to.email, "Reset your Sheelam password", text, html).catch((err) => console.error("Reset email failed:", (err as Error).message));
    }
    if (opts.telegram) {
      const [link] = await db.select().from(telegramLinks).where(eq(telegramLinks.userId, to.id));
      if (link) {
        await opts.telegram
          .sendMessage(link.chatId, `🔑 <b>Reset your Sheelam password</b>\n\nThis link works for an hour:\n${escapeHtml(url)}\n\nIf it wasn't you, ignore this message.`, { parse_mode: "HTML", disable_web_page_preview: true })
          .catch((err) => console.error("Reset Telegram message failed:", (err as Error).message));
      }
    }
  };
}
