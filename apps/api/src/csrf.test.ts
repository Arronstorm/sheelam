import { createDb, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";

const ORIGIN = "http://localhost:3000";
let db: DB;
let app: ReturnType<typeof createApp>;
let cookie = "";

beforeAll(async () => {
  db = await createDb({ dataDir: "memory://" });
  app = createApp(db, createAuth(db, { secret: "test-secret-test-secret-test-secret!!", baseURL: ORIGIN, trustedOrigins: [ORIGIN] }), { webOrigin: ORIGIN });
  const res = await app.request("/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: JSON.stringify({ email: "sam@example.com", password: "correct-horse-battery", name: "Sam" }) });
  cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
});

const habit = (headers: Record<string, string>) =>
  app.request("/api/habits", { method: "POST", headers: { cookie, ...headers }, body: JSON.stringify({ name: "Read", kind: "build", startDate: "2026-01-01" }) });

describe("Requests from other websites", () => {
  it("refuses changes sent from another site, even a sibling subdomain", async () => {
    expect((await habit({ "content-type": "text/plain", origin: "https://evil.example" })).status).toBe(403);
    expect((await habit({ "content-type": "application/json", origin: "https://other.localhost:3000" })).status).toBe(403);
    expect((await habit({ "content-type": "text/plain", "sec-fetch-site": "same-site" })).status).toBe(403);
    expect((await habit({ "content-type": "text/plain", "sec-fetch-site": "cross-site" })).status).toBe(403);
    const list = await (await app.request("/api/habits", { headers: { cookie } })).json();
    expect(list).toHaveLength(0);
  });

  it("allows Sheelam's own pages", async () => {
    expect((await habit({ "content-type": "application/json", origin: ORIGIN })).status).toBe(201);
    expect((await habit({ "content-type": "application/json", "sec-fetch-site": "same-origin" })).status).toBe(201);
  });

  it("doesn't block reading (browsers never show other sites the answer)", async () => {
    expect((await app.request("/api/habits", { headers: { cookie, origin: "https://evil.example" } })).status).toBe(200);
  });
});
