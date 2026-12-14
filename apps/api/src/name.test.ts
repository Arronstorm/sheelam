import { createDb, eq, user, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";

const ORIGIN = "http://localhost:3000";
const H = { "content-type": "application/json", origin: ORIGIN };

let db: DB;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  db = await createDb({ dataDir: "memory://" });
  app = createApp(db, createAuth(db, { secret: "test-secret-test-secret-test-secret!!", baseURL: ORIGIN, trustedOrigins: [ORIGIN] }));
});

const post = (path: string, body: unknown, cookie = "") => app.request(path, { method: "POST", headers: { ...H, cookie }, body: JSON.stringify(body) });
const session = async (cookie: string) => (await (await app.request("/api/auth/get-session", { headers: { cookie } })).json()) as { user: { name: string; nameChosen: boolean } };
async function signUp(email: string, name: string) {
  const res = await post("/api/auth/sign-up/email", { email, password: "correct-horse-battery", name });
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

describe("Chosen names", () => {
  it("counts the name given at sign-up as chosen, even if it matches the email", async () => {
    const cookie = await signUp("test@example.com", "test");
    expect((await session(cookie)).user).toMatchObject({ name: "test", nameChosen: true });
  });

  it("remembers a name saved later, even the same one", async () => {
    const cookie = await signUp("riya.k@example.com", "riya.k");
    // An older account, named after its email before names were asked for.
    await db.update(user).set({ nameChosen: false }).where(eq(user.email, "riya.k@example.com"));
    expect((await session(cookie)).user.nameChosen).toBe(false);
    expect((await post("/api/auth/update-user", { name: "riya.k" }, cookie)).status).toBe(200);
    expect((await session(cookie)).user).toMatchObject({ name: "riya.k", nameChosen: true });
  });

  it("can't be set by the person directly", async () => {
    const cookie = await signUp("sam@example.com", "Sam");
    await db.update(user).set({ nameChosen: false }).where(eq(user.email, "sam@example.com"));
    const res = await post("/api/auth/update-user", { nameChosen: true }, cookie);
    expect(res.status).toBe(400);
    expect((await session(cookie)).user.nameChosen).toBe(false);
  });
});
