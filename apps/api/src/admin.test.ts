import { createDb, eq, habits, passwordResetRequests, pushSubscriptions, session, telegramLinks, user, type DB } from "@sheelam/db";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import type { Mailer } from "./mailer";
import { createResetSender, resetOptions } from "./reset";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const ORIGIN = "http://localhost:3000";
const PASSWORD = "correct-horse-battery";
const ADMIN = "boss@example.com";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (r: Response): Promise<any> => r.json();

async function server(opts: { mailer?: Mailer } = {}) {
  const db: DB = await createDb({ dataDir: "memory://" });
  const auth = createAuth(db, {
    secret: "test-secret-test-secret-test-secret!!",
    baseURL: ORIGIN,
    trustedOrigins: [ORIGIN],
    sendResetLink: createResetSender(db, { mailer: opts.mailer, admin: true }),
  });
  const app = createApp(db, auth, { passwordReset: resetOptions(opts.mailer, undefined, true), adminEmails: [ADMIN.toUpperCase()], webOrigin: ORIGIN });
  const raw = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { "content-type": "application/json", origin: ORIGIN, ...init.headers } });
  const as = (res: Response) => {
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    return (path: string, init: RequestInit = {}) => raw(path, { ...init, headers: { cookie, ...init.headers } });
  };
  const signUp = async (email: string, name = "Tester") => {
    const res = await raw("/api/auth/sign-up/email", { method: "POST", body: JSON.stringify({ email, password: PASSWORD, name }) });
    const call = as(res);
    const id = (await json(await call("/api/auth/get-session"))).user.id as string;
    return Object.assign(call, { id });
  };
  const signIn = (email: string, password = PASSWORD) => raw("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email, password }) });
  const forgot = (email: string) => raw("/api/auth/request-password-reset", { method: "POST", body: JSON.stringify({ email, redirectTo: "/reset-password" }) });
  return { db, raw, signUp, signIn, forgot };
}

