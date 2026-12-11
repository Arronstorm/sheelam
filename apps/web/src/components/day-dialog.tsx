"use client";
import { dayStatus, today, type ISODate } from "@sheelam/core";
import { STATUS_LABEL } from "@sheelam/ui";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { entryOn, saveEntry, type ApiHabit } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { SlipDialog } from "./slip-dialog";

/** Edit one day of a habit: the check-in amount, or a slip. */
export function DayDialog({ habit, date, onClose }: { habit: ApiHabit; date: ISODate; onClose: () => void }) {
  const t = today();
  const status = dayStatus(habit, habit.entries, date, t);
  const isQuit = habit.kind === "quit";
  const main = entryOn(habit, date);

  const [value, setValue] = useState(main?.kind === "done" ? main.value : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isQuit && !main) return <SlipDialog habit={habit} date={date} onClose={onClose} />;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center" onClick={onClose} role="dialog" aria-modal aria-labelledby="day-title">
      <div className="card animate-pop max-h-[90dvh] w-full max-w-md overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="day-title" className="text-lg font-bold">{habit.emoji} {formatDate(date, { weekday: "short", day: "numeric", month: "long" })}</h2>
          <span className="text-sm text-neutral-500">{STATUS_LABEL[status]}</span>
        </div>

        {isQuit ? (
          <p className="mt-4 text-sm text-neutral-500">You logged a slip on this day. Remove it if it was a mistake.</p>
        ) : (
          <div className="mt-4">
            <div className="label">{habit.target > 1 ? `Progress (goal ${habit.target} ${habit.unit ?? ""})` : "Did you do it?"}</div>
            {habit.target > 1 ? (
              <div className="flex items-center gap-3">
                <button className="btn-ghost size-10 p-0" aria-label="Decrease" onClick={() => setValue((v) => Math.max(0, v - 1))}><Minus className="size-4" /></button>
                <input type="number" min={0} className="input w-24 text-center text-lg font-semibold" value={value} onChange={(e) => setValue(Math.max(0, Number(e.target.value) || 0))} />
                <button className="btn-ghost size-10 p-0" aria-label="Increase" onClick={() => setValue((v) => v + 1)}><Plus className="size-4" /></button>
                <button className="btn-ghost text-xs" onClick={() => setValue(habit.target)}>Fill</button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button className={value > 0 ? "btn-primary" : "btn-ghost border border-neutral-200 dark:border-neutral-800"} onClick={() => setValue(1)}>✅ Done</button>
                <button className={value === 0 ? "btn bg-neutral-800 text-white dark:bg-neutral-200 dark:text-neutral-900" : "btn-ghost border border-neutral-200 dark:border-neutral-800"} onClick={() => setValue(0)}>Not done</button>
              </div>
            )}
          </div>
        )}

        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
        <div className="mt-5 flex justify-between gap-2">
          {isQuit ? (
            <button className="btn-danger" disabled={busy} onClick={() => run(() => saveEntry(habit, date, { kind: "slip", value: 0 }))}>Remove slip</button>
          ) : <span />}
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={onClose}>{isQuit ? "Close" : "Cancel"}</button>
            {!isQuit && (
              <button className="btn-primary" disabled={busy} onClick={() => run(() => saveEntry(habit, date, { kind: "done", value }))}>
                Save
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
