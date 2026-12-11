"use client";
import { useSyncExternalStore } from "react";

export interface Toast { id: number; text: string; action?: { label: string; run: () => unknown } }

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** A short message at the bottom of the screen, optionally with an Undo-style button. */
export function toast(text: string, action?: Toast["action"], ms = 6000) {
  const t = { id: nextId++, text, action };
  toasts = [...toasts.slice(-2), t];
  emit();
  setTimeout(() => dismissToast(t.id), ms);
  return t.id;
}

export function useToasts() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => toasts,
    () => toasts,
  );
}
