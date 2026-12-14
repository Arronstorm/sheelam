import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull, passwordResetRequests, telegramLinks, type DB } from "@sheelam/db";
import { RESET_LINK_SECONDS, type Auth } from "./auth";
import type { Mailer } from "./mailer";
import { escapeHtml, type TelegramSender } from "./notify";
import { isBlocked } from "./status";

/** The ways "Forgot password" can help someone, or null when it's off. */
export interface ResetOptions {
  /** Reset links are emailed */
  email: boolean;
  /** Reset links go to the person's linked Telegram chat */
  telegram: boolean;
  /** Requests show in the admin portal, so an admin can send a link by hand */
  admin: boolean;
}

export function resetOptions(mailer?: Mailer, telegram?: TelegramSender, admin = false): ResetOptions | null {
  const o = { email: !!mailer, telegram: !!telegram, admin };
  return o.email || o.telegram || o.admin ? o : null;
}

/**
 * Delivers a password-reset link by email and to the user's linked Telegram chat,
 * whichever are set up. With admin help on, the request is also recorded for the
 * admin portal, marked with where the link went (or that it couldn't be sent).
 * Failures are logged, never shown, so the response can't reveal whether an account exists.
 */
export function createResetSender(db: DB, opts: { mailer?: Mailer; telegram?: TelegramSender; admin?: boolean }) {
  if (!resetOptions(opts.mailer, opts.telegram, opts.admin)) return undefined;
  return async (to: { id: string; email: string; name: string }, url: string) => {
    // Blocked accounts can't sign in, so a new password wouldn't help them.
    if (await isBlocked(db, to.id)) return;
    const sent: string[] = [];
    if (opts.mailer) {
      const text = `Hi ${to.name},\n\nSomeone (hopefully you) asked to reset your Sheelam password. Open this link within an hour to choose a new one:\n\n${url}\n\nIf it wasn't you, ignore this message. Your password stays the same.`;
      const html = `<p>Hi ${escapeHtml(to.name)},</p><p>Someone (hopefully you) asked to reset your Sheelam password. This link works for an hour:</p><p><a href="${escapeHtml(url)}">Choose a new password</a></p><p>If it wasn't you, ignore this email. Your password stays the same.</p>`;
      try {
        await opts.mailer.send(to.email, "Reset your Sheelam password", text, html);
        sent.push("email");
      } catch (err) {
        console.error("Reset email failed:", (err as Error).message);
      }
    }
    if (opts.telegram) {
      const [link] = await db.select().from(telegramLinks).where(eq(telegramLinks.userId, to.id));
      if (link) {
        const res = await opts.telegram
          .sendMessage(link.chatId, `🔑 <b>Reset your Sheelam password</b>\n\nThis link works for an hour:\n${escapeHtml(url)}\n\nIf it wasn't you, ignore this message.`, { parse_mode: "HTML", disable_web_page_preview: true })
          .catch((err) => console.error("Reset Telegram message failed:", (err as Error).message));
        if (res?.ok) sent.push("telegram");
      }
    }
    if (opts.admin) await recordResetRequest(db, to.id, sent.length ? sent.join("+") : null);
  };
}

/** One open request per person: asking again within a day updates it instead of adding another. */
async function recordResetRequest(db: DB, userId: string, sentVia: string | null) {
  const dayAgo = new Date(Date.now() - 24 * 3600_000);
  const [open] = await db
    .select({ id: passwordResetRequests.id })
    .from(passwordResetRequests)
    .where(and(eq(passwordResetRequests.userId, userId), isNull(passwordResetRequests.handledAt), gt(passwordResetRequests.createdAt, dayAgo)))
    .orderBy(desc(passwordResetRequests.createdAt))
    .limit(1);
  if (open) await db.update(passwordResetRequests).set({ sentVia, createdAt: new Date() }).where(eq(passwordResetRequests.id, open.id));
  else await db.insert(passwordResetRequests).values({ userId, sentVia });
}

/**
 * A one-time reset link, made by an admin (or the reset-link script) for someone who is
 * locked out. It works once, for an hour, and the person picks the new password themselves.
 */
export async function createResetLink(auth: Auth, userId: string, webOrigin: string) {
  const ctx = await auth.$context;
  const token = randomBytes(18).toString("base64url"); // 24 characters, like Better Auth's own
  const expiresAt = new Date(Date.now() + RESET_LINK_SECONDS * 1000);
  await ctx.internalAdapter.createVerificationValue({ value: userId, identifier: `reset-password:${token}`, expiresAt });
  return { url: `${webOrigin}/reset-password?token=${token}`, expiresAt };
}
