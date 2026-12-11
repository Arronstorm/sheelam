"use client";
import { dayStatus, indexEntries, monthGrid, today, type ISODate } from "@sheelam/core";
import { cn, STATUS_LABEL } from "@sheelam/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useHabits } from "@/lib/api";
import { formatDate } from "@/lib/format";

const SHADES = ["bg-orange-500/15", "bg-orange-500/35", "bg-orange-500/60", "bg-orange-500/80", "bg-orange-500"];

/** All habits on one calendar: each day is shaded by the share of habits that went well. */
export default function CalendarPage() {
  const { data: habits, isLoading } = useHabits();
  const t = today();
  const [ym, setYm] = useState(() => ({ y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) }));
  const [selected, setSelected] = useState<ISODate>(t);

  const active = useMemo(() => (habits ?? []).filter((h) => !h.archivedAt).map((h) => ({ h, idx: indexEntries(h.entries) })), [habits]);

  const dayInfo = (d: ISODate) => {
    const rows = active.map(({ h, idx }) => ({ h, st: dayStatus(h, idx, d, t) }));
    // today's half-done habits aren't failures yet
    const judged = rows.filter((r) => !["none", "future", "rest", "open", "pending"].includes(r.st) && !(d === t && r.st === "partial"));
    const good = judged.filter((r) => r.st === "done" || r.st === "clean").length;
    return { rows, judged: judged.length, good };
  };

  if (isLoading) return <div className="card h-96 animate-pulse" />;
  if (!active.length) return <div className="card text-center">No habits yet. <Link href="/habits/new" className="text-orange-500">Create one</Link> to see your calendar.</div>;

  const shift = (delta: number) => setYm(({ y, m }) => { const n = y * 12 + (m - 1) + delta; return { y: Math.floor(n / 12), m: (n % 12) + 1 }; });
  const sel = dayInfo(selected);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Calendar</h1>
      <div className="card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">{new Date(Date.UTC(ym.y, ym.m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          <div className="flex gap-1">
            <button className="btn-ghost px-2" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft className="size-4" /></button>
            <button className="btn-ghost px-2" aria-label="Next month" onClick={() => shift(1)}><ChevronRight className="size-4" /></button>
          </div>
        </div>
        <div className="mx-auto max-w-md"><div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-neutral-400">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={i}>{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1.5">
          {monthGrid(ym.y, ym.m).flat().map((d, i) => {
            if (!d) return <div key={i} />;
            const { judged, good } = dayInfo(d);
            const pct = judged ? good / judged : -1;
            const shade = pct < 0 ? "bg-neutral-100 dark:bg-neutral-800/60 text-neutral-400" : pct === 1 ? cn(SHADES[4], "text-white") : cn(SHADES[Math.floor(pct * 4)], pct >= 0.5 && "text-white");
            return (
              <button key={d} onClick={() => setSelected(d)} disabled={d > t}
                className={cn("flex aspect-square flex-col items-center justify-center rounded-lg text-sm font-medium transition hover:scale-105", shade, d === selected && "ring-2 ring-neutral-900 dark:ring-white", d > t && "opacity-40")}>
                {Number(d.slice(8))}
                {judged > 0 && <span className="text-[9px] opacity-80">{good}/{judged}</span>}
              </button>
            );
          })}
        </div></div>
        <div className="mt-4 flex items-center gap-2 text-xs text-neutral-500">
          Less {SHADES.map((s) => <span key={s} className={cn("inline-block size-3 rounded-[3px]", s)} />)} More
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 font-semibold">{formatDate(selected, { weekday: "long", day: "numeric", month: "long" })}</h2>
        <ul className="space-y-2">
          {sel.rows.filter((r) => r.st !== "none").map(({ h, st }) => (
            <li key={h.id} className="flex items-center gap-3 text-sm">
              <span className="text-xl">{h.emoji}</span>
              <Link href={`/habits/${h.id}`} className="flex-1 hover:underline">{h.name}</Link>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium",
                st === "done" || st === "clean" ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : st === "slip" || st === "missed" ? "bg-red-500/15 text-red-600 dark:text-red-400"
                : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800")}>
                {STATUS_LABEL[st]}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
