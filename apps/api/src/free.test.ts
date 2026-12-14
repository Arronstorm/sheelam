import { createDb, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";

const ORIGIN = "http://localhost:3000";

let db: DB;
let app: ReturnType<typeof createApp>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (r: Response): Promise<any> => r.json();

beforeAll(async () => {
  db = await createDb({ dataDir: "memory://" });
  const auth = createAuth(db, { secret: "test-secret-test-secret-test-secret!!", baseURL: ORIGIN, trustedOrigins: [ORIGIN] });
  app = createApp(db, auth);
});

async function signUp(name: string) {
  const res = await app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ email: `${name.toLowerCase()}@example.com`, password: "correct-horse-battery", name }),
  });
  const body = await json(res);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const call = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { "content-type": "application/json", origin: ORIGIN, cookie, ...init.headers } });
  return Object.assign(call, { id: body.user.id as string });
}

type Client = Awaited<ReturnType<typeof signUp>>;
const post = (u: Client, path: string, body: unknown = {}) => u(path, { method: "POST", body: JSON.stringify(body) });
const mkHabit = (u: Client, body: Record<string, unknown>) => post(u, "/api/habits", { kind: "build", startDate: "2026-01-01", ...body });

describe("Everything is free", () => {
  it("has no limits on build habits, quit habits or archived habits", async () => {
    const u = await signUp("Unlimited");
    for (let i = 0; i < 8; i++) expect((await mkHabit(u, { name: `Build ${i}` })).status).toBe(201);
    for (let i = 0; i < 3; i++) expect((await mkHabit(u, { name: `Quit ${i}`, kind: "quit" })).status).toBe(201);
    const [first] = await json(await u("/api/habits"));
    expect((await u(`/api/habits/${first.id}`, { method: "PATCH", body: JSON.stringify({ archived: true }) })).status).toBe(200);
    expect((await u(`/api/habits/${first.id}`, { method: "PATCH", body: JSON.stringify({ archived: false }) })).status).toBe(200);
    expect(await json(await u("/api/me"))).toEqual({ admin: false }); // no plan, no limits
  });
});
