import { createDb, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { AccountLock, DEFAULT_LIMITS, Quota, type AuthLimits } from "./limits";

const SIGN_IN_PER_MINUTE = DEFAULT_LIMITS.signInPerMinute;

const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret!!";

let db: DB;
beforeAll(async () => {
  db = await createDb({ dataDir: "memory://" });
});

function appWith(signInPerMinute?: number) {
  const auth = createAuth(db, { secret: SECRET, baseURL: ORIGIN, trustedOrigins: [ORIGIN], clientIpHeader: "cf-connecting-ip", rateLimitEnabled: true, limits: { signInPerMinute, lockAfterFailures: 0 } });
  return createApp(db, auth);
}

/** A wrong-password sign-in from one visitor. The limiter is shared per process, so each test uses its own IPs. */
const signIn = (app: ReturnType<typeof createApp>, ip: string) =>
  app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": ip },
    body: JSON.stringify({ email: "nobody@example.com", password: "wrong-password" }),
  });

async function statuses(app: ReturnType<typeof createApp>, ip: string, n: number) {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((await signIn(app, ip)).status);
  return out;
}

// Many password checks: slow on shared CI machines.
describe("Sign-in rate limits", { timeout: 60_000 }, () => {
  it("allows the default number of tries per visitor per minute, then blocks", async () => {
    const got = await statuses(appWith(), "198.51.100.1", SIGN_IN_PER_MINUTE + 1);
    expect(got.slice(0, SIGN_IN_PER_MINUTE).every((s) => s === 401)).toBe(true);
    expect(got.at(-1)).toBe(429);
  });

  it("counts each visitor separately", async () => {
    const app = appWith(2);
    expect(await statuses(app, "198.51.100.2", 3)).toEqual([401, 401, 429]);
    expect(await statuses(app, "198.51.100.3", 2)).toEqual([401, 401]);
  });

  it("can be adjusted", async () => {
    expect(await statuses(appWith(5), "198.51.100.4", 6)).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it("applies the same limit to sign-up", async () => {
    const app = appWith(2);
    const signUp = (i: number) =>
      app.request("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": "198.51.100.5" },
        body: JSON.stringify({ email: `crowd${i}@example.com`, password: "correct-horse-battery", name: "Crowd" }),
      });
    expect([(await signUp(1)).status, (await signUp(2)).status, (await signUp(3)).status]).toEqual([200, 200, 429]);
  });
});

/* ---------- Session checks, reset requests and per-account limits ---------- */

const H = (ip: string) => ({ "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": ip });

async function fullApp(limits: Partial<AuthLimits> = {}) {
  const fresh = await createDb({ dataDir: "memory://" });
  const sent: string[] = [];
  const auth = createAuth(fresh, {
    secret: SECRET, baseURL: ORIGIN, trustedOrigins: [ORIGIN], clientIpHeader: "cf-connecting-ip", rateLimitEnabled: true, limits,
    sendResetLink: async (to, url) => { sent.push(`${to.email} ${url}`); },
  });
  const app = createApp(fresh, auth);
  const post = (path: string, body: unknown, ip: string) => app.request(path, { method: "POST", headers: H(ip), body: JSON.stringify(body) });
  const signUp = async (email: string, ip: string) => {
    const res = await post("/api/auth/sign-up/email", { email, password: "correct-horse-battery", name: "Sam" }, ip);
    return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  };
  const signIn = (email: string, password: string, ip: string) => post("/api/auth/sign-in/email", { email, password }, ip);
  const forgot = (email: string, ip: string) => post("/api/auth/request-password-reset", { email, redirectTo: "/reset-password" }, ip);
  return { app, sent, post, signUp, signIn, forgot };
}

