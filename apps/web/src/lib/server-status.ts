"use client";
import { useSyncExternalStore } from "react";

/**
 * While Sheelam restarts after an update, the API answers with errors for a few
 * seconds. Instead of showing those errors (or signing people out), the app shows
 * "Updating..." and carries on by itself once the server is back.
 */
let down = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function reportServerDown() {
  if (down) return;
  down = true;
  emit();
}

export function reportServerUp() {
  if (!down) return;
  down = false;
  emit();
}

export const isServerDown = () => down;

export function useServerDown() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => down,
    () => false,
  );
}

/** A 5xx that isn't one of our JSON errors means the API itself isn't answering. */
export const looksLikeRestart = (res: Response) => res.status >= 500 && !(res.headers.get("content-type") ?? "").includes("application/json");
