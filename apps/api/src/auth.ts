import { account, session, user, verification, type DB } from "@sheelam/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

export interface AuthConfig {
  secret: string;
  baseURL: string;
  trustedOrigins: string[];
  /**
   * Delivers a password-reset link (by email, Telegram, or both).
   * Leave out and "Forgot password" is turned off.
   */
  sendResetLink?: (to: { id: string; email: string; name: string }, url: string) => Promise<void>;
}

/** Reset links work for an hour. */
const RESET_LINK_SECONDS = 60 * 60;

export function createAuth(db: DB, cfg: AuthConfig) {
  const sendResetLink = cfg.sendResetLink;
  return betterAuth({
    secret: cfg.secret,
    baseURL: cfg.baseURL,
    basePath: "/api/auth",
    trustedOrigins: cfg.trustedOrigins,
    database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification } }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      // A new password signs you out everywhere else.
      revokeSessionsOnPasswordReset: true,
      ...(sendResetLink ? { sendResetPassword: async ({ user: u, url }: { user: { id: string; email: string; name: string }; url: string }) => sendResetLink(u, url) } : {}),
    },
    // Deleting an account needs the password. Every table cascades from the user row.
    user: { deleteUser: { enabled: true } },
  });
}

export type Auth = ReturnType<typeof createAuth>;
