import { addDays, dayOfWeek, diffDays, eachDay, weekStart, type ISODate } from "./dates";

export type HabitKind = "build" | "quit";

export type Schedule =
  | { type: "daily" }
  | { type: "days"; days: number[] } // 0 = Sunday ... 6 = Saturday
  | { type: "weekly"; timesPerWeek: number };

export interface HabitLike {
  kind: HabitKind;
  schedule: Schedule;
  /** Build habits: amount needed for a day to count as done (1 = simple check-in). */
  target: number;
  startDate: ISODate;
  /** Quit habits: money saved per clean day. */
  costPerDay?: number | null;
}

export type EntryKind = "done" | "slip";

export interface EntryLike {
  date: ISODate;
  kind: EntryKind;
  value: number;
}

export type DayStatus =
  | "none" //    before the habit started
  | "future"
  | "done" //    build: target reached
  | "partial" // build: some progress, target not reached
  | "pending" // build: today, not done yet
  | "missed" //  build: scheduled day passed without reaching target
  | "rest" //    build: not a scheduled day (doesn't break the streak)
  | "open" //    build weekly: no entry, judged per week
  | "clean" //   quit: no slip
  | "slip"; //   quit: slipped

export const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365, 500, 1000] as const;

export function isScheduled(schedule: Schedule, date: ISODate): boolean {
  if (schedule.type === "days") return schedule.days.includes(dayOfWeek(date));
  return true;
}

/** Sum of "done" values per day, plus the set of slip days. */
export function indexEntries(entries: EntryLike[]) {
  const done = new Map<ISODate, number>();
  const slips = new Set<ISODate>();
  for (const e of entries) {
    if (e.kind === "slip") slips.add(e.date);
    else if (e.kind === "done") done.set(e.date, (done.get(e.date) ?? 0) + e.value);
  }
  return { done, slips };
}

type Index = ReturnType<typeof indexEntries>;

export function dayStatus(habit: HabitLike, entries: EntryLike[] | Index, date: ISODate, todayDate: ISODate): DayStatus {
  const idx = Array.isArray(entries) ? indexEntries(entries) : entries;
  if (date < habit.startDate) return "none";
  if (date > todayDate) return "future";

  if (habit.kind === "quit") return idx.slips.has(date) ? "slip" : "clean";

  const value = idx.done.get(date) ?? 0;
  const target = Math.max(1, habit.target);
  if (value >= target) return "done"; // a bonus check-in on a rest day still counts
  if (!isScheduled(habit.schedule, date)) return "rest";
  if (value > 0) return "partial";
  if (habit.schedule.type === "weekly") return date === todayDate ? "pending" : "open";
  return date === todayDate ? "pending" : "missed";
}

export interface StreakSummary {
  /** "days" for daily/specific-day habits and quit habits, "weeks" for X-times-a-week habits. */
  unit: "days" | "weeks";
  current: number;
  best: number;
  /** Build: days the target was reached. Quit: clean days since start. */
  totalSuccess: number;
  /** Quit: number of slips. Build: scheduled days (or weeks) missed. */
  totalFailures: number;
  /** 0..1 success rate over the whole history (today excluded if still pending). */
  rate: number;
  /** Quit habits with a cost: money saved so far. */
  moneySaved: number | null;
  /** Build habits: has today's target been reached? Quit: clean today? */
  doneToday: boolean;
  /** Build: is today a day this habit is expected? */
  dueToday: boolean;
}

export function summarize(habit: HabitLike, entries: EntryLike[], todayDate: ISODate): StreakSummary {
  const idx = indexEntries(entries);
  if (habit.startDate > todayDate) {
    return { unit: habit.schedule.type === "weekly" ? "weeks" : "days", current: 0, best: 0, totalSuccess: 0, totalFailures: 0, rate: 0, moneySaved: habit.kind === "quit" && habit.costPerDay ? 0 : null, doneToday: false, dueToday: false };
  }
  if (habit.kind === "quit") return summarizeQuit(habit, idx, todayDate);
  if (habit.schedule.type === "weekly") return summarizeWeekly(habit, habit.schedule.timesPerWeek, idx, todayDate);
  return summarizeDaily(habit, idx, todayDate);
}

