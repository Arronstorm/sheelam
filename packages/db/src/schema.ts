import type { EntryKind, HabitKind, Schedule } from "@sheelam/core";
import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

/* ---------- Auth tables (Better Auth) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** True once the person has picked their own name (at sign-up, on Today or in Settings). */
  nameChosen: boolean("name_chosen").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ---------- App tables ---------- */

export const habits = pgTable(
  "habits",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<HabitKind>().notNull(),
    emoji: text("emoji").notNull().default("🔥"),
    color: text("color").notNull().default("orange"),
    why: text("why"),
    schedule: jsonb("schedule").$type<Schedule>().notNull().default({ type: "daily" }),
    target: integer("target").notNull().default(1),
    unit: text("unit"),
    costPerDay: doublePrecision("cost_per_day"),
    /** "HH:MM" in the user's local time, or null for no reminder */
    reminderTime: text("reminder_time"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    position: integer("position").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("habits_user_idx").on(t.userId)],
);

export const entries = pgTable(
  "entries",
  {
    id: id(),
    habitId: text("habit_id").notNull().references(() => habits.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    kind: text("kind").$type<EntryKind>().notNull(),
    value: integer("value").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("entries_habit_date_kind_uq").on(t.habitId, t.date, t.kind), index("entries_user_idx").on(t.userId)],
);

/** Web Push subscriptions (one per browser/device). */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** IANA time zone of the device, e.g. "Asia/Kolkata" */
    timezone: text("timezone").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("push_user_idx").on(t.userId)],
);

/* ---------- Telegram ---------- */

/** A Telegram chat linked to a Sheelam account (one chat per user). */
export const telegramLinks = pgTable("telegram_links", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  chatId: text("chat_id").notNull().unique(),
  username: text("username"),
  timezone: text("timezone").notNull(),
  createdAt: createdAt(),
});

/** Short-lived codes for linking Telegram: /start <code>. */
export const telegramLinkCodes = pgTable("telegram_link_codes", {
  code: text("code").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  timezone: text("timezone").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Connect links the bot sends to chats that aren't linked yet: /telegram/connect?code=... */
export const telegramChatClaims = pgTable("telegram_chat_claims", {
  code: text("code").primaryKey(),
  chatId: text("chat_id").notNull(),
  username: text("username"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/* ---------- Admin ---------- */

/** Account status for the admin portal: when someone was last active, and whether they're blocked. */
export const userStatus = pgTable("user_status", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  /** Blocked accounts can't sign in. Their data stays until someone deletes it. */
  blockedAt: timestamp("blocked_at", { withTimezone: true }),
});

/** "Forgot password" requests, so an admin can help when a link couldn't be sent. */
export const passwordResetRequests = pgTable(
  "password_reset_requests",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** Where the link went: "email", "telegram", "email+telegram", or null when it couldn't be sent */
    sentVia: text("sent_via"),
    createdAt: createdAt(),
    /** When an admin sent a link or dismissed the request */
    handledAt: timestamp("handled_at", { withTimezone: true }),
  },
  (t) => [index("password_reset_requests_user_idx").on(t.userId)],
);

export type Habit = typeof habits.$inferSelect;
export type Entry = typeof entries.$inferSelect;
