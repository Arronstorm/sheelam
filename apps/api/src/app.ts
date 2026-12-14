import { addDays, weekStart, type HabitKind, type Schedule } from "@sheelam/core";
import { and, asc, desc, entries, eq, habits, max, pushSubscriptions, type DB } from "@sheelam/db";
import { dateParamSchema, entrySetSchema, habitCreateSchema, habitUpdateSchema, pushSubscribeSchema } from "@sheelam/validators";
import { Hono, type Context } from "hono";
import { logger } from "hono/logger";
import { z } from "zod";
import { accountRoutes } from "./account";
import { adminRoutes } from "./admin";
import type { Auth } from "./auth";
import type { PushSender } from "./push";
import type { ResetOptions } from "./reset";
import type { Vars } from "./shared";
import { touchLastSeen } from "./status";
import { telegramRoutes, telegramWebhook, type TelegramBot } from "./telegram";

export interface AppOptions {
  log?: boolean;
  push?: PushSender;
  telegram?: TelegramBot;
  /** The bot's @username, for t.me links */
  telegramUsername?: string;
  /** Secret Telegram sends with webhook calls */
  telegramWebhookSecret?: string;
  /** Public URL of the website, used in links inside notifications */
  webOrigin?: string;
  /** How "Forgot password" helps people, or null when it's off */
  passwordReset?: ResetOptions | null;
  /** Emails of the accounts that can open the admin portal (lowercase) */
  adminEmails?: string[];
}