function summarizeQuit(habit: HabitLike, idx: Index, todayDate: ISODate): StreakSummary {
  let run = 0, best = 0, clean = 0, slips = 0;
  for (const d of eachDay(habit.startDate, todayDate)) {
    if (idx.slips.has(d)) { slips++; run = 0; }
    else { clean++; run++; best = Math.max(best, run); }
  }
  const totalDays = diffDays(habit.startDate, todayDate) + 1;
  return {
    unit: "days",
    current: run,
    best,
    totalSuccess: clean,
    totalFailures: slips,
    rate: totalDays ? clean / totalDays : 0,
    moneySaved: habit.costPerDay ? round2(clean * habit.costPerDay) : null,
    doneToday: !idx.slips.has(todayDate),
    dueToday: true,
  };
}

function summarizeDaily(habit: HabitLike, idx: Index, todayDate: ISODate): StreakSummary {
  let run = 0, best = 0, done = 0, missed = 0;
  for (const d of eachDay(habit.startDate, todayDate)) {
    const s = dayStatus(habit, idx, d, todayDate);
    if (s === "done") {
      done++; run++; best = Math.max(best, run);
    } else if (s === "missed" || s === "partial") {
      if (d !== todayDate) { missed++; run = 0; }
    }
    // "rest" and today's "pending"/"partial" neither add nor break
  }
  const judged = done + missed;
  return {
    unit: "days",
    current: run,
    best,
    totalSuccess: done,
    totalFailures: missed,
    rate: judged ? done / judged : 0,
    moneySaved: null,
    doneToday: dayStatus(habit, idx, todayDate, todayDate) === "done",
    dueToday: isScheduled(habit.schedule, todayDate),
  };
}

function summarizeWeekly(habit: HabitLike, timesPerWeek: number, idx: Index, todayDate: ISODate): StreakSummary {
  const target = Math.max(1, habit.target);
  const perWeek = Math.max(1, Math.min(7, timesPerWeek));
  const thisWeek = weekStart(todayDate);
  let run = 0, best = 0, goodWeeks = 0, badWeeks = 0, doneDays = 0;
  for (let w = weekStart(habit.startDate); w <= thisWeek; w = addDays(w, 7)) {
    const from = w < habit.startDate ? habit.startDate : w;
    const to = addDays(w, 6) > todayDate ? todayDate : addDays(w, 6);
    let count = 0;
    for (const d of eachDay(from, to)) if ((idx.done.get(d) ?? 0) >= target) count++;
    doneDays += count;
    // A first partial week only needs as many check-ins as it had days.
    const needed = Math.min(perWeek, eachDay(from, addDays(w, 6)).length);
    if (count >= needed) { goodWeeks++; run++; best = Math.max(best, run); }
    else if (w !== thisWeek) { badWeeks++; run = 0; }
    // the current week is still in progress: it can't break the streak yet
  }
  const judged = goodWeeks + badWeeks;
  return {
    unit: "weeks",
    current: run,
    best,
    totalSuccess: doneDays,
    totalFailures: badWeeks,
    rate: judged ? goodWeeks / judged : 0,
    moneySaved: null,
    doneToday: (idx.done.get(todayDate) ?? 0) >= target,
    dueToday: true,
  };
}

/** Check-ins counted towards the target in the week containing `date`. */
export function weekProgress(habit: HabitLike, entries: EntryLike[], date: ISODate): { count: number; needed: number } {
  const idx = indexEntries(entries);
  const w = weekStart(date);
  const target = Math.max(1, habit.target);
  let count = 0;
  for (const d of eachDay(w, addDays(w, 6))) if ((idx.done.get(d) ?? 0) >= target) count++;
  const needed = habit.schedule.type === "weekly" ? habit.schedule.timesPerWeek : 7;
  return { count, needed };
}

export function milestones(best: number, current: number) {
  return {
    achieved: MILESTONES.filter((m) => m <= best),
    next: MILESTONES.find((m) => m > current) ?? null,
  };
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}
