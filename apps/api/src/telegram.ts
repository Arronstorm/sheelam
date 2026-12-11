import { summarize, type EntryLike, type ISODate } from "@sheelam/core";
import { and, asc, entries, eq, habits, isNull, lt, sql, telegramChatClaims, telegramLinkCodes, telegramLinks, type DB } from "@sheelam/db";
import { timezoneSchema } from "@sheelam/validators";
import { Hono } from "hono";
import { escapeHtml, type TelegramSender } from "./notify";
import { localNow, reminderFor } from "./reminders";
import { randomCode, readJson, type Vars } from "./shared";

/* ---------- Bot API client (plain fetch) ---------- */

type InlineKeyboard = ({ text: string; callback_data: string } | { text: string; url: string })[][];

export interface TelegramUpdate {
  update_id: number;
  message?: { message_id: number; chat: { id: number; type: string }; from?: { username?: string; first_name?: string }; text?: string };
  callback_query?: { id: string; data?: string; from: { id: number }; message?: { message_id: number; chat: { id: number } } };
}

export interface TelegramBot extends TelegramSender {
  editMessageText(chatId: string, messageId: number, text: string, extra?: Record<string, unknown>): Promise<{ ok: boolean; blocked: boolean }>;
  answerCallbackQuery(id: string, text?: string): Promise<void>;
  getUpdates(offset: number, timeoutSec: number): Promise<TelegramUpdate[]>;
  setWebhook(url: string, secretToken: string): Promise<void>;
  deleteWebhook(): Promise<void>;
  getMe(): Promise<{ username: string }>;
  /** The command list Telegram shows in the menu button */
  setMyCommands?(commands: { command: string; description: string }[]): Promise<void>;
}

