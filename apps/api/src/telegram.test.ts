import { and, createDb, entries, eq, telegramLinks, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { localNow } from "./reminders";
import { handleUpdate, runTelegramReminderTick, type TelegramBot, type TelegramUpdate } from "./telegram";

const ORIGIN = "http://localhost:3000";
const TZ = "Asia/Kolkata";
const CHAT = 4242;

type Call = { method: string; chatId?: string; text?: string; keyboard?: { text: string; callback_data?: string; url?: string }[][]; answer?: string };
const calls: Call[] = [];
let blocked = false;
const bot: TelegramBot = {
  async sendMessage(chatId, text, extra) {
    calls.push({ method: "send", chatId, text, keyboard: (extra?.reply_markup as { inline_keyboard?: Call["keyboard"] })?.inline_keyboard });
    return { ok: !blocked, blocked };
  },
  async editMessageText(chatId, _id, text, extra) {
    calls.push({ method: "edit", chatId, text, keyboard: (extra?.reply_markup as { inline_keyboard?: Call["keyboard"] })?.inline_keyboard });
    return { ok: true, blocked: false };
  },
  async answerCallbackQuery(_id, text) {
    calls.push({ method: "answer", answer: text });
  },
  getUpdates: async () => [],
  setWebhook: async () => {},
  deleteWebhook: async () => {},
  getMe: async () => ({ username: "sheelam_test_bot" }),
};

let db: DB;
let app: ReturnType<typeof createApp>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (r: Response): Promise<any> => r.json();
const last = (method: string) => calls.filter((c) => c.method === method).at(-1)!;
let updateId = 0;
const say = (text: string, chat = CHAT) => handleUpdate(db, bot, { update_id: ++updateId, message: { message_id: updateId, chat: { id: chat, type: "private" }, from: { username: "alex_t" }, text } }, ORIGIN);
const tap = (data: string, chat = CHAT) =>
  handleUpdate(db, bot, { update_id: ++updateId, callback_query: { id: `cb${updateId}`, data, from: { id: chat }, message: { message_id: 1, chat: { id: chat } } } } as TelegramUpdate, ORIGIN);

beforeAll(async () => {
  db = await createDb({ dataDir: "memory://" });
  const auth = createAuth(db, { secret: "test-secret-test-secret-test-secret!!", baseURL: ORIGIN, trustedOrigins: [ORIGIN] });
  app = createApp(db, auth, { telegram: bot, telegramUsername: "sheelam_test_bot", telegramWebhookSecret: "tg-secret", webOrigin: ORIGIN });
});

async function signUp(email: string) {
  const res = await app.request("/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: JSON.stringify({ email, password: "correct-horse-battery", name: "Tester" }) });
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return (path: string, init: RequestInit = {}) => app.request(path, { ...init, headers: { "content-type": "application/json", origin: ORIGIN, cookie, ...init.headers } });
}

describe("Telegram bot", () => {
  let alex: Awaited<ReturnType<typeof signUp>>;
  let gym: string, water: string, smoke: string;
  const today = localNow(new Date(), TZ).date;

  beforeAll(async () => {
    alex = await signUp("tg@example.com");
    const mk = async (body: object) => (await json(await alex("/api/habits", { method: "POST", body: JSON.stringify({ startDate: "2026-01-01", ...body }) }))).id;
    gym = await mk({ name: "Gym", kind: "build", emoji: "🏋️" });
    water = await mk({ name: "Water", kind: "build", emoji: "💧", target: 3, unit: "glasses" });
    smoke = await mk({ name: "Smoking", kind: "quit", emoji: "🚭", why: "Breathe easier" });
  });

  it("sends strangers a link to connect their account", async () => {
    await say("/today", 999);
    expect(last("send").text).toContain("connect your Sheelam account");
    expect(last("send").text).toMatch(/http:\/\/localhost:3000\/telegram\/connect\?code=[a-z0-9]{20}/);
  });

  it("connects a chat from the bot's link", async () => {
    const pat = await signUp("from-bot@example.com");
    await say("hello", 31337);
    const code = last("send").text!.match(/code=([a-z0-9]+)/)![1]!;
    expect(await json(await pat(`/api/telegram/claim/${code}`))).toEqual({ username: "alex_t" });
    expect((await app.request(`/api/telegram/claim/${code}`, { method: "POST" })).status).toBe(401); // signed in only
    calls.length = 0;
    expect(await json(await pat(`/api/telegram/claim/${code}`, { method: "POST", body: JSON.stringify({ timezone: TZ }) }))).toEqual({ linked: true, username: "alex_t" });
    expect(last("send")).toMatchObject({ chatId: "31337" });
    expect(last("send").text).toContain("Connected!");
    expect(await json(await pat("/api/telegram"))).toMatchObject({ linked: true, username: "alex_t" });
    expect((await pat(`/api/telegram/claim/${code}`, { method: "POST", body: "{}" })).status).toBe(410); // works once
    expect((await pat("/api/telegram/claim/madeupcode", { method: "POST", body: "{}" })).status).toBe(410);
    await say("/streaks", 31337); // now it answers as that account
    expect(last("send").text).toContain("No habits yet.");
    expect((await pat("/api/telegram", { method: "DELETE" })).status).toBe(204); // leave only Alex's chat for the next tests
  });

  it("links a chat with a one-time code", async () => {
    expect(await json(await alex("/api/telegram"))).toMatchObject({ enabled: true, linked: false, botUsername: "sheelam_test_bot" });
    const { url } = await json(await alex("/api/telegram/link", { method: "POST", body: JSON.stringify({ timezone: TZ }) }));
    expect(url).toMatch(/^https:\/\/t\.me\/sheelam_test_bot\?start=[a-z0-9]{16}$/);
    const code = url.split("=")[1];
    await say(`/start ${code}`);
    expect(last("send").text).toContain("Connected!");
    expect(await json(await alex("/api/telegram"))).toMatchObject({ linked: true, username: "alex_t" });
    await say(`/start ${code}`, 777); // codes work once
    expect(last("send").text).toContain("expired");
  });

  it("shows today with buttons and checks in from them", async () => {
    await say("/today");
    const msg = last("send");
    expect(msg.text).toContain("🏋️ Gym: not yet");
    expect(msg.keyboard!.flat().map((b) => b.callback_data)).toEqual([`d:${gym}`, `p:${water}`, `s:${smoke}`]);

    await tap(`d:${gym}`);
    expect(last("answer").answer).toBe("Nice! 🔥 1 day");
    expect(last("edit").text).toContain("🏋️ Gym: done ✅");
    expect(last("edit").keyboard!.flat()[0]).toEqual({ text: "↩️ Undo Gym", callback_data: `u:${gym}` });

    await tap(`p:${water}`);
    await tap(`p:${water}`);
    expect(last("answer").answer).toBe("2/3 glasses");
    const [row] = await db.select().from(entries).where(eq(entries.habitId, water));
    expect(row).toMatchObject({ date: today, value: 2 });

    await tap(`u:${gym}`);
    expect(last("answer").answer).toBe("Undone");
  });

  it("confirms before logging a slip", async () => {
    await tap(`s:${smoke}`);
    expect(last("edit").text).toContain("Remember why");
    await tap("t"); // "No, I'm still clean"
    expect((await db.select().from(entries).where(eq(entries.habitId, smoke))).length).toBe(0);
    await tap(`s:${smoke}`);
    await tap(`y:${smoke}`);
    expect(last("answer").answer).toBe("Slip logged");
    expect(last("edit").text).toContain("Tomorrow is a fresh start");
  });

  it("ignores taps on someone else's habit", async () => {
    const eve = await signUp("eve-tg@example.com");
    const hers = (await json(await eve("/api/habits", { method: "POST", body: JSON.stringify({ name: "Hers", kind: "build", startDate: "2026-01-01" }) }))).id;
    await tap(`d:${hers}`);
    expect(last("answer").answer).toBe("That habit wasn't found");
  });

  it("sends reminders to Telegram, and forgets chats that blocked the bot", async () => {
    const now = new Date();
    await alex(`/api/habits/${water}`, { method: "PATCH", body: JSON.stringify({ reminderTime: localNow(now, TZ).time }) });
    calls.length = 0;
    const sent = new Set<string>();
    expect((await runTelegramReminderTick(db, bot, now, sent)).sent).toBe(1);
    expect(last("send").text).toContain("Time for Water (2/3 glasses)");
    expect(last("send").keyboard).toEqual([[{ text: "➕ Water", callback_data: `p:${water}` }]]);
    expect((await runTelegramReminderTick(db, bot, now, sent)).sent).toBe(0); // once per day
    expect((await runTelegramReminderTick(db, bot, new Date(now.getTime() + 3600_000), new Set())).sent).toBe(0); // not at another time

    blocked = true;
    await runTelegramReminderTick(db, bot, now, new Set());
    expect(await db.select().from(telegramLinks)).toEqual([]);
    blocked = false;
  });

  it("only accepts webhook calls with the secret token", async () => {
    const body = JSON.stringify({ update_id: 1, message: { message_id: 1, chat: { id: 1, type: "private" }, text: "/help" } });
    expect((await app.request("/api/telegram/webhook", { method: "POST", body })).status).toBe(403);
    expect((await app.request("/api/telegram/webhook", { method: "POST", body, headers: { "x-telegram-bot-api-secret-token": "tg-secret" } })).status).toBe(200);
  });
});

describe("Telegram /today", () => {
  const CHAT2 = 5151;
  let sam: Awaited<ReturnType<typeof signUp>>;
  let run: string, yoga: string, sugar: string;
  const today = localNow(new Date(), TZ).date;

  beforeAll(async () => {
    sam = await signUp("sam@example.com");
    const userId = (await json(await sam("/api/auth/get-session"))).user.id;
    await db.insert(telegramLinks).values({ userId, chatId: String(CHAT2), timezone: TZ });
    const mk = async (body: object) => (await json(await sam("/api/habits", { method: "POST", body: JSON.stringify({ startDate: "2026-11-30", ...body }) }))).id;
    yoga = await mk({ name: "Yoga", kind: "build", emoji: "🧘" });
    run = await mk({ name: "Run", kind: "build", emoji: "🏃" });
    sugar = await mk({ name: "Sugar", kind: "quit", emoji: "🍬" });
  });

  it("lists /today in the order you added habits", async () => {
    await say("/today", CHAT2);
    const msg = last("send");
    expect(msg.text!.indexOf("Yoga")).toBeLessThan(msg.text!.indexOf("Run"));
    expect(msg.text).toContain("🧘 Yoga: not yet");
    expect(msg.keyboard!.flat().map((b) => b.callback_data)).toEqual([`d:${yoga}`, `d:${run}`, `s:${sugar}`]);
  });
});
