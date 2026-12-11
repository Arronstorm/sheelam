"use client";
import { dayStatus, indexEntries, milestones, MILESTONES, today, type ISODate } from "@sheelam/core";
import { CalendarLegend, cn, colorOf, Heatmap, MilestoneBadges, MonthCalendar, StreakFlame } from "@sheelam/ui";
import { Archive, ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMilestoneWatcher } from "@/components/celebration";
import { DayDialog } from "@/components/day-dialog";
import { deleteHabit, summaryOf, updateHabit, useHabit } from "@/lib/api";
import { describeSchedule, formatDate, formatMoney, formatPct } from "@/lib/format";

export default function HabitPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: habit, isLoading } = useHabit(id);
  const t = today();
  const [ym, setYm] = useState(() => ({ y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) }));
  const [openDate, setOpenDate] = useState<ISODate | null>(null);
  useMilestoneWatcher(habit ? [habit] : undefined);

  const idx = useMemo(() => (habit ? indexEntries(habit.entries) : null), [habit]);

  if (isLoading) return <div className="card h-96 animate-pulse" />;
  if (!habit || !idx) return <p className="card">Habit not found. <Link className="text-orange-500" href="/today">Go back</Link></p>;

  const s = summaryOf(habit, t);
  const c = colorOf(habit.color);
  const ms = milestones(s.best, s.current);
  const statusFor = (d: ISODate) => dayStatus(habit, idx, d, t);

  const shiftMonth = (delta: number) => setYm(({ y, m }) => {
    const n = y * 12 + (m - 1) + delta;
    return { y: Math.floor(n / 12), m: (n % 12) + 1 };
  });

  const stats: [string, string][] = [
    ["Current streak", `${s.current} ${s.unit}`],
    ["Best streak", `${s.best} ${s.unit}`],
    [habit.kind === "quit" ? "Clean days" : "Days done", String(s.totalSuccess)],
    [habit.kind === "quit" ? "Slips" : s.unit === "weeks" ? "Weeks missed" : "Days missed", String(s.totalFailures)],
    ["Success rate", formatPct(s.rate)],
  ];
  if (s.moneySaved != null) stats.push(["Money saved", formatMoney(s.moneySaved)]);

  return (
    <div className="space-y-5">
      <Link href="/today" className="text-sm text-neutral-500 hover:underline">← Today</Link>

      <div className="flex items-start gap-4">
        <div className={cn("flex size-16 shrink-0 items-center justify-center rounded-2xl text-4xl", c.tint)}>{habit.emoji}</div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{habit.name}</h1>
          <p className="text-sm text-neutral-500">
            {habit.kind === "quit" ? "Quitting" : "Building"} · {describeSchedule(habit)} · since {formatDate(habit.startDate, { day: "numeric", month: "short", year: "numeric" })}
            {habit.archivedAt && " · Archived"}
          </p>
        </div>
        <Link href={`/habits/${id}/edit`} className="btn-ghost px-2" aria-label="Edit"><Pencil className="size-4" /></Link>
      </div>

      <div className={cn("card flex flex-col items-center py-6 text-center", c.tint)}>
        <StreakFlame count={s.current} unit={s.unit} size="lg" />
        <p className="mt-2 text-sm text-neutral-500">
          {habit.kind === "quit"
            ? s.doneToday ? `Clean for ${s.current} ${s.current === 1 ? "day" : "days"}. Keep it up!` : "You slipped today. Tomorrow is a fresh start."
            : s.doneToday ? "Done for today ✅" : s.dueToday ? "Not done yet today" : "Rest day today"}
        </p>
        {ms.next && <p className="mt-1 text-xs text-neutral-400">{ms.next - s.current} more {s.unit} to your {ms.next}-{s.unit === "weeks" ? "week" : "day"} milestone</p>}
      </div>

      {habit.why && (
        <div className="card">
          <div className={cn("text-xs font-semibold uppercase tracking-wide", c.text)}>Your why</div>
          <p className="mt-1 text-lg italic">“{habit.why}”</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map(([label, value]) => (
          <div key={label} className="card">
            <div className="text-xs text-neutral-500">{label}</div>
            <div className="mt-1 text-xl font-bold tabular-nums">{value}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">{new Date(Date.UTC(ym.y, ym.m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          <div className="flex gap-1">
            <button className="btn-ghost px-2" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft className="size-4" /></button>
            <button className="btn-ghost px-2" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight className="size-4" /></button>
          </div>
        </div>
        <MonthCalendar
          year={ym.y}
          month={ym.m}
          color={habit.color}
          todayDate={t}
          statusFor={statusFor}
          onDayClick={(d) => setOpenDate(d)}
          isClickable={(d, st) => st !== "none" && st !== "future" && d <= t}
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <CalendarLegend kind={habit.kind} color={habit.color} />
          <span className="text-xs text-neutral-400">Tap a day to {habit.kind === "quit" ? "log or edit a slip" : "edit it"}</span>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">Last 6 months</h2>
        <Heatmap color={habit.color} todayDate={t} statusFor={statusFor} />
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">Milestones</h2>
        <MilestoneBadges achieved={ms.achieved} all={MILESTONES} color={habit.color} />
      </div>

      <div className="flex flex-wrap gap-2 pt-2">
        <button className="btn-ghost" onClick={() => updateHabit(id, { archived: !habit.archivedAt }).catch((e: Error) => alert(e.message))}>
          <Archive className="size-4" />{habit.archivedAt ? "Unarchive" : "Archive"}
        </button>
        <button
          className="btn-danger"
          onClick={async () => {
            if (!confirm(`Delete "${habit.name}" and all its history? This can't be undone.`)) return;
            await deleteHabit(id);
            router.replace("/today");
          }}
        >
          <Trash2 className="size-4" />Delete
        </button>
      </div>

      {openDate && <DayDialog key={openDate} habit={habit} date={openDate} onClose={() => setOpenDate(null)} />}
    </div>
  );
}
