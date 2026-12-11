"use client";
import type { ISODate } from "@sheelam/core";
import { useSyncExternalStore } from "react";
import { mutate } from "swr";
import type { ApiHabit, EntryInput } from "./api";

/**
 * Offline check-ins. Your habits are kept on this device, so Today opens without
 * a connection. A check-in made offline is queued here and sent, in order, as
 * soon as the connection is back. Everything is cleared on sign-out.
 */

const QUEUE_KEY = "sheelam:queue";
const CACHE_PREFIX = "sheelam:cache:";
const USER_KEY = "sheelam:user";

export interface QueuedEntry { habitId: string; date: ISODate; input: EntryInput }
export interface CachedUser { id: string; name: string; email: string }

const storage = () => (typeof window === "undefined" ? null : window.localStorage);
function read<T>(key: string, fallback: T): T {
  try {
    const raw = storage()?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    storage()?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: offline support just stays off.
  }
}

export const loadCached = <T>(key: string): T | undefined => read<T | undefined>(CACHE_PREFIX + key, undefined);
export const saveCached = (key: string, data: unknown) => write(CACHE_PREFIX + key, data);

export const cachedUser = () => read<CachedUser | null>(USER_KEY, null);
/** Remembers who is signed in, and wipes another account's offline data. */
export function rememberUser(u: CachedUser) {
  const prev = cachedUser();
  if (prev && prev.id !== u.id) clearOfflineData();
  write(USER_KEY, { id: u.id, name: u.name, email: u.email });
}

export function clearOfflineData() {
  const s = storage();
  if (!s) return;
  for (const k of Object.keys(s)) if (k.startsWith("sheelam:cache:") || k === QUEUE_KEY || k === USER_KEY) s.removeItem(k);
  notify();
}

/* ---------- Queue ---------- */

export const queued = (): QueuedEntry[] => read<QueuedEntry[]>(QUEUE_KEY, []);
const sameSlot = (a: QueuedEntry, b: QueuedEntry) => a.habitId === b.habitId && a.date === b.date && a.input.kind === b.input.kind;

export function enqueue(e: QueuedEntry) {
  const q = queued();
  const i = q.findIndex((x) => sameSlot(x, e));
  // Later changes to the same day win.
  if (i >= 0) q[i] = e;
  else q.push(e);
  write(QUEUE_KEY, q);
  notify();
}

/** fetch() rejects with a TypeError when there's no connection. */
export const isNetworkError = (err: unknown) => err instanceof TypeError || (typeof navigator !== "undefined" && !navigator.onLine);

/** Puts one check-in on a habit list: used for optimistic updates and to replay the queue. */
export function applyEntry(list: ApiHabit[], habitId: string, date: ISODate, input: EntryInput): ApiHabit[] {
  return list.map((h) => {
    if (h.id !== habitId) return h;
    const rest = h.entries.filter((e) => !(e.date === date && e.kind === input.kind));
    if (input.value <= 0) return { ...h, entries: rest };
    return { ...h, entries: [...rest, { date, kind: input.kind, value: input.kind === "done" ? input.value : 1 }] };
  });
}

/** Server data with the not-yet-synced check-ins on top. */
export const applyQueue = (list: ApiHabit[]) => queued().reduce((l, q) => applyEntry(l, q.habitId, q.date, q.input), list);

let flushing = false;

/** Sends queued check-ins. Stops at the first network failure and tries again later. */
export async function flushQueue() {
  if (flushing || typeof navigator === "undefined" || !navigator.onLine || !queued().length) return;
  flushing = true;
  let sent = 0;
  try {
    for (const q of queued()) {
      let res: Response;
      try {
        res = await fetch(`/api/habits/${q.habitId}/entries/${q.date}`, { method: "PUT", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify(q.input) });
      } catch {
        break; // still offline
      }
      if (res.status === 401 || res.status >= 500) break; // signed out or server trouble: keep it for later
      // Sent, or refused for good (the habit was deleted, a day out of range): either way it's done.
      write(QUEUE_KEY, queued().filter((x) => !sameSlot(x, q)));
      sent++;
    }
  } finally {
    flushing = false;
    notify();
    if (sent) await mutate("/api/habits");
  }
}

/* ---------- State for the banner ---------- */

const listeners = new Set<() => void>();
function notify() {
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("online", l);
  window.addEventListener("offline", l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("online", l);
    window.removeEventListener("offline", l);
    window.removeEventListener("storage", l);
  };
}

/** "online:3" style snapshot so React re-renders only when something changed. */
const snapshot = () => `${navigator.onLine ? "on" : "off"}:${queued().length}`;

export function useOfflineState() {
  const snap = useSyncExternalStore(subscribe, snapshot, () => "on:0");
  const [state, n] = snap.split(":");
  return { online: state === "on", pending: Number(n) };
}
