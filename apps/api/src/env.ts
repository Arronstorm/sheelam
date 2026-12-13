import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Load the monorepo-root .env (if present) before anything reads process.env.
const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const isProd = process.env.NODE_ENV === "production";
const secret = process.env.BETTER_AUTH_SECRET;
if (isProd && (!secret || secret.length < 32)) {
  throw new Error("BETTER_AUTH_SECRET must be set to a random string of 32+ characters in production");
}

export const env = {
  isProd,
  port: Number(process.env.API_PORT ?? 4000),
  host: process.env.API_HOST || "127.0.0.1",
  databaseUrl: process.env.DATABASE_URL || undefined,
  authSecret: secret || "dev-only-secret-do-not-use-in-production-0123456789",
  authUrl: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  /** Header with the visitor's real IP from a trusted proxy, e.g. cf-connecting-ip. */
  clientIpHeader: process.env.CLIENT_IP_HEADER?.trim().toLowerCase() || undefined,
  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY || undefined,
    privateKey: process.env.VAPID_PRIVATE_KEY || undefined,
    subject: process.env.VAPID_SUBJECT || "mailto:hello@sheelam.app",
  },
  /** Telegram check-in bot. Webhook mode when TELEGRAM_WEBHOOK_SECRET is set, otherwise long polling (development). */
  telegram: process.env.TELEGRAM_BOT_TOKEN
    ? { token: process.env.TELEGRAM_BOT_TOKEN, webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || undefined }
    : null,
  /** Password-reset emails through Resend. Without it, reset links go to Telegram only (if linked). */
  resend:
    process.env.RESEND_API_KEY && process.env.EMAIL_FROM
      ? { apiKey: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM }
      : null,
};
