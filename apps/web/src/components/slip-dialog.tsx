"use client";
import { useState } from "react";
import { saveEntry, type ApiHabit } from "@/lib/api";
import { toast } from "@/lib/toast";
import { formatDate } from "@/lib/format";

/**
 * Logging a slip first reminds you of your "why", and is kind about it:
 * the streak resets, but total clean days and your best streak stay.
 */
export function SlipDialog({ habit, date, onClose }: { habit: ApiHabit; date: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center" onClick={onClose} role="dialog" aria-modal aria-labelledby="slip-title">
      <div className="card animate-pop max-h-[90dvh] w-full max-w-md overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h2 id="slip-title" className="text-lg font-bold">Log a slip · {formatDate(date, { day: "numeric", month: "long" })}</h2>
        {habit.why && (
          <div className="mt-3 rounded-xl bg-orange-50 p-3 text-sm dark:bg-orange-500/10">
            <div className="text-xs font-semibold uppercase tracking-wide text-orange-600 dark:text-orange-400">Remember why</div>
            <p className="mt-1 italic">“{habit.why}”</p>
          </div>
        )}
        <p className="mt-3 text-sm text-neutral-500">
          It happens. Your current streak restarts, but your clean days and best streak are kept. Tomorrow is a fresh start.
        </p>
        {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>I'm still clean</button>
          <button
            className="btn-danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await saveEntry(habit, date, { kind: "slip", value: 1 });
                toast("Slip logged. Tomorrow is a fresh start 🌱", { label: "Undo", run: () => saveEntry(habit, date, { kind: "slip", value: 0 }) });
                onClose();
              } catch (e) {
                setError((e as Error).message);
                setBusy(false);
              }
            }}
          >
            Log slip
          </button>
        </div>
      </div>
    </div>
  );
}
