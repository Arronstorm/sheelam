import { summarize, type EntryLike, type ISODate } from "@sheelam/core";
import { and, entries, eq, habits, inArray, isNull, pushSubscriptions, sql, type DB } from "@sheelam/db";
import type { PushPayload, PushSender } from "./push";

/** The calendar date and HH:MM wall-clock time in a time zone. */
export function localNow(now: Date, timeZone: string): { date: ISODate; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

type ReminderHabit = Parameters<typeof summarize>[0] & { name: string; emoji: string; why: string | null; unit: string | null };

/** The reminder for one habit on `date`, or null when there's nothing to say (done, rest day, or slipped). */
export function reminderFor(habit: ReminderHabit, es: EntryLike[], date: ISODate): Omit<PushPayload, "url" | "tag"> | null {
  const s = summarize(habit, es, date);
  if (habit.kind === "quit") {
    if (!s.doneToday) return null;
    return { title: `${habit.emoji} ${s.current} ${s.current === 1 ? "day" : "days"} free from ${habit.name}`, body: habit.why ? `Remember why: ${habit.why}` : "You're doing great. Keep going 💪" };
  }
  if (!s.dueToday || s.doneToday) return null;
  const value = es.filter((e) => e.date === date && e.kind === "done").reduce((n, e) => n + e.value, 0);
  const progress = habit.target > 1 ? ` (${value}/${habit.target} ${habit.unit ?? ""})`.replace(" )", ")") : "";
  return {
    title: `${habit.emoji} Time for ${habit.name}${progress}`,
    body: s.current > 0 ? `Keep your ${s.current}-${s.unit === "weeks" ? "week" : "day"} streak going 🔥` : "Small steps count. Start today 🌱",
  };
}

/**
 * Sends the reminders due at `now` (to the minute, in each device's own time zone).
 * Build habits are skipped if they're already done today or it's a rest day;
 * quit habits get an encouraging nudge unless you've slipped today.
 */
export async function runReminderTick(db: DB, sender: PushSender, now: Date, alreadySent: Set<string>) {
  const subs = await db.select().from(pushSubscriptions);
  if (!subs.length) return { sent: 0, removed: 0 };

  const userIds = [...new Set(subs.map((s) => s.userId))];
  const withReminders = await db
    .select()
    .from(habits)
    .where(and(inArray(habits.userId, userIds), isNull(habits.archivedAt), sql`${habits.reminderTime} is not null`));
  if (!withReminders.length) return { sent: 0, removed: 0 };

  let sent = 0, removed = 0;
  for (const sub of subs) {
    const { date, time } = localNow(now, sub.timezone);
    const due = withReminders.filter((h) => h.userId === sub.userId && h.reminderTime === time && h.startDate <= date);
    for (const habit of due) {
      const key = `${sub.id}:${habit.id}:${date}`;
      if (alreadySent.has(key)) continue;
      alreadySent.add(key);

      const es = await db.select({ date: entries.date, kind: entries.kind, value: entries.value }).from(entries).where(eq(entries.habitId, habit.id));
      const payload = reminderFor(habit, es, date);
      if (!payload) continue;

      const res = await sender.send({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, habitPayload(habit, payload));
      if (res.ok) sent++;
      if (res.gone) {
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
        removed++;
        break; // this device is gone; skip its other reminders
      }
    }
  }
  return { sent, removed };
}

const habitPayload = (habit: typeof habits.$inferSelect, p: Omit<PushPayload, "url" | "tag">): PushPayload => ({
  ...p,
  url: `/habits/${habit.id}`,
  tag: `habit-${habit.id}`,
});

/** Checks for due reminders at the start of every minute. */
export function startReminderScheduler(db: DB, sender: PushSender, extra: ((now: Date, sent: Set<string>) => Promise<{ sent: number }>)[] = []) {
  const sentKeys = new Set<string>();
  let day = "";
  const tick = async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    if (today !== day) { sentKeys.clear(); day = today; } // keep the dedupe set small
    try {
      let { sent } = await runReminderTick(db, sender, now, sentKeys);
      for (const run of extra) sent += (await run(now, sentKeys)).sent;
      if (sent) console.log(`Sent ${sent} reminder${sent === 1 ? "" : "s"}`);
    } catch (err) {
      console.error("Reminder tick failed:", err);
    }
  };
  let interval: ReturnType<typeof setInterval> | undefined;
  const first = setTimeout(() => {
    void tick();
    interval = setInterval(tick, 60_000);
  }, 60_000 - (Date.now() % 60_000) + 500);
  return () => { clearTimeout(first); if (interval) clearInterval(interval); };
}
