import { isValidISODate } from "@sheelam/core";
import { z } from "zod";

export const HABIT_COLORS = ["orange", "rose", "violet", "sky", "emerald", "amber", "slate"] as const;
export type HabitColor = (typeof HABIT_COLORS)[number];

const isoDate = z.string().refine(isValidISODate, "Invalid date (expected YYYY-MM-DD)");
const hhmm = (what: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, `${what} must be HH:MM`);

export const scheduleSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("daily") }),
  z.object({ type: z.literal("days"), days: z.array(z.number().int().min(0).max(6)).min(1).max(7) }),
  z.object({ type: z.literal("weekly"), timesPerWeek: z.number().int().min(1).max(7) }),
]);

/** Habit fields without defaults. Defaults live only on create: in Zod 4, `.partial()`
 *  keeps `.default()`, which would make every PATCH reset omitted fields. */
const habitFields = {
  name: z.string().trim().min(1, "Give your habit a name").max(60),
  kind: z.enum(["build", "quit"]),
  emoji: z.string().trim().min(1).max(16),
  color: z.enum(HABIT_COLORS),
  why: z.string().trim().max(280).nullish(),
  schedule: scheduleSchema,
  target: z.number().int().min(1).max(100_000),
  unit: z.string().trim().max(20).nullish(),
  costPerDay: z.number().min(0).max(1_000_000).nullish(),
  reminderTime: hhmm("Reminder time").nullish(),
  startDate: isoDate,
};

export const habitCreateSchema = z.object({
  ...habitFields,
  emoji: habitFields.emoji.default("🔥"),
  color: habitFields.color.default("orange"),
  schedule: habitFields.schedule.default({ type: "daily" }),
  target: habitFields.target.default(1),
});
export type HabitCreateInput = z.input<typeof habitCreateSchema>;

export const habitUpdateSchema = z.object(habitFields).partial().extend({
  archived: z.boolean().optional(),
});
export type HabitUpdateInput = z.input<typeof habitUpdateSchema>;

/** Set the value for one day. value 0 removes the entry. */
export const entrySetSchema = z.object({
  kind: z.enum(["done", "slip"]),
  value: z.number().int().min(0).max(100_000),
});
export type EntrySetInput = z.input<typeof entrySetSchema>;

export const dateParamSchema = isoDate;

export const pushSubscribeSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  timezone: z.string().min(1).max(64).refine((tz) => {
    try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
  }, "Unknown time zone"),
});
export type PushSubscribeInput = z.input<typeof pushSubscribeSchema>;

export const timezoneSchema = z.string().max(64).refine((tz) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, "Unknown time zone");


