"use client";
import { addDays, dayStatus, today, weekProgress } from "@sheelam/core";
import { cn, colorOf, dayCellClass, ProgressRing, StreakFlame } from "@sheelam/ui";
import { Check, Minus, Plus, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { setEntry, summaryOf, valueOn, type ApiHabit } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { toast } from "@/lib/toast";
import { SlipDialog } from "./slip-dialog";

export function HabitCard({ habit }: { habit: ApiHabit }) {
  const t = today();
  const s = summaryOf(habit, t);
  const c = colorOf(habit.color);
  const [slipOpen, setSlipOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (p: Promise<unknown>) => p.catch((e: Error) => setError(e.message));
  const notStarted = habit.startDate > t;
  const restDay = habit.kind === "build" && !s.dueToday && !s.doneToday;
  const value = valueOn(habit, t);

  // last 7 days strip
  const week = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));

  return (
    <div className={cn("card", restDay && "opacity-60")}>
    <div className="flex items-center gap-4">
      <Link href={`/habits/${habit.id}`} className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl text-2xl", c.tint)}>{habit.emoji}</Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link href={`/habits/${habit.id}`} className="truncate font-semibold hover:underline">{habit.name}</Link>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <StreakFlame count={s.current} unit={s.unit} size="sm" />
          {habit.kind === "quit" && s.moneySaved != null && s.moneySaved > 0 && <span className="text-emerald-600 dark:text-emerald-400">💰 {formatMoney(s.moneySaved)} saved</span>}
          {habit.schedule.type === "weekly" && (() => { const w = weekProgress(habit, habit.entries, t); return <span className="text-neutral-500">{w.count}/{w.needed} this week</span>; })()}
          {restDay && <span className="text-neutral-500">Rest day</span>}
          {notStarted && <span className="text-neutral-500">Starts {habit.startDate}</span>}
        </div>
        <div className="mt-2 flex gap-1" aria-label="Last 7 days">
          {week.map((d) => {
            const st = dayStatus(habit, habit.entries, d, t);
            const quiet = st === "none" || st === "future" || st === "pending" || st === "rest" || st === "open";
            return <span key={d} title={d} className={cn("h-1.5 flex-1 rounded-full", quiet ? "bg-neutral-200 dark:bg-neutral-800" : dayCellClass(st, habit.color))} />;
          })}
        </div>
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      </div>

      {/* Action */}
      {notStarted ? null : habit.kind === "quit" ? (
        s.doneToday ? (
          <button className="btn-ghost shrink-0 text-red-500" onClick={() => setSlipOpen(true)}>I slipped</button>
        ) : (
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-xs font-medium text-red-500">Slipped today</span>
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => run(setEntry(habit, t, 0))}><Undo2 className="size-3" />Undo</button>
          </div>
        )
      ) : habit.target > 1 ? (
        <div className="flex shrink-0 items-center gap-1">
          <button className="btn-ghost size-8 p-0" aria-label="Decrease" disabled={value === 0} onClick={() => run(setEntry(habit, t, Math.max(0, value - 1)))}><Minus className="size-4" /></button>
          <ProgressRing value={value} max={habit.target} color={habit.color} size={52}>
            <span className="leading-tight">{value}<span className="block text-[9px] font-normal text-neutral-500">/{habit.target}</span></span>
          </ProgressRing>
          <button className="btn-ghost size-8 p-0" aria-label="Increase" onClick={() => run(setEntry(habit, t, value + 1))}><Plus className="size-4" /></button>
        </div>
      ) : (
        <button
          aria-label={s.doneToday ? "Mark as not done" : "Mark as done"}
          aria-pressed={s.doneToday}
          onClick={() => {
            const wasDone = s.doneToday;
            void run(setEntry(habit, t, wasDone ? 0 : 1).then(() => {
              if (!wasDone) toast(`✅ ${habit.name} done`, { label: "Undo", run: () => setEntry(habit, t, 0) });
            }));
          }}
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90",
            s.doneToday ? cn(c.solid, "border-transparent text-white shadow-lg") : "border-neutral-300 text-neutral-300 hover:border-neutral-400 dark:border-neutral-700",
          )}
        >
          <Check className="size-6" strokeWidth={3} />
        </button>
      )}

      {slipOpen && <SlipDialog habit={habit} date={t} onClose={() => setSlipOpen(false)} />}
    </div>
    </div>
  );
}
