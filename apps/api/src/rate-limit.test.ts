import { createDb, type DB } from "@sheelam/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth, SIGN_IN_PER_MINUTE } from "./auth";

const ORIGIN = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret!!";

let db: DB;
beforeAll(async () => {
  db = await createDb({ dataDir: "memory://" });
});

function appWith(signInPerMinute?: number) {
  const auth = createAuth(db, { secret: SECRET, baseURL: ORIGIN, trustedOrigins: [ORIGIN], clientIpHeader: "cf-connecting-ip", rateLimitEnabled: true, signInPerMinute });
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

describe("Sign-in rate limits", () => {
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
