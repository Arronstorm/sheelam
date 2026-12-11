/**
 * For whoever runs this server: make a one-time password reset link for someone
 * who is locked out (no email set up, Telegram not connected).
 *
 *   pnpm --filter @sheelam/api reset-link person@example.com
 *
 * The embedded database allows one process at a time, so stop the API first and
 * start it again afterwards. The link works once, for an hour. The person picks
 * their new password on the website; nobody else sees it.
 */
import { randomBytes } from "node:crypto";
import { createDb, eq, user } from "@sheelam/db";
import { createAuth } from "../src/auth";
import { env } from "../src/env";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: pnpm --filter @sheelam/api reset-link <email>");
  process.exit(1);
}

const db = await createDb({ url: env.databaseUrl });
const [u] = await db.select({ id: user.id, email: user.email }).from(user).where(eq(user.email, email));
if (!u) {
  console.error(`No account with the email ${email}`);
  process.exit(1);
}
const auth = createAuth(db, { secret: env.authSecret, baseURL: env.authUrl, trustedOrigins: [env.webOrigin] });
const ctx = await auth.$context;
const token = randomBytes(18).toString("base64url"); // 24 characters, like Better Auth's own
await ctx.internalAdapter.createVerificationValue({ value: u.id, identifier: `reset-password:${token}`, expiresAt: new Date(Date.now() + 3600_000) });
console.log(`Reset link for ${u.email} (works once, for 1 hour):\n${env.webOrigin}/reset-password?token=${token}`);
process.exit(0);
