import { createDb } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";

const ORIGIN = "http://localhost:3000";
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const db = await createDb({ dataDir: "memory://" });
  const auth = createAuth(db, { secret: "test-secret-test-secret-test-secret!!", baseURL: ORIGIN, trustedOrigins: [ORIGIN] });
  app = createApp(db, auth);
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (r: Response): Promise<any> => r.json();

async function signUp(email: string) {
  const res = await app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ email, password: "correct-horse-battery", name: "Test" }),
  });
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { "content-type": "application/json", origin: ORIGIN, cookie, ...init.headers } });
}

describe("API", () => {
  it("rejects requests without a session", async () => {
    expect((await app.request("/api/habits")).status).toBe(401);
  });

  it("creates habits, records check-ins and slips, and isolates users", async () => {
    const alice = await signUp("alice@example.com");

    const gym = await json(await alice("/api/habits", {
      method: "POST",
      body: JSON.stringify({ name: "Gym", kind: "build", schedule: { type: "days", days: [1, 3, 5] }, startDate: "2026-12-01" }),
    }));
    expect(gym.id).toBeTruthy();

    const smoke = await json(await alice("/api/habits", {
      method: "POST",
      // a quit habit is forced to daily / target 1
      body: JSON.stringify({ name: "Smoking", kind: "quit", schedule: { type: "weekly", timesPerWeek: 2 }, costPerDay: 150, startDate: "2026-12-01" }),
    }));
    expect(smoke.schedule).toEqual({ type: "daily" });

    expect((await alice(`/api/habits/${gym.id}/entries/2026-12-02`, { method: "PUT", body: JSON.stringify({ kind: "done", value: 1 }) })).status).toBe(200);
    expect((await alice(`/api/habits/${smoke.id}/entries/2026-12-03`, { method: "PUT", body: JSON.stringify({ kind: "slip", value: 1 }) })).status).toBe(200);
    // wrong entry kind for the habit type
    expect((await alice(`/api/habits/${smoke.id}/entries/2026-12-04`, { method: "PUT", body: JSON.stringify({ kind: "done", value: 1 }) })).status).toBe(400);
    // before the start date
    expect((await alice(`/api/habits/${gym.id}/entries/2026-11-20`, { method: "PUT", body: JSON.stringify({ kind: "done", value: 1 }) })).status).toBe(400);

    const list = await json(await alice("/api/habits"));
    expect(list).toHaveLength(2);
    expect(list.find((h: { id: string }) => h.id === smoke.id).entries).toEqual([{ habitId: smoke.id, date: "2026-12-03", kind: "slip", value: 1 }]);

    // undo the check-in
    expect((await alice(`/api/habits/${gym.id}/entries/2026-12-02`, { method: "PUT", body: JSON.stringify({ kind: "done", value: 0 }) })).status).toBe(204);

    // another user can't see or touch Alice's habits
    const bob = await signUp("bob@example.com");
    expect(await json(await bob("/api/habits"))).toEqual([]);
    expect((await bob(`/api/habits/${gym.id}`, { method: "DELETE" })).status).toBe(404);
    expect((await bob(`/api/habits/${gym.id}/entries/2026-12-02`, { method: "PUT", body: JSON.stringify({ kind: "done", value: 1 }) })).status).toBe(404);

    // a partial update leaves the other fields alone (regression: schema defaults used to reset them)
    await alice(`/api/habits/${gym.id}`, { method: "PATCH", body: JSON.stringify({ emoji: "🏋️", color: "sky", target: 2 }) });
    const patched = await json(await alice(`/api/habits/${gym.id}`, { method: "PATCH", body: JSON.stringify({ name: "Gym 💪", archived: true }) }));
    expect(patched).toMatchObject({ name: "Gym 💪", emoji: "🏋️", color: "sky", target: 2, schedule: { type: "days", days: [1, 3, 5] } });
    expect(patched.archivedAt).toBeTruthy();
    expect((await alice(`/api/habits/${gym.id}`, { method: "DELETE" })).status).toBe(204);
  });

  it("validates input", async () => {
    const carol = await signUp("carol@example.com");
    const res = await carol("/api/habits", { method: "POST", body: JSON.stringify({ name: "", kind: "build", startDate: "2026-13-45" }) });
    expect(res.status).toBe(400);
  });
});
