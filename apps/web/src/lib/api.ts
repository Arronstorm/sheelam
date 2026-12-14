"use client";
import { summarize, today, type EntryKind, type EntryLike, type HabitKind, type ISODate, type Schedule, type StreakSummary } from "@sheelam/core";
import type { HabitCreateInput, HabitUpdateInput } from "@sheelam/validators";
import useSWR, { mutate } from "swr";
import { isServerDown, looksLikeRestart, reportServerDown } from "./server-status";
import { applyEntry, applyQueue, enqueue, isNetworkError, loadCached, saveCached } from "./offline";

export interface ApiEntry extends EntryLike {
  habitId?: string;
}

export interface ApiHabit {
  id: string;
  name: string;
  kind: HabitKind;
  emoji: string;
  color: string;
  why: string | null;
  schedule: Schedule;
  target: number;
  unit: string | null;
  costPerDay: number | null;
  reminderTime: string | null;
  position: number;
  startDate: ISODate;
  archivedAt: string | null;
  createdAt: string;
  entries: ApiEntry[];
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "content-type": "application/json", ...init.headers }, credentials: "same-origin" });
  if (looksLikeRestart(res)) {
    reportServerDown();
    throw new ApiError(503, "Sheelam is updating. Try again in a moment.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`);
  return body as T;
}

const HABITS_KEY = "/api/habits";

/** Habits, kept on this device too so Today opens offline. Check-ins waiting to sync are layered on top. */
export function useHabits() {
  return useSWR<ApiHabit[]>(
    HABITS_KEY,
    async (url: string) => {
      const list = applyQueue(await request<ApiHabit[]>(url));
      saveCached(HABITS_KEY, list);
      return list;
    },
    { revalidateOnFocus: true, fallbackData: loadCached<ApiHabit[]>(HABITS_KEY) },
  );
}

export function useHabit(id: string) {
  const q = useHabits();
  return { ...q, data: q.data?.find((h) => h.id === id) };
}

export async function createHabit(input: HabitCreateInput) {
  const h = await request<ApiHabit>(HABITS_KEY, { method: "POST", body: JSON.stringify(input) });
  await mutate(HABITS_KEY);
  return h;
}

export async function updateHabit(id: string, input: HabitUpdateInput) {
  await request(`${HABITS_KEY}/${id}`, { method: "PATCH", body: JSON.stringify(input) });
  await mutate(HABITS_KEY);
}

export async function deleteHabit(id: string) {
  await request(`${HABITS_KEY}/${id}`, { method: "DELETE" });
  await mutate(HABITS_KEY);
}

export interface EntryInput {
  kind: EntryKind;
  /** 0 removes the entry */
  value: number;
}

/** Create, update or remove one day's entry. Updates the UI optimistically. */
export async function saveEntry(habit: ApiHabit, date: ISODate, input: EntryInput) {
  const apply = (list: ApiHabit[] = []) => applyEntry(list, habit.id, date, input);
  await mutate<ApiHabit[]>(
    HABITS_KEY,
    async (current) => {
      const next = apply(current);
      try {
        await request(`${HABITS_KEY}/${habit.id}/entries/${date}`, { method: "PUT", body: JSON.stringify(input) });
      } catch (err) {
        // Offline (or mid-update): keep the check-in on this device and send it when the server is back.
        if (!isNetworkError(err) && !isServerDown()) throw err;
        enqueue({ habitId: habit.id, date, input });
      }
      saveCached(HABITS_KEY, next);
      return next;
    },
    { optimisticData: (current) => apply(current), rollbackOnError: true, revalidate: false },
  );
}

/** Shorthand: set the check-in value (build) or slip (quit) for a day. */
export function setEntry(habit: ApiHabit, date: ISODate, value: number) {
  return saveEntry(habit, date, { kind: habit.kind === "quit" ? "slip" : "done", value });
}

export function entryOn(habit: ApiHabit, date: ISODate, kind: EntryKind = habit.kind === "quit" ? "slip" : "done") {
  return habit.entries.find((e) => e.date === date && e.kind === kind);
}

export function valueOn(habit: ApiHabit, date: ISODate) {
  return habit.entries.filter((e) => e.date === date && e.kind === "done").reduce((s, e) => s + e.value, 0);
}

export function summaryOf(habit: ApiHabit, todayDate: ISODate = today()): StreakSummary {
  return summarize(habit, habit.entries, todayDate);
}

/* ---------- Server config ---------- */

/** How "Forgot password" helps: links by email or Telegram, and/or requests an admin answers. Null when it's off. */
export interface ServerConfig { passwordReset: { email: boolean; telegram: boolean; admin: boolean } | null }

/** What this server offers: password reset. Works signed out. */
export function useServerConfig() {
  return useSWR<ServerConfig>("/api/config", (url: string) => request<ServerConfig>(url), { revalidateOnFocus: false });
}
