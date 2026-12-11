
/** The part of the Telegram Bot API Sheelam uses for sending. */
export interface TelegramSender {
  sendMessage(chatId: string, text: string, extra?: Record<string, unknown>): Promise<{ ok: boolean; blocked: boolean }>;
}

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
