import { createDb, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import type { PushPayload, PushSender } from "./push";
import { localNow, runReminderTick } from "./reminders";

const ORIGIN = "http://localhost:3000";
const sentPushes: { endpoint: string; payload: PushPayload }[] = [];
const fakePush: PushSender = {
  publicKey: "test-public-key",
  async send(target, payload) {
    sentPushes.push({ endpoint: target.endpoint, payload });
    return target.endpoint.includes("gone") ? { ok: false, gone: true } : { ok: true, gone: false };
  },
};

let db: DB;
let app: ReturnType<typeof createApp>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (r: Response): Promise<any> => r.json();

beforeAll(async () => {
  db = await createDb({ dataDir: "memory://" });
  const auth = createAuth(db, { secret: "test-secret-test-secret-test-secret!!", baseURL: ORIGIN, trustedOrigins: [ORIGIN] });
  app = createApp(db, auth, { push: fakePush });
});

async function signUp(email: string) {
  const res = await app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ email, password: "correct-horse-battery", name: "Test" }),
  });
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { "content-type": "application/json", origin: ORIGIN, cookie, ...init.headers } });
}

const put = (body: object) => ({ method: "PUT", body: JSON.stringify(body) });

describe("slips", () => {
  it("stores slips and rejects check-ins and future days", async () => {
    const u = await signUp("slips@example.com");
    const h = await json(await u("/api/habits", { method: "POST", body: JSON.stringify({ name: "Sugar", kind: "quit", startDate: "2026-11-01" }) }));
    const ok = await json(await u(`/api/habits/${h.id}/entries/2026-11-05`, put({ kind: "slip", value: 1 })));
    expect(ok).toMatchObject({ date: "2026-11-05", kind: "slip", value: 1 });
    expect((await u(`/api/habits/${h.id}/entries/2026-11-06`, put({ kind: "done", value: 1 }))).status).toBe(400); // quit habits record slips
    expect((await u(`/api/habits/${h.id}/entries/2099-01-01`, put({ kind: "slip", value: 1 }))).status).toBe(400);
  });
});

describe("reminders", () => {
  it("computes local time in a time zone", () => {
    expect(localNow(new Date("2026-12-07T14:00:00Z"), "Asia/Kolkata")).toEqual({ date: "2026-12-07", time: "19:30" });
    expect(localNow(new Date("2026-12-07T20:00:00Z"), "Asia/Kolkata")).toEqual({ date: "2026-12-08", time: "01:30" });
  });

  it("sends due reminders once, skips done habits and drops dead subscriptions", async () => {
    const u = await signUp("remind@example.com");
    expect(await json(await u("/api/push/key"))).toEqual({ publicKey: "test-public-key" });
    const sub = (endpoint: string) => u("/api/push/subscribe", { method: "POST", body: JSON.stringify({ endpoint, keys: { p256dh: "p", auth: "a" }, timezone: "Asia/Kolkata" }) });
    expect((await sub("https://push.example.com/phone")).status).toBe(200);
    expect((await sub("https://push.example.com/gone-laptop")).status).toBe(200);
    expect((await u("/api/push/subscribe", { method: "POST", body: JSON.stringify({ endpoint: "https://x.io/1", keys: { p256dh: "p", auth: "a" }, timezone: "Mars/Olympus" }) })).status).toBe(400);

    const make = async (body: object) => json(await u("/api/habits", { method: "POST", body: JSON.stringify(body) }));
    const water = await make({ name: "Water", kind: "build", emoji: "💧", target: 8, unit: "glasses", reminderTime: "19:30", startDate: "2026-11-01" });
    const gym = await make({ name: "Gym", kind: "build", reminderTime: "19:30", startDate: "2026-11-01" });
    const smoke = await make({ name: "Smoking", kind: "quit", why: "my lungs", reminderTime: "19:30", startDate: "2026-12-01" });
    await make({ name: "No reminder", kind: "build", startDate: "2026-11-01" });
    await u(`/api/habits/${water.id}/entries/2026-12-07`, put({ kind: "done", value: 3 }));
    await u(`/api/habits/${gym.id}/entries/2026-12-07`, put({ kind: "done", value: 1 })); // already done: no reminder

    const now = new Date("2026-12-07T14:00:00Z"); // 19:30 in India
    const seen = new Set<string>();
    sentPushes.length = 0;
    const first = await runReminderTick(db, fakePush, now, seen);
    const phone = sentPushes.filter((p) => p.endpoint.endsWith("/phone")).map((p) => p.payload.title).sort();
    expect(phone).toEqual(["💧 Time for Water (3/8 glasses)", "🔥 7 days free from Smoking"]);
    expect(first.removed).toBe(1); // the "gone" laptop was cleaned up
    expect(first.sent).toBe(2);

    // the same minute again sends nothing new
    sentPushes.length = 0;
    expect((await runReminderTick(db, fakePush, now, seen)).sent).toBe(0);
    // a different minute: nothing is due
    expect((await runReminderTick(db, fakePush, new Date("2026-12-07T14:01:00Z"), new Set())).sent).toBe(0);

    expect((await json(await u("/api/push/test", { method: "POST" }))).sent).toBe(1);
    expect((await u("/api/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint: "https://push.example.com/phone" }) })).status).toBe(204);
    expect((await u("/api/push/test", { method: "POST" })).status).toBe(400);
  });
});
