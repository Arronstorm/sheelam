import { env } from "./env";
import { serve } from "@hono/node-server";
import { createDb } from "@sheelam/db";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { createWebPushSender, loadVapidKeys } from "./push";
import { createResendMailer } from "./mailer";
import { startReminderScheduler } from "./reminders";
import { createResetSender, resetOptions } from "./reset";
import { BOT_COMMANDS, createTelegramBot, runTelegramReminderTick, startTelegramPolling } from "./telegram";

const db = await createDb({ url: env.databaseUrl });
const telegram = env.telegram ? createTelegramBot(env.telegram.token) : undefined;
const mailer = env.resend ? createResendMailer(env.resend.apiKey, env.resend.from) : undefined;
const admin = env.adminEmails.length > 0;
const passwordReset = resetOptions(mailer, telegram, admin);
const auth = createAuth(db, {
  secret: env.authSecret,
  baseURL: env.authUrl,
  trustedOrigins: [env.webOrigin],
  clientIpHeader: env.clientIpHeader,
  limits: env.limits,
  sendResetLink: passwordReset ? createResetSender(db, { mailer, telegram, admin }) : undefined,
});
if (env.isProd && !(env.vapid.publicKey && env.vapid.privateKey)) {
  throw new Error("Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in production (npx web-push generate-vapid-keys)");
}
const push = createWebPushSender(loadVapidKeys(env.vapid), env.vapid.subject);
const telegramUsername = telegram ? (await telegram.getMe()).username : undefined;
const app = createApp(db, auth, {
  log: !env.isProd,
  push,
  webOrigin: env.webOrigin,
  telegram,
  telegramUsername,
  telegramWebhookSecret: env.telegram?.webhookSecret,
  passwordReset,
  adminEmails: env.adminEmails,
});
startReminderScheduler(db, push, telegram ? [(now, sent) => runTelegramReminderTick(db, telegram, now, sent)] : []);
await telegram?.setMyCommands?.(BOT_COMMANDS).catch(() => {});
if (telegram && env.telegram?.webhookSecret) {
  await telegram.setWebhook(`${env.webOrigin}/api/telegram/webhook`, env.telegram.webhookSecret);
  console.log(`Telegram bot @${telegramUsername} (webhook)`);
} else if (telegram) {
  startTelegramPolling(db, telegram, env.webOrigin);
  console.log(`Telegram bot @${telegramUsername} (long polling)`);
}

// Only the website talks to the API, so it listens on this machine only.
serve({ fetch: app.fetch, port: env.port, hostname: env.host }, (info) => {
  console.log(`Sheelam API on http://localhost:${info.port} (db: ${env.databaseUrl ? "postgres" : "embedded pglite"}, password reset: ${passwordReset ? Object.entries(passwordReset).filter(([, on]) => on).map(([k]) => k).join(" + ") : "off"}, admins: ${env.adminEmails.length})`);
});
