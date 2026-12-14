import {
  and, count, countDistinct, desc, eq, exists, gte, ilike, isNotNull, isNull, or, passwordResetRequests, pushSubscriptions, session, sql,
  telegramLinkCodes, telegramLinks, user, userStatus, type DB,
} from "@sheelam/db";
import { Hono, type Context } from "hono";
import type { Auth } from "./auth";
import { createResetLink } from "./reset";
import { readJson, type Vars } from "./shared";

/**
 * The admin portal's API. Admins are the accounts whose emails are in ADMIN_EMAILS.
 * It shows accounts only (who, when they joined, when they were last active) and never
 * anything about habits or check-ins.
 */
export function adminRoutes(db: DB, auth: Auth, opts: { adminEmails: Set<string>; webOrigin: string; emailReset: boolean }) {
  const r = new Hono<Vars>();
  const isAdmin = (email: string) => opts.adminEmails.has(email.toLowerCase());

  r.use("/admin/*", async (c, next) => {
    if (!isAdmin(c.get("userEmail"))) return c.json({ error: "Admins only" }, 403);
    await next();
  });

  /* ---------- Overview ---------- */

  r.get("/admin/overview", async (c) => {
    const tz = validTimeZone(c.req.query("tz"));
    const now = new Date();
    const since = new Date(now.getTime() - 30 * 86400_000);
    const weekAgo = new Date(now.getTime() - 7 * 86400_000);
    const todayKey = dayKey(now, tz);

    const { total } = (await db.select({ total: count() }).from(user))[0]!;
    const recent = await db.select({ createdAt: user.createdAt }).from(user).where(gte(user.createdAt, since));
    const seen = await db.select({ at: userStatus.lastSeenAt }).from(userStatus).where(gte(userStatus.lastSeenAt, weekAgo));
    const { telegram } = (await db.select({ telegram: count() }).from(telegramLinks))[0]!;
    const { reminders } = (await db.select({ reminders: countDistinct(pushSubscriptions.userId) }).from(pushSubscriptions))[0]!;
    const { blocked } = (await db.select({ blocked: count() }).from(userStatus).where(isNotNull(userStatus.blockedAt)))[0]!;
    const { waiting } = (await db.select({ waiting: count() }).from(passwordResetRequests).where(openRequest))[0]!;

    // Sign-ups per day for the last 30 days, in the admin's own time zone.
    const perDay = new Map<string, number>();
    for (let i = 29; i >= 0; i--) perDay.set(dayKey(new Date(now.getTime() - i * 86400_000), tz), 0);
    for (const u of recent) {
      const k = dayKey(u.createdAt, tz);
      if (perDay.has(k)) perDay.set(k, perDay.get(k)! + 1);
    }
    const days = [...perDay.entries()].map(([date, n]) => ({ date, count: n }));

    return c.json({
      users: total,
      newToday: perDay.get(todayKey) ?? 0,
      newThisWeek: days.slice(-7).reduce((s, d) => s + d.count, 0),
      newThisMonth: recent.length,
      activeToday: seen.filter((s) => s.at && dayKey(s.at, tz) === todayKey).length,
      activeThisWeek: seen.length,
      telegramConnected: telegram,
      remindersOn: reminders,
      blocked,
      resetRequestsWaiting: waiting,
      emailReset: opts.emailReset,
      signupsPerDay: days,
    });
  });

  /* ---------- Users ---------- */

  const PAGE = 50;

  r.get("/admin/users", async (c) => {
    const q = (c.req.query("q") ?? "").trim().slice(0, 100);
    const page = Math.max(1, Number(c.req.query("page")) || 1);
    const filter = q ? or(ilike(user.email, `%${escapeLike(q)}%`), ilike(user.name, `%${escapeLike(q)}%`)) : undefined;
    const { total } = (await db.select({ total: count() }).from(user).where(filter))[0]!;
    const rows = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        joinedAt: user.createdAt,
        lastSeenAt: userStatus.lastSeenAt,
        blockedAt: userStatus.blockedAt,
        telegram: exists(db.select({ x: sql`1` }).from(telegramLinks).where(eq(telegramLinks.userId, user.id))),
        reminders: exists(db.select({ x: sql`1` }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, user.id))),
      })
      .from(user)
      .leftJoin(userStatus, eq(userStatus.userId, user.id))
      .where(filter)
      .orderBy(desc(user.createdAt))
      .limit(PAGE)
      .offset((page - 1) * PAGE);
    return c.json({
      total,
      page,
      pages: Math.max(1, Math.ceil(total / PAGE)),
      users: rows.map(({ blockedAt, ...u }) => ({ ...u, blocked: !!blockedAt, admin: isAdmin(u.email), you: u.email === c.get("userEmail") })),
    });
  });

  async function target(id: string) {
    const [u] = await db.select({ id: user.id, email: user.email, name: user.name }).from(user).where(eq(user.id, id));
    return u;
  }

  /** Changes to someone else's account. Admins can't block or delete themselves or each other here. */
  async function changeable(c: Context<Vars>) {
    const u = await target(c.req.param("id")!);
    if (!u) return { error: c.json({ error: "No such account" }, 404) };
    if (u.email === c.get("userEmail")) return { error: c.json({ error: "That's your own account" }, 400) };
    if (isAdmin(u.email)) return { error: c.json({ error: "Admins can't be changed here. Remove them from ADMIN_EMAILS first." }, 400) };
    return { u };
  }

  const log = (admin: string, what: string, email: string) => console.log(`[admin] ${admin} ${what} ${email}`);

  r.post("/admin/users/:id/reset-link", async (c) => {
    const u = await target(c.req.param("id"));
    if (!u) return c.json({ error: "No such account" }, 404);
    const [s] = await db.select({ blockedAt: userStatus.blockedAt }).from(userStatus).where(eq(userStatus.userId, u.id));
    if (s?.blockedAt) return c.json({ error: "This account is blocked. Unblock it first." }, 400);
    const link = await createResetLink(auth, u.id, opts.webOrigin);
    await db.update(passwordResetRequests).set({ handledAt: new Date() }).where(and(eq(passwordResetRequests.userId, u.id), isNull(passwordResetRequests.handledAt)));
    log(c.get("userEmail"), "made a reset link for", u.email);
    return c.json(link);
  });

  r.post("/admin/users/:id/sign-out", async (c) => {
    const { u, error } = await changeable(c);
    if (error) return error;
    const gone = await db.delete(session).where(eq(session.userId, u.id)).returning({ id: session.id });
    log(c.get("userEmail"), "signed out", u.email);
    return c.json({ signedOut: gone.length });
  });

  r.post("/admin/users/:id/block", async (c) => {
    const { u, error } = await changeable(c);
    if (error) return error;
    const at = new Date();
    await db.insert(userStatus).values({ userId: u.id, blockedAt: at }).onConflictDoUpdate({ target: userStatus.userId, set: { blockedAt: at } });
    // Sign them out everywhere and stop everything Sheelam sends them.
    await db.delete(session).where(eq(session.userId, u.id));
    await db.delete(telegramLinks).where(eq(telegramLinks.userId, u.id));
    await db.delete(telegramLinkCodes).where(eq(telegramLinkCodes.userId, u.id));
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, u.id));
    log(c.get("userEmail"), "blocked", u.email);
    return c.json({ blocked: true });
  });

  r.post("/admin/users/:id/unblock", async (c) => {
    const u = await target(c.req.param("id"));
    if (!u) return c.json({ error: "No such account" }, 404);
    await db.update(userStatus).set({ blockedAt: null }).where(eq(userStatus.userId, u.id));
    log(c.get("userEmail"), "unblocked", u.email);
    return c.json({ blocked: false });
  });

  /** Deletes the account and everything in it. The admin types the person's email to confirm. */
  r.delete("/admin/users/:id", async (c) => {
    const { u, error } = await changeable(c);
    if (error) return error;
    const body = (await readJson(c)) as { confirmEmail?: unknown } | null;
    if (typeof body?.confirmEmail !== "string" || body.confirmEmail.trim().toLowerCase() !== u.email) {
      return c.json({ error: "Type the account's email to confirm" }, 400);
    }
    await db.delete(user).where(eq(user.id, u.id)); // every table cascades from the user row
    log(c.get("userEmail"), "deleted", u.email);
    return c.body(null, 204);
  });

  /* ---------- Forgot password requests ---------- */

  r.get("/admin/reset-requests", async (c) => {
    const since = new Date(Date.now() - 14 * 86400_000);
    const rows = await db
      .select({
        id: passwordResetRequests.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        sentVia: passwordResetRequests.sentVia,
        createdAt: passwordResetRequests.createdAt,
        handledAt: passwordResetRequests.handledAt,
      })
      .from(passwordResetRequests)
      .innerJoin(user, eq(user.id, passwordResetRequests.userId))
      .where(gte(passwordResetRequests.createdAt, since))
      .orderBy(desc(passwordResetRequests.createdAt))
      .limit(100);
    return c.json(rows);
  });

  r.post("/admin/reset-requests/:id/done", async (c) => {
    const [done] = await db
      .update(passwordResetRequests)
      .set({ handledAt: new Date() })
      .where(eq(passwordResetRequests.id, c.req.param("id")))
      .returning({ id: passwordResetRequests.id });
    return done ? c.json({ ok: true }) : c.json({ error: "No such request" }, 404);
  });

  return r;
}

/** Waiting for an admin: nothing could be sent, and nobody has helped yet. */
const openRequest = and(isNull(passwordResetRequests.sentVia), isNull(passwordResetRequests.handledAt));

function validTimeZone(tz: string | undefined) {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** "YYYY-MM-DD" for a moment, in a time zone. */
function dayKey(d: Date, tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);