describe("admin portal", () => {
  it("is only for the emails in ADMIN_EMAILS", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN, "Boss");
    const sam = await s.signUp("sam@example.com", "Sam");
    expect(await json(await boss("/api/me"))).toEqual({ admin: true });
    expect(await json(await sam("/api/me"))).toEqual({ admin: false });
    for (const path of ["/api/admin/overview", "/api/admin/users", "/api/admin/reset-requests"]) {
      expect((await sam(path)).status).toBe(403);
      expect((await s.raw(path)).status).toBe(401);
      expect((await boss(path)).status).toBe(200);
    }
    expect((await sam(`/api/admin/users/${boss.id}/block`, { method: "POST" })).status).toBe(403);
  });

  it("shows account numbers and never anything about habits", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN, "Boss");
    const sam = await s.signUp("sam@example.com", "Sam");
    await s.signUp("riya@example.com", "Riya");
    await sam("/api/habits", { method: "POST", body: JSON.stringify({ name: "Secret habit", kind: "quit", startDate: "2026-01-01" }) });
    await s.db.insert(telegramLinks).values({ userId: sam.id, chatId: "1", timezone: "UTC" });
    await s.db.insert(pushSubscriptions).values({ userId: sam.id, endpoint: "https://push.example/1", p256dh: "k", auth: "a", timezone: "UTC" });

    const o = await json(await boss("/api/admin/overview?tz=Asia/Kolkata"));
    expect(o).toMatchObject({ users: 3, newToday: 3, newThisWeek: 3, newThisMonth: 3, activeToday: 3, telegramConnected: 1, remindersOn: 1, blocked: 0, resetRequestsWaiting: 0, emailReset: false });
    expect(o.signupsPerDay).toHaveLength(30);
    expect(o.signupsPerDay.at(-1).count).toBe(3);

    const list = await json(await boss("/api/admin/users"));
    expect(list.total).toBe(3);
    expect(list.users.map((u: { name: string }) => u.name)).toEqual(["Riya", "Sam", "Boss"]);
    const samRow = list.users.find((u: { email: string }) => u.email === "sam@example.com");
    expect(samRow).toMatchObject({ telegram: true, reminders: true, blocked: false, admin: false, you: false });
    expect(Object.keys(samRow).sort()).toEqual(["admin", "blocked", "email", "id", "joinedAt", "lastSeenAt", "name", "reminders", "telegram", "you"]);
    expect(JSON.stringify(o) + JSON.stringify(list)).not.toMatch(/Secret habit|habit/i);

    const found = await json(await boss("/api/admin/users?q=RIY"));
    expect(found.users.map((u: { email: string }) => u.email)).toEqual(["riya@example.com"]);
    expect((await json(await boss("/api/admin/users?q=%25"))).total).toBe(0);
  });

  it("makes a one-time reset link for someone who's locked out", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN);
    const sam = await s.signUp("sam@example.com");
    const res = await boss(`/api/admin/users/${sam.id}/reset-link`, { method: "POST" });
    const { url } = await json(res);
    expect(url).toMatch(new RegExp(`^${ORIGIN}/reset-password\\?token=`));
    const token = new URL(url).searchParams.get("token");
    expect((await s.raw("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: "a-brand-new-password" }) })).status).toBe(200);
    expect((await s.signIn("sam@example.com", "a-brand-new-password")).status).toBe(200);
    expect((await s.raw("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: "again-and-again" }) })).status).toBe(400);
  });

  it("turns on Forgot password with no email set up, and shows the request to admins", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN);
    const sam = await s.signUp("sam@example.com", "Sam");
    expect(await json(await s.raw("/api/config"))).toEqual({ passwordReset: { email: false, telegram: false, admin: true } });

    expect((await s.forgot("sam@example.com")).status).toBe(200);
    expect((await s.forgot("sam@example.com")).status).toBe(200); // asking twice is one request
    expect((await s.forgot("nobody@example.com")).status).toBe(200);

    let reqs = await json(await boss("/api/admin/reset-requests"));
    expect(reqs).toHaveLength(1);
    expect(reqs[0]).toMatchObject({ email: "sam@example.com", name: "Sam", sentVia: null, handledAt: null });
    expect((await json(await boss("/api/admin/overview"))).resetRequestsWaiting).toBe(1);

    // Sending a link handles it.
    await boss(`/api/admin/users/${sam.id}/reset-link`, { method: "POST" });
    reqs = await json(await boss("/api/admin/reset-requests"));
    expect(reqs[0].handledAt).not.toBeNull();
    expect((await json(await boss("/api/admin/overview"))).resetRequestsWaiting).toBe(0);

    // A new request can be dismissed instead.
    await s.forgot("sam@example.com");
    reqs = await json(await boss("/api/admin/reset-requests"));
    const open = reqs.find((r: { handledAt: string | null }) => !r.handledAt);
    expect((await boss(`/api/admin/reset-requests/${open.id}/done`, { method: "POST" })).status).toBe(200);
    expect((await json(await boss("/api/admin/overview"))).resetRequestsWaiting).toBe(0);
  });

  it("emails the link when email is set up, and the admin sees it went out", async () => {
    const mails: { to: string; text: string }[] = [];
    const s = await server({ mailer: { async send(to, _s, text) { mails.push({ to, text }); } } });
    const boss = await s.signUp(ADMIN);
    await s.signUp("sam@example.com");
    await s.forgot("sam@example.com");
    expect(mails.map((m) => m.to)).toEqual(["sam@example.com"]);
    const [r] = await json(await boss("/api/admin/reset-requests"));
    expect(r.sentVia).toBe("email");
    expect((await json(await boss("/api/admin/overview"))).resetRequestsWaiting).toBe(0);

    // If the email fails, it waits for an admin.
    const broken = await server({ mailer: { async send() { throw new Error("Resend is down"); } } });
    const boss2 = await broken.signUp(ADMIN);
    await broken.signUp("sam@example.com");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await broken.forgot("sam@example.com");
    spy.mockRestore();
    expect((await json(await boss2("/api/admin/overview"))).resetRequestsWaiting).toBe(1);
  });

  it("blocks and unblocks an account", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN);
    const sam = await s.signUp("sam@example.com");
    await s.db.insert(telegramLinks).values({ userId: sam.id, chatId: "1", timezone: "UTC" });
    await s.db.insert(pushSubscriptions).values({ userId: sam.id, endpoint: "https://push.example/2", p256dh: "k", auth: "a", timezone: "UTC" });

    expect((await boss(`/api/admin/users/${sam.id}/block`, { method: "POST" })).status).toBe(200);
    expect((await sam("/api/habits")).status).toBe(401); // signed out everywhere
    const denied = await s.signIn("sam@example.com");
    expect(denied.status).toBe(403);
    expect((await json(denied)).message).toMatch(/blocked/);
    expect(await s.db.select().from(telegramLinks).where(eq(telegramLinks.userId, sam.id))).toHaveLength(0);
    expect(await s.db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, sam.id))).toHaveLength(0);
    // no reset requests or links for blocked accounts
    await s.forgot("sam@example.com");
    expect(await s.db.select().from(passwordResetRequests)).toHaveLength(0);
    expect((await boss(`/api/admin/users/${sam.id}/reset-link`, { method: "POST" })).status).toBe(400);
    expect((await json(await boss("/api/admin/overview"))).blocked).toBe(1);
    expect((await json(await boss("/api/admin/users?q=sam"))).users[0].blocked).toBe(true);

    expect((await boss(`/api/admin/users/${sam.id}/unblock`, { method: "POST" })).status).toBe(200);
    expect((await s.signIn("sam@example.com")).status).toBe(200);
  });

  it("signs someone out everywhere", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN);
    const sam = await s.signUp("sam@example.com");
    await s.signIn("sam@example.com");
    expect(await json(await boss(`/api/admin/users/${sam.id}/sign-out`, { method: "POST" }))).toEqual({ signedOut: 2 });
    expect((await sam("/api/habits")).status).toBe(401);
    expect(await s.db.select().from(session).where(eq(session.userId, sam.id))).toHaveLength(0);
  });

  it("deletes an account only after the email is typed", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN);
    const sam = await s.signUp("sam@example.com");
    await sam("/api/habits", { method: "POST", body: JSON.stringify({ name: "Run", kind: "build", startDate: "2026-01-01" }) });
    const del = (confirmEmail?: string) => boss(`/api/admin/users/${sam.id}`, { method: "DELETE", body: JSON.stringify({ confirmEmail }) });
    expect((await del()).status).toBe(400);
    expect((await del("someone@example.com")).status).toBe(400);
    expect((await del(" SAM@example.com ")).status).toBe(204);
    expect(await s.db.select().from(user).where(eq(user.id, sam.id))).toHaveLength(0);
    expect(await s.db.select().from(habits).where(eq(habits.userId, sam.id))).toHaveLength(0);
    expect((await del("sam@example.com")).status).toBe(404);
  });

  it("won't block, sign out or delete yourself or another admin", async () => {
    const s = await server();
    const boss = await s.signUp(ADMIN);
    for (const action of ["block", "sign-out"]) expect((await boss(`/api/admin/users/${boss.id}/${action}`, { method: "POST" })).status).toBe(400);
    expect((await boss(`/api/admin/users/${boss.id}`, { method: "DELETE", body: JSON.stringify({ confirmEmail: ADMIN }) })).status).toBe(400);
    expect((await boss("/api/admin/users/nope/block", { method: "POST" })).status).toBe(404);
  });
});
