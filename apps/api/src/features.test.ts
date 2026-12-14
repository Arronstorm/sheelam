import { createDb, eq, habits, telegramLinks, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import type { Mailer } from "./mailer";
import type { PushPayload, PushSender } from "./push";
import { createResetSender, resetOptions } from "./reset";
import type { TelegramSender } from "./notify";

// Several tests start their own in-memory database, which is slow under a parallel build.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const ORIGIN = "http://localhost:3000";
const PASSWORD = "correct-horse-battery";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (r: Response): Promise<any> => r.json();
const today = new Date().toISOString().slice(0, 10);

const mails: { to: string; subject: string; text: string }[] = [];
const mailer: Mailer = { async send(to, subject, text) { mails.push({ to, subject, text }); } };
const tgMessages: { chatId: string; text: string }[] = [];
const telegram = { async sendMessage(chatId: string, text: string) { tgMessages.push({ chatId, text }); return { ok: true, blocked: false }; } } as unknown as TelegramSender;
const pushes: PushPayload[] = [];
const push: PushSender = { publicKey: "k", async send(_t, payload) { pushes.push(payload); return { ok: true, gone: false }; } };

async function server(opts: { reset?: boolean } = {}) {
  const db = await createDb({ dataDir: "memory://" });
  const auth = createAuth(db, {
    secret: "test-secret-test-secret-test-secret!!",
    baseURL: ORIGIN,
    trustedOrigins: [ORIGIN],
    sendResetLink: opts.reset ? createResetSender(db, { mailer, telegram }) : undefined,
  });
  const app = createApp(db, auth, { push, passwordReset: opts.reset ? resetOptions(mailer, telegram) : null });
  const raw = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { "content-type": "application/json", origin: ORIGIN, ...init.headers } });
  const signUp = async (email: string, headers: Record<string, string> = {}) => {
    const res = await raw("/api/auth/sign-up/email", { method: "POST", headers, body: JSON.stringify({ email, password: PASSWORD, name: "Tester" }) });
    return { res, as: client(res) };
  };
  const client = (res: Response) => {
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    return (path: string, init: RequestInit = {}) => raw(path, { ...init, headers: { cookie, ...init.headers } });
  };
  const signIn = (email: string, password: string) => raw("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email, password }) });
  return { db, app, raw, signUp, signIn, client };
}

describe("server config", () => {
  it("reports how password reset works", async () => {
    const s = await server();
    expect(await json(await s.raw("/api/config"))).toEqual({ passwordReset: null });
    const r = await server({ reset: true });
    expect(await json(await r.raw("/api/config"))).toEqual({ passwordReset: { email: true, telegram: true, admin: false } });
  });
});

describe("account", () => {
  it("resets a forgotten password by email and Telegram", async () => {
    const s = await server({ reset: true });
    const { as } = await s.signUp("forgetful@example.com");
    const userId = (await json(await as("/api/auth/get-session"))).user.id;
    await s.db.insert(telegramLinks).values({ userId, chatId: "555", timezone: "UTC" });

    mails.length = 0;
    tgMessages.length = 0;
    const req = await s.raw("/api/auth/request-password-reset", { method: "POST", body: JSON.stringify({ email: "forgetful@example.com", redirectTo: "/reset-password" }) });
    expect(req.status).toBe(200);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toBe("forgetful@example.com");
    expect(tgMessages).toHaveLength(1);
    expect(tgMessages[0]!.chatId).toBe("555");
    const url = mails[0]!.text.match(/https?:\S+/)![0];
    const token = new URL(url).pathname.split("/").at(-1)!;

    // unknown emails look the same from outside, and send nothing
    expect((await s.raw("/api/auth/request-password-reset", { method: "POST", body: JSON.stringify({ email: "nobody@example.com", redirectTo: "/reset-password" }) })).status).toBe(200);
    expect(mails).toHaveLength(1);

    expect((await s.raw("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: "a-brand-new-password" }) })).status).toBe(200);
    expect((await s.signIn("forgetful@example.com", PASSWORD)).status).toBe(401);
    expect((await s.signIn("forgetful@example.com", "a-brand-new-password")).status).toBe(200);
    // the old session was signed out, and the link works once
    expect(await json(await as("/api/auth/get-session"))).toBeNull();
    expect((await s.raw("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: "yet-another-password" }) })).status).toBe(400);
  });

  it("changes the password and deletes the account with everything in it", async () => {
    const s = await server();
    const { as } = await s.signUp("leaving@example.com");
    expect((await as("/api/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: "wrong-password", newPassword: "new-password-123" }) })).status).toBe(400);
    expect((await as("/api/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: PASSWORD, newPassword: "new-password-123" }) })).status).toBe(200);
    expect((await s.signIn("leaving@example.com", "new-password-123")).status).toBe(200);

    const h = await json(await as("/api/habits", { method: "POST", body: JSON.stringify({ name: "Read", kind: "build", startDate: "2026-01-01" }) }));
    await as(`/api/habits/${h.id}/entries/2026-01-02`, { method: "PUT", body: JSON.stringify({ kind: "done", value: 1 }) });

    expect((await as("/api/auth/delete-user", { method: "POST", body: JSON.stringify({ password: "wrong-password" }) })).status).toBe(400);
    expect((await as("/api/auth/delete-user", { method: "POST", body: JSON.stringify({ password: "new-password-123" }) })).status).toBe(200);
    expect((await s.signIn("leaving@example.com", "new-password-123")).status).toBe(401);
    expect(await s.db.select().from(habits).where(eq(habits.id, h.id))).toEqual([]);
  });

  it("exports everything as JSON and CSV", async () => {
    const s = await server();
    const { as } = await s.signUp("export@example.com");
    const h = await json(await as("/api/habits", { method: "POST", body: JSON.stringify({ name: "Write, daily", kind: "build", startDate: "2026-01-01" }) }));
    await as(`/api/habits/${h.id}/entries/2026-01-02`, { method: "PUT", body: JSON.stringify({ kind: "done", value: 1 }) });

    const res = await as("/api/export");
    expect(res.headers.get("content-disposition")).toMatch(/attachment; filename="sheelam-export-\d{4}-\d{2}-\d{2}\.json"/);
    const data = await json(res);
    expect(data.account.email).toBe("export@example.com");
    expect(data.habits[0]).toMatchObject({ name: "Write, daily", entries: [{ date: "2026-01-02", kind: "done", value: 1 }] });
    expect(data.habits[0].userId).toBeUndefined();

    const csv = await (await as("/api/export?format=csv")).text();
    expect(csv.split("\r\n")[1]).toBe('2026-01-02,"Write, daily",done,1');
    expect((await s.raw("/api/export")).status).toBe(401);
  });
});

describe("habits", () => {
  let s: Awaited<ReturnType<typeof server>>;
  let as: ReturnType<Awaited<ReturnType<typeof server>>["client"]>;
  beforeAll(async () => {
    s = await server();
    as = (await s.signUp("habits@example.com")).as;
  });
  const make = async (body: object) => json(await as("/api/habits", { method: "POST", body: JSON.stringify({ startDate: "2026-01-01", ...body }) }));

  it("keeps habits in the order you add them", async () => {
    const a = await make({ name: "A", kind: "build" });
    const b = await make({ name: "B", kind: "build" });
    const c = await make({ name: "C", kind: "quit" });
    expect([a.position, b.position, c.position]).toEqual([1, 2, 3].map((n) => n + a.position - 1));
  });
});