export function createApp(db: DB, auth: Auth, opts: AppOptions = {}) {
  const app = new Hono<Vars>();
  const adminEmails = new Set((opts.adminEmails ?? []).map((e) => e.toLowerCase()));
  if (opts.log) app.use(logger());

  app.get("/api/health", (c) => c.json({ ok: true }));

  /** Public: what the sign-in and sign-up pages should offer. */
  app.get("/api/config", (c) => c.json({ passwordReset: opts.passwordReset ?? null }));

  // Better Auth handles sign-up, sign-in, sessions, OAuth callbacks...
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  // Everything below needs a signed-in user.
  const api = new Hono<Vars>();

  // Changes must come from Sheelam's own pages. The sign-in cookie also travels with
  // requests that other sites (even sibling subdomains) make in the background, so
  // without this a page elsewhere could act for someone who is signed in here.
  const trusted = new Set([...(Array.isArray(auth.options.trustedOrigins) ? auth.options.trustedOrigins : []), opts.webOrigin].filter((o): o is string => !!o));
  api.use(async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      const origin = c.req.header("origin");
      const site = c.req.header("sec-fetch-site");
      const foreign = origin ? !trusted.has(origin) : site === "cross-site" || site === "same-site";
      if (foreign) return c.json({ error: "This request came from another website" }, 403);
    }
    await next();
  });

  api.use(async (c, next) => {
    const s = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!s) return c.json({ error: "Not signed in" }, 401);
    c.set("userId", s.user.id);
    c.set("userEmail", s.user.email.toLowerCase());
    touchLastSeen(db, s.user.id).catch(() => {});
    await next();
  });

  const bad = (c: Context, err: z.ZodError) =>
    c.json({ error: err.issues[0]?.message ?? "Invalid input", issues: err.issues }, 400);

  async function ownedHabit(userId: string, id: string) {
    const [h] = await db.select().from(habits).where(and(eq(habits.id, id), eq(habits.userId, userId)));
    return h;
  }

  // List habits with all their entries (the client computes streaks with @sheelam/core).
  api.get("/habits", async (c) => {
    const userId = c.get("userId");
    const hs = await db.select().from(habits).where(eq(habits.userId, userId)).orderBy(asc(habits.position), asc(habits.createdAt));
    const es = await db
      .select({ habitId: entries.habitId, date: entries.date, kind: entries.kind, value: entries.value })
      .from(entries)
      .where(eq(entries.userId, userId))
      .orderBy(asc(entries.date));
    const byHabit = new Map<string, typeof es>();
    for (const e of es) (byHabit.get(e.habitId) ?? byHabit.set(e.habitId, []).get(e.habitId)!).push(e);
    return c.json(hs.map((h) => ({ ...h, entries: byHabit.get(h.id) ?? [] })));
  });

  api.post("/habits", async (c) => {
    const parsed = habitCreateSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return bad(c, parsed.error);
    const input = normalize(parsed.data);
    const userId = c.get("userId");
    // New habits go to the end of the list.
    const [{ last } = { last: null }] = await db.select({ last: max(habits.position) }).from(habits).where(eq(habits.userId, userId));
    const [h] = await db.insert(habits).values({ ...input, userId, position: (last ?? -1) + 1 }).returning();
    return c.json({ ...h, entries: [] }, 201);
  });

  api.patch("/habits/:id", async (c) => {
    const userId = c.get("userId");
    const existing = await ownedHabit(userId, c.req.param("id"));
    if (!existing) return c.json({ error: "Habit not found" }, 404);
    const parsed = habitUpdateSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return bad(c, parsed.error);
    const { archived, ...rest } = parsed.data;
    const merged = normalize({ ...existing, ...rest });
    const [h] = await db
      .update(habits)
      .set({
        name: merged.name, kind: merged.kind, emoji: merged.emoji, color: merged.color, why: merged.why,
        schedule: merged.schedule, target: merged.target, unit: merged.unit, costPerDay: merged.costPerDay, startDate: merged.startDate,
        reminderTime: merged.reminderTime ?? null,
        ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }),
      })
      .where(eq(habits.id, existing.id))
      .returning();
    return c.json(h);
  });

  api.delete("/habits/:id", async (c) => {
    const userId = c.get("userId");
    const existing = await ownedHabit(userId, c.req.param("id"));
    if (!existing) return c.json({ error: "Habit not found" }, 404);
    await db.delete(habits).where(eq(habits.id, existing.id));
    return c.body(null, 204);
  });

  // Set (or clear with value 0) one day's entry: a check-in amount or a slip.
  api.put("/habits/:id/entries/:date", async (c) => {
    const userId = c.get("userId");
    const habit = await ownedHabit(userId, c.req.param("id"));
    if (!habit) return c.json({ error: "Habit not found" }, 404);
    const date = dateParamSchema.safeParse(c.req.param("date"));
    if (!date.success) return bad(c, date.error);
    const parsed = entrySetSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return bad(c, parsed.error);
    const { kind, value } = parsed.data;

    if (kind !== (habit.kind === "quit" ? "slip" : "done")) {
      return c.json({ error: habit.kind === "quit" ? "Quit habits record slips" : "Build habits record check-ins" }, 400);
    }
    if (date.data < habit.startDate) return c.json({ error: "That day is before the habit started" }, 400);
    // Every time zone's "today" is at most one day ahead of UTC.
    if (date.data > addDays(new Date().toISOString().slice(0, 10), 1)) return c.json({ error: "You can't log a day in the future" }, 400);

    const where = and(eq(entries.habitId, habit.id), eq(entries.date, date.data), eq(entries.kind, kind));
    if (value === 0) {
      await db.delete(entries).where(where);
      return c.body(null, 204);
    }

    const stored = kind === "done" ? value : 1;
    const [e] = await db
      .insert(entries)
      .values({ habitId: habit.id, userId, date: date.data, kind, value: stored })
      .onConflictDoUpdate({
        target: [entries.habitId, entries.date, entries.kind],
        set: {
          value: stored,
        },
      })
      .returning({ date: entries.date, kind: entries.kind, value: entries.value });
    return c.json(e);
  });

  /* ---------- Push notifications ---------- */

  api.get("/push/key", (c) => (opts.push ? c.json({ publicKey: opts.push.publicKey }) : c.json({ error: "Push notifications aren't configured" }, 503)));

  api.post("/push/subscribe", async (c) => {
    const parsed = pushSubscribeSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return bad(c, parsed.error);
    const { endpoint, keys, timezone } = parsed.data;
    const userId = c.get("userId");
    // One row per device. If another account used this browser before, it now belongs to this user.
    await db
      .insert(pushSubscriptions)
      .values({ userId, endpoint, p256dh: keys.p256dh, auth: keys.auth, timezone })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId, p256dh: keys.p256dh, auth: keys.auth, timezone } });
    return c.json({ ok: true });
  });

  api.post("/push/unsubscribe", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { endpoint?: unknown } | null;
    if (typeof body?.endpoint !== "string") return c.json({ error: "endpoint is required" }, 400);
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, body.endpoint), eq(pushSubscriptions.userId, c.get("userId"))));
    return c.body(null, 204);
  });

  api.post("/push/test", async (c) => {
    if (!opts.push) return c.json({ error: "Push notifications aren't configured" }, 503);
    const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, c.get("userId")));
    if (!subs.length) return c.json({ error: "Turn on reminders on this device first" }, 400);
    let sent = 0;
    for (const s of subs) {
      const res = await opts.push.send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, { title: "🔥 Reminders are on", body: "This is how Sheelam will nudge you. You've got this!", url: "/today", tag: "test" });
      if (res.ok) sent++;
      if (res.gone) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
    }
    return c.json({ sent });
  });

  /** About the signed-in person: whether they can open the admin portal. */
  api.get("/me", (c) => c.json({ admin: adminEmails.has(c.get("userEmail")) }));

  api.route("/", accountRoutes(db));
  api.route("/", adminRoutes(db, auth, { adminEmails, webOrigin: opts.webOrigin ?? "", emailReset: !!opts.passwordReset?.email }));

  api.route("/", telegramRoutes(db, opts.telegram, opts.telegram ? opts.telegramUsername : undefined, opts.webOrigin ?? ""));

  // Webhooks come from Telegram, not a signed-in browser, so they sit outside the auth middleware.
  app.route("/api", telegramWebhook(db, opts.telegram, opts.telegramWebhookSecret, opts.webOrigin ?? ""));
  app.route("/api", api);
  app.notFound((c) => c.json({ error: "Not found" }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "Something went wrong" }, 500);
  });
  return app;
}

type HabitFields = { kind: HabitKind; schedule: Schedule; target: number; unit?: string | null; costPerDay?: number | null; reminderTime?: string | null };

/** Quit habits are always daily with a target of 1; cost only applies to quit habits. */
function normalize<T extends HabitFields>(h: T): T {
  if (h.kind === "quit") return { ...h, schedule: { type: "daily" }, target: 1, unit: null };
  return { ...h, costPerDay: null };
}