// Many password checks: slow on shared CI machines.
describe("Other limits", { timeout: 60_000 }, () => {
  it("never limits checking who's signed in", async () => {
    const s = await fullApp();
    const cookie = await s.signUp("sam@example.com", "203.0.113.1");
    for (let i = 0; i < 150; i++) {
      const r = await s.app.request("/api/auth/get-session", { headers: { ...H("203.0.113.1"), cookie } });
      expect(r.status).toBe(200);
    }
  });

  it("allows 5 forgot-password requests per visitor per 10 minutes", async () => {
    const s = await fullApp();
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await s.forgot(`person${i}@example.com`, "203.0.113.2")).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await s.forgot("person9@example.com", "203.0.113.3")).status).toBe(200);
  });

  it("sends at most 3 reset links to one account per hour, wherever the requests come from", async () => {
    const s = await fullApp();
    await s.signUp("sam@example.com", "203.0.113.4");
    for (let i = 0; i < 5; i++) expect((await s.forgot("sam@example.com", `198.18.0.${i}`)).status).toBe(200);
    expect(s.sent).toHaveLength(3);
  });

  it("makes an account wait after 10 wrong passwords, even from different addresses", async () => {
    const s = await fullApp();
    await s.signUp("sam@example.com", "203.0.113.5");
    await s.signUp("riya@example.com", "203.0.113.5");
    for (let i = 0; i < 10; i++) expect((await s.signIn("sam@example.com", "wrong-password", `198.18.1.${i}`)).status).toBe(401);
    const locked = await s.signIn("sam@example.com", "correct-horse-battery", "198.18.1.99");
    expect(locked.status).toBe(429);
    expect(((await locked.json()) as { message: string }).message).toMatch(/Too many wrong passwords for this account. Try again in 15 minutes/);
    // Other accounts are fine.
    expect((await s.signIn("riya@example.com", "correct-horse-battery", "198.18.1.99")).status).toBe(200);
    // A new password from a reset link lifts the wait.
    await s.forgot("sam@example.com", "198.18.1.50");
    const token = new URL(s.sent.at(-1)!.split(" ")[1]!).pathname.split("/").at(-1);
    expect((await s.post("/api/auth/reset-password", { token, newPassword: "a-brand-new-password" }, "198.18.1.50")).status).toBe(200);
    expect((await s.signIn("sam@example.com", "a-brand-new-password", "198.18.1.51")).status).toBe(200);
  });

  it("forgets wrong passwords after a correct one", async () => {
    const s = await fullApp();
    await s.signUp("sam@example.com", "203.0.113.6");
    for (let i = 0; i < 9; i++) await s.signIn("sam@example.com", "wrong-password", `198.18.2.${i}`);
    expect((await s.signIn("sam@example.com", "correct-horse-battery", "198.18.2.20")).status).toBe(200);
    for (let i = 0; i < 9; i++) expect((await s.signIn("sam@example.com", "wrong-password", `198.18.3.${i}`)).status).toBe(401);
    expect((await s.signIn("sam@example.com", "correct-horse-battery", "198.18.2.21")).status).toBe(200);
  });

  it("can turn the account wait off", async () => {
    const s = await fullApp({ lockAfterFailures: 0 });
    await s.signUp("sam@example.com", "203.0.113.7");
    for (let i = 0; i < 15; i++) await s.signIn("sam@example.com", "wrong-password", `198.18.4.${i}`);
    expect((await s.signIn("sam@example.com", "correct-horse-battery", "198.18.4.99")).status).toBe(200);
  });
});

describe("AccountLock", () => {
  it("waits the set time, then lets you try again", () => {
    const lock = new AccountLock(3, 60_000);
    const t = 1_000_000;
    lock.fail("a", t);
    lock.fail("a", t + 1000);
    expect(lock.waitFor("a", t + 2000)).toBe(0);
    lock.fail("a", t + 2000);
    expect(lock.waitFor("a", t + 2000)).toBe(60_000);
    expect(lock.waitFor("a", t + 61_999)).toBe(1);
    expect(lock.waitFor("a", t + 62_000)).toBe(0);
  });

  it("only counts wrong passwords within the window", () => {
    const lock = new AccountLock(3, 60_000);
    lock.fail("a", 0);
    lock.fail("a", 1000);
    lock.fail("a", 70_000); // the first two are too old by now
    expect(lock.waitFor("a", 70_000)).toBe(0);
  });
});

describe("Quota", () => {
  it("allows max per window", () => {
    const q = new Quota(2, 1000);
    expect([q.take("k", 0), q.take("k", 10), q.take("k", 20)]).toEqual([true, true, false]);
    expect(q.take("k", 1001)).toBe(true);
    expect(q.take("other", 20)).toBe(true);
  });
});
