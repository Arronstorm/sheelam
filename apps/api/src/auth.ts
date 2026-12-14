import { account, session, user, verification, type DB } from "@sheelam/db";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { AccountLock, DEFAULT_LIMITS, Quota, type AuthLimits } from "./limits";
import { isBlocked, touchLastSeen } from "./status";

export interface AuthConfig {
  secret: string;
  baseURL: string;
  trustedOrigins: string[];
  /**
   * Delivers a password-reset link (by email, Telegram, or both).
   * Leave out and "Forgot password" is turned off.
   */
  sendResetLink?: (to: { id: string; email: string; name: string }, url: string) => Promise<void>;
  /**
   * Header that carries the visitor's real IP, set by a proxy you trust (for example
   * "cf-connecting-ip" behind Cloudflare). Rate limits are counted per IP. Without it,
   * every visitor shares one bucket, so a few sign-ups at once can lock everyone out.
   */
  clientIpHeader?: string;
  /**
   * Sign-in protection (see limits.ts). Per-visitor limits are generous because people on
   * the same mobile network, college or office Wi-Fi can share one IP.
   */
  limits?: Partial<AuthLimits>;
  /** Per-visitor (IP) limits are on in production by default. Tests turn them on to check them. */
  rateLimitEnabled?: boolean;
}

/** Reset links work for an hour. */
export const RESET_LINK_SECONDS = 60 * 60;

const LOCKED = (ms: number) => {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  return `Too many wrong passwords for this account. Try again in ${mins} ${mins === 1 ? "minute" : "minutes"}, or use "Forgot password".`;
};

export function createAuth(db: DB, cfg: AuthConfig) {
  const sendResetLink = cfg.sendResetLink;
  const limits: AuthLimits = { ...DEFAULT_LIMITS, ...withoutEmpty(cfg.limits) };
  // Per account: wrong passwords from anywhere count, and reset links are capped.
  const lock = new AccountLock(limits.lockAfterFailures, limits.lockMinutes * 60_000);
  const resetsPerAccount = new Quota(limits.resetsPerAccountPerHour, 3600_000);
  const emailOf = (body: unknown) => {
    const e = (body as { email?: unknown } | undefined)?.email;
    return typeof e === "string" ? e.trim().toLowerCase() : null;
  };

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
      ...(sendResetLink
        ? {
            sendResetPassword: async ({ user: u, url }: { user: { id: string; email: string; name: string }; url: string }) => {
              // Past the hourly cap, quietly send nothing: the reply looks the same either way.
              if (!resetsPerAccount.take(u.id)) return;
              await sendResetLink(u, url);
            },
          }
        : {}),
      // A new password (from a reset link) lifts any wait on the account.
      onPasswordReset: async ({ user: u }) => lock.clear(u.email.toLowerCase()),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const email = emailOf(ctx.body);
        const wait = email ? lock.waitFor(email) : 0;
        if (wait) throw new APIError("TOO_MANY_REQUESTS", { message: LOCKED(wait) });
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const email = emailOf(ctx.body);
        if (!email) return;
        const r = ctx.context.returned;
        if (isAPIError(r)) {
          if (r.statusCode === 401) lock.fail(email);
        } else {
          lock.clear(email);
        }
      }),
    },
    // Deleting an account needs the password. Every table cascades from the user row.
    user: {
      deleteUser: { enabled: true },
      // Set by the server only: whether the person has picked their own name.
      additionalFields: { nameChosen: { type: "boolean", defaultValue: false, input: false } },
    },
    databaseHooks: {
      user: {
        // Sign-up asks for a first name, and saving a name later counts as choosing it,
        // so "What should we call you?" never asks again, whatever the name is.
        create: { before: async (u) => ({ data: { ...u, nameChosen: true } }) },
        update: { before: async (u) => ("name" in u ? { data: { ...u, nameChosen: true } } : undefined) },
      },
      session: {
        create: {
          // Blocked accounts can't sign in (an admin blocks them in the admin portal).
          before: async (s) => {
            if (await isBlocked(db, s.userId)) {
              throw new APIError("FORBIDDEN", { message: "This account has been blocked. Contact the person who runs this Sheelam." });
            }
          },
          after: async (s) => {
            await touchLastSeen(db, s.userId, true).catch(() => {});
          },
        },
      },
    },
    rateLimit: {
      ...(cfg.rateLimitEnabled !== undefined ? { enabled: cfg.rateLimitEnabled } : {}),
      customRules: {
        "/sign-in/*": { window: 60, max: limits.signInPerMinute },
        "/sign-up/*": { window: 60, max: limits.signInPerMinute },
        "/request-password-reset": { window: 600, max: limits.resetRequestsPer10Min },
        "/forget-password": { window: 600, max: limits.resetRequestsPer10Min },
        // Checking who's signed in only reads your own session and can't guess passwords,
        // so it isn't limited (every page load does it, and shared networks share an IP).
        "/get-session": false,
      },
    },
    ...(cfg.clientIpHeader ? { advanced: { ipAddress: { ipAddressHeaders: [cfg.clientIpHeader] } } } : {}),
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Settings left empty fall back to the defaults. */
const withoutEmpty = <T extends object>(o: T | undefined) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;