export function createTelegramBot(token: string): TelegramBot {
  async function call<T>(method: string, body: Record<string, unknown> = {}, signal?: AbortSignal) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
    return (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; result?: T; error_code?: number; description?: string };
  }
  const sent = (r: { ok: boolean; error_code?: number }) => ({ ok: r.ok, blocked: r.error_code === 403 });
  return {
    sendMessage: async (chatId, text, extra = {}) => sent(await call("sendMessage", { chat_id: chatId, text, ...extra })),
    editMessageText: async (chatId, messageId, text, extra = {}) => sent(await call("editMessageText", { chat_id: chatId, message_id: messageId, text, ...extra })),
    answerCallbackQuery: async (id, text) => void (await call("answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) })),
    getUpdates: async (offset, timeoutSec) => (await call<TelegramUpdate[]>("getUpdates", { offset, timeout: timeoutSec, allowed_updates: ["message", "callback_query"] }, AbortSignal.timeout((timeoutSec + 10) * 1000))).result ?? [],
    setWebhook: async (url, secretToken) => {
      const r = await call("setWebhook", { url, secret_token: secretToken, allowed_updates: ["message", "callback_query"] });
      if (!r.ok) throw new Error(`Telegram setWebhook failed: ${r.description}`);
    },
    deleteWebhook: async () => void (await call("deleteWebhook")),
    setMyCommands: async (commands) => void (await call("setMyCommands", { commands })),
    getMe: async () => {
      const r = await call<{ username: string }>("getMe");
      if (!r.ok || !r.result) throw new Error(`Telegram getMe failed: ${r.description ?? "check TELEGRAM_BOT_TOKEN"}`);
      return r.result;
    },
  };
}

/* ---------- What the bot says ---------- */

const LINK_CODE_MINUTES = 15;
const HTML = { parse_mode: "HTML", disable_web_page_preview: true } as const;

type HabitRow = typeof habits.$inferSelect;

async function activeHabits(db: DB, userId: string) {
  const hs = await db.select().from(habits).where(and(eq(habits.userId, userId), isNull(habits.archivedAt))).orderBy(asc(habits.position), asc(habits.createdAt));
  const es = hs.length
    ? await db.select({ habitId: entries.habitId, date: entries.date, kind: entries.kind, value: entries.value }).from(entries).where(eq(entries.userId, userId))
    : [];
  const by = new Map<string, EntryLike[]>();
  for (const { habitId, ...e } of es) (by.get(habitId) ?? by.set(habitId, []).get(habitId)!).push(e);
  return hs.map((h) => ({ habit: h, entries: by.get(h.id) ?? [] }));
}

const valueOn = (es: EntryLike[], date: ISODate) => es.filter((e) => e.date === date && e.kind === "done").reduce((n, e) => n + e.value, 0);

/** The /today message: every habit's status, and a button for each thing you can do now. */
export async function todayMessage(db: DB, userId: string, date: ISODate, webOrigin: string) {
  const rows = (await activeHabits(db, userId)).filter((r) => r.habit.startDate <= date);
  const pretty = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  if (!rows.length) return { text: `<b>${pretty}</b>\n\nNo habits yet. <a href="${webOrigin}/habits/new">Create one in Sheelam</a> 🌱`, keyboard: [] as InlineKeyboard };

  const lines: string[] = [];
  const keyboard: InlineKeyboard = [];
  for (const { habit: h, entries: es } of rows) {
    const s = summarize(h, es, date);
    const flame = s.current > 0 ? ` · 🔥 ${s.current}${s.unit === "weeks" ? "w" : ""}` : "";
    if (h.kind === "quit") {
      lines.push(`${h.emoji} ${escapeHtml(h.name)}: ${s.doneToday ? "clean today" : "slipped today"}${flame}`);
      if (s.doneToday) keyboard.push([{ text: `⚠️ I slipped: ${h.name}`, callback_data: `s:${h.id}` }]);
      continue;
    }
    const v = valueOn(es, date);
    const status = !s.dueToday && !s.doneToday ? "rest day" : s.doneToday ? "done ✅" : h.target > 1 ? `${v}/${h.target} ${h.unit ?? ""}`.trim() : "not yet";
    lines.push(`${h.emoji} ${escapeHtml(h.name)}: ${status}${flame}`);
    if (h.target > 1) {
      if (v < h.target) keyboard.push([{ text: `➕ ${h.name} (${v}/${h.target})`, callback_data: `p:${h.id}` }]);
    } else if (s.doneToday) {
      keyboard.push([{ text: `↩️ Undo ${h.name}`, callback_data: `u:${h.id}` }]);
    } else if (s.dueToday || h.schedule.type === "weekly") {
      keyboard.push([{ text: `✅ Done: ${h.name}`, callback_data: `d:${h.id}` }]);
    }
  }
  return { text: `<b>${pretty}</b>\n\n${lines.join("\n")}`, keyboard };
}

async function writeEntry(db: DB, h: HabitRow, date: ISODate, kind: "done" | "slip", value: number) {
  const where = and(eq(entries.habitId, h.id), eq(entries.date, date), eq(entries.kind, kind));
  if (value <= 0) return db.delete(entries).where(where);
  await db
    .insert(entries)
    .values({ habitId: h.id, userId: h.userId, date, kind, value })
    .onConflictDoUpdate({ target: [entries.habitId, entries.date, entries.kind], set: { value } });
}

const HELP = [
  "<b>Sheelam bot</b> 🔥",
  "/today: check in for today",
  "/streaks: your current streaks",
  "/unlink: disconnect this chat",
].join("\n");

/* ---------- Connecting from the bot's side ---------- */

/**
 * Someone who opens the bot without connecting first gets a one-time link to the
 * website. Opening it while signed in to Sheelam connects that chat to the account.
 */
async function newChatClaim(db: DB, chatId: string, username: string | null, now: Date) {
  await db.delete(telegramChatClaims).where(lt(telegramChatClaims.expiresAt, now));
  await db.delete(telegramChatClaims).where(eq(telegramChatClaims.chatId, chatId)); // only the newest link works
  const code = randomCode(20);
  await db.insert(telegramChatClaims).values({ code, chatId, username, expiresAt: new Date(now.getTime() + LINK_CODE_MINUTES * 60_000) });
  return code;
}

async function chatClaim(db: DB, code: string, now = new Date()) {
  const [c] = await db.select().from(telegramChatClaims).where(eq(telegramChatClaims.code, code));
  return c && c.expiresAt >= now ? c : null;
}

/** "Connect your account" message for a chat that isn't connected yet. */
async function sendConnectPrompt(db: DB, bot: TelegramBot, chatId: string, username: string | null, webOrigin: string, now: Date, intro: string) {
  const url = `${webOrigin}/telegram/connect?code=${await newChatClaim(db, chatId, username, now)}`;
  // Telegram only allows https links on buttons; in development the link goes in the text.
  const https = webOrigin.startsWith("https://");
  const text = `${intro}\n\nTap below to connect your Sheelam account. No account yet? You can create one there.${https ? "" : `\n${url}`}`;
  await bot.sendMessage(chatId, text, { ...HTML, ...(https ? { reply_markup: { inline_keyboard: [[{ text: "🔗 Connect your Sheelam account", url }]] } } : {}) });
}

/** Connects a chat to an account (one chat per account, one account per chat) and says hello with today's habits. */
async function linkChat(db: DB, bot: TelegramBot, l: { userId: string; chatId: string; username: string | null; timezone: string }, webOrigin: string, now: Date) {
  await db.delete(telegramLinks).where(eq(telegramLinks.chatId, l.chatId));
  await db
    .insert(telegramLinks)
    .values(l)
    .onConflictDoUpdate({ target: telegramLinks.userId, set: { chatId: l.chatId, username: l.username, timezone: l.timezone } });
  const { date } = localNow(now, l.timezone);
  const t = await todayMessage(db, l.userId, date, webOrigin);
  await bot.sendMessage(l.chatId, `Connected! 🎉 You'll get your reminders here, and you can check in without opening the app.\n\n${t.text}`, { ...HTML, reply_markup: { inline_keyboard: t.keyboard } });
}

/** Handle one update from Telegram (from the webhook or long polling). */
export async function handleUpdate(db: DB, bot: TelegramBot, update: TelegramUpdate, webOrigin: string, now = new Date()) {
  if (update.message?.text && update.message.chat.type === "private") {
    const chatId = String(update.message.chat.id);
    const [cmd, arg] = update.message.text.trim().split(/\s+/, 2) as [string, string | undefined];
    const command = cmd.toLowerCase().replace(/@.*$/, "");

    const username = update.message.from?.username ?? null;
    if (command === "/start" && arg) {
      const [code] = await db.select().from(telegramLinkCodes).where(eq(telegramLinkCodes.code, arg));
      if (!code || code.expiresAt < now) {
        await sendConnectPrompt(db, bot, chatId, username, webOrigin, now, "That link has expired.");
        return;
      }
      await db.delete(telegramLinkCodes).where(eq(telegramLinkCodes.code, arg));
      await linkChat(db, bot, { userId: code.userId, chatId, username, timezone: code.timezone }, webOrigin, now);
      return;
    }

    const [link] = await db.select().from(telegramLinks).where(eq(telegramLinks.chatId, chatId));
    if (!link) {
      await sendConnectPrompt(db, bot, chatId, username, webOrigin, now, "Hi! I'm the Sheelam bot 🔥 I help you keep your habits going: check in with one tap, see your streaks and get reminders.");
      return;
    }
    const { date } = localNow(now, link.timezone);
    if (command === "/today" || command === "/start") {
      const t = await todayMessage(db, link.userId, date, webOrigin);
      await bot.sendMessage(chatId, t.text, { ...HTML, reply_markup: { inline_keyboard: t.keyboard } });
    } else if (command === "/streaks") {
      const rows = await activeHabits(db, link.userId);
      const lines = rows.map(({ habit: h, entries: es }) => {
        const s = summarize(h, es, date);
        return `${h.emoji} ${escapeHtml(h.name)}: 🔥 ${s.current} ${s.unit} (best ${s.best})`;
      });
      await bot.sendMessage(chatId, lines.length ? `<b>Your streaks</b>\n\n${lines.join("\n")}` : "No habits yet.", HTML);
    } else if (command === "/unlink" || command === "/stop") {
      await db.delete(telegramLinks).where(eq(telegramLinks.chatId, chatId));
      await bot.sendMessage(chatId, "Disconnected. You can connect again from Sheelam's Settings anytime 👋");
    } else {
      await bot.sendMessage(chatId, HELP, HTML);
    }
    return;
  }

  const q = update.callback_query;
  if (q?.data && q.message) {
    const chatId = String(q.message.chat.id);
    const [link] = await db.select().from(telegramLinks).where(eq(telegramLinks.chatId, chatId));
    if (!link) return bot.answerCallbackQuery(q.id, "This chat isn't connected to Sheelam anymore");
    const { date } = localNow(now, link.timezone);
    const [action, habitId] = q.data.split(":") as [string, string | undefined];
    const refresh = async (prefix = "") => {
      const t = await todayMessage(db, link.userId, date, webOrigin);
      await bot.editMessageText(chatId, q.message!.message_id, prefix + t.text, { ...HTML, reply_markup: { inline_keyboard: t.keyboard } });
    };
    if (action === "t") {
      await refresh();
      return bot.answerCallbackQuery(q.id);
    }
    const [h] = habitId ? await db.select().from(habits).where(and(eq(habits.id, habitId), eq(habits.userId, link.userId))) : [];
    if (!h) return bot.answerCallbackQuery(q.id, "That habit wasn't found");
    if (h.startDate > date) return bot.answerCallbackQuery(q.id, "This habit hasn't started yet");
    const es = (await activeHabits(db, link.userId)).find((r) => r.habit.id === h.id)?.entries ?? [];

    if (h.kind === "build" && (action === "d" || action === "p" || action === "u")) {
      const v = valueOn(es, date);
      const next = action === "u" ? 0 : action === "p" ? v + 1 : Math.max(1, h.target);
      await writeEntry(db, h, date, "done", next);
      const s = summarize(h, [...es.filter((e) => !(e.date === date && e.kind === "done")), ...(next ? [{ date, kind: "done" as const, value: next }] : [])], date);
      await refresh();
      return bot.answerCallbackQuery(q.id, action === "u" ? "Undone" : s.doneToday ? `Nice! 🔥 ${s.current} ${s.current === 1 ? s.unit.slice(0, -1) : s.unit}` : `${next}/${h.target} ${h.unit ?? ""}`.trim());
    }
    if (h.kind === "quit" && action === "s") {
      const why = h.why ? `\n\n<i>Remember why: “${escapeHtml(h.why)}”</i>` : "";
      await bot.editMessageText(chatId, q.message.message_id, `Log a slip for ${h.emoji} <b>${escapeHtml(h.name)}</b> today?${why}`, {
        ...HTML,
        reply_markup: { inline_keyboard: [[{ text: "Yes, log it", callback_data: `y:${h.id}` }, { text: "No, I'm still clean 💪", callback_data: "t" }]] },
      });
      return bot.answerCallbackQuery(q.id);
    }
    if (h.kind === "quit" && action === "y") {
      const best = summarize(h, es, date).best;
      await writeEntry(db, h, date, "slip", 1);
      await refresh(`It happens. Your best streak (${best} days) and your clean days are kept. Tomorrow is a fresh start 🌱\n\n`);
      return bot.answerCallbackQuery(q.id, "Slip logged");
    }
    return bot.answerCallbackQuery(q.id);
  }
}

/* ---------- Reminders over Telegram ---------- */

export async function runTelegramReminderTick(db: DB, bot: TelegramBot, now: Date, alreadySent: Set<string>) {
  const links = await db.select().from(telegramLinks);
  if (!links.length) return { sent: 0 };
  const hs = await db.select().from(habits).where(and(isNull(habits.archivedAt), sql`${habits.reminderTime} is not null`));
  let sent = 0;
  for (const link of links) {
    const { date, time } = localNow(now, link.timezone);
    for (const h of hs.filter((x) => x.userId === link.userId && x.reminderTime === time && x.startDate <= date)) {
      const key = `tg:${link.chatId}:${h.id}:${date}`;
      if (alreadySent.has(key)) continue;
      alreadySent.add(key);
      const es = await db.select({ date: entries.date, kind: entries.kind, value: entries.value }).from(entries).where(eq(entries.habitId, h.id));
      const r = reminderFor(h, es, date);
      if (!r) continue;
      const res = await bot.sendMessage(link.chatId, `<b>${escapeHtml(r.title)}</b>\n${escapeHtml(r.body)}`, { ...HTML, reply_markup: { inline_keyboard: reminderButtons(h) } });
      if (res.ok) sent++;
      if (res.blocked) {
        await db.delete(telegramLinks).where(eq(telegramLinks.userId, link.userId));
        break;
      }
    }
  }
  return { sent };
}

/** Done (or +1) under a build habit's reminder. */
const reminderButtons = (h: HabitRow): InlineKeyboard =>
  h.kind === "build" ? [[{ text: h.target > 1 ? `➕ ${h.name}` : `✅ Done: ${h.name}`, callback_data: `${h.target > 1 ? "p" : "d"}:${h.id}` }]] : [];

/** The menu of commands Telegram shows next to the message box. */
export const BOT_COMMANDS = [
  { command: "today", description: "Today's habits, with buttons to check in" },
  { command: "streaks", description: "Your current and best streaks" },
  { command: "help", description: "What I can do" },
];

/* ---------- HTTP routes ---------- */

/** Signed-in routes: connect and disconnect Telegram. */
export function telegramRoutes(db: DB, bot?: TelegramBot, botUsername?: string, webOrigin = "") {
  const r = new Hono<Vars>();
  r.get("/telegram", async (c) => {
    const [link] = await db.select().from(telegramLinks).where(eq(telegramLinks.userId, c.get("userId")));
    return c.json({ enabled: !!botUsername, botUsername: botUsername ?? null, linked: !!link, username: link?.username ?? null });
  });
  r.post("/telegram/link", async (c) => {
    if (!botUsername) return c.json({ error: "The Telegram bot isn't set up" }, 503);
    const body = (await readJson(c)) as { timezone?: unknown } | null;
    const tz = timezoneSchema.safeParse(body?.timezone);
    const code = randomCode(16);
    await db.insert(telegramLinkCodes).values({ code, userId: c.get("userId"), timezone: tz.success ? tz.data : "Asia/Kolkata", expiresAt: new Date(Date.now() + LINK_CODE_MINUTES * 60_000) });
    return c.json({ url: `https://t.me/${botUsername}?start=${code}`, expiresInMinutes: LINK_CODE_MINUTES }, 201);
  });
  /** A connect link the bot sent: which Telegram account is it for? (Doesn't use it up.) */
  r.get("/telegram/claim/:code", async (c) => {
    const claim = await chatClaim(db, c.req.param("code"));
    if (!claim) return c.json({ error: "This link has expired. Send any message to the bot to get a new one." }, 410);
    return c.json({ username: claim.username });
  });
  /** Connect the chat from a bot link to the signed-in account. */
  r.post("/telegram/claim/:code", async (c) => {
    if (!bot) return c.json({ error: "The Telegram bot isn't set up" }, 503);
    const code = c.req.param("code");
    const claim = await chatClaim(db, code);
    if (!claim) return c.json({ error: "This link has expired. Send any message to the bot to get a new one." }, 410);
    await db.delete(telegramChatClaims).where(eq(telegramChatClaims.code, code));
    const body = (await readJson(c)) as { timezone?: unknown } | null;
    const tz = timezoneSchema.safeParse(body?.timezone);
    await linkChat(db, bot, { userId: c.get("userId"), chatId: claim.chatId, username: claim.username, timezone: tz.success ? tz.data : "Asia/Kolkata" }, webOrigin, new Date());
    return c.json({ linked: true, username: claim.username });
  });
  r.delete("/telegram", async (c) => {
    await db.delete(telegramLinks).where(eq(telegramLinks.userId, c.get("userId")));
    return c.body(null, 204);
  });
  return r;
}

/** Telegram calls this in production. The secret token proves the request is from Telegram. */
export function telegramWebhook(db: DB, bot: TelegramBot | undefined, secret: string | undefined, webOrigin: string) {
  const r = new Hono();
  r.post("/telegram/webhook", async (c) => {
    if (!bot || !secret) return c.json({ error: "The Telegram bot isn't set up" }, 503);
    if (c.req.header("x-telegram-bot-api-secret-token") !== secret) return c.json({ error: "Forbidden" }, 403);
    const update = (await readJson(c)) as TelegramUpdate | null;
    if (update) {
      // Always answer 200, or Telegram retries the same update forever.
      await handleUpdate(db, bot, update, webOrigin).catch((err) => console.error("Telegram update failed:", err));
    }
    return c.json({ ok: true });
  });
  return r;
}

/** Development: fetch updates with long polling instead of a public webhook. */
export function startTelegramPolling(db: DB, bot: TelegramBot, webOrigin: string) {
  let stopped = false;
  let offset = 0;
  void (async () => {
    await bot.deleteWebhook();
    while (!stopped) {
      try {
        const updates = await bot.getUpdates(offset, 25);
        for (const u of updates) {
          offset = u.update_id + 1;
          await handleUpdate(db, bot, u, webOrigin).catch((err) => console.error("Telegram update failed:", err));
        }
      } catch (err) {
        if (!stopped) {
          console.error("Telegram polling error:", (err as Error).message);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    }
  })();
  return () => { stopped = true; };
}
