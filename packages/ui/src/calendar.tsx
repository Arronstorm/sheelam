import { addDays, monthGrid, weekStart, type DayStatus, type ISODate } from "@sheelam/core";
import { cn, colorOf } from "./colors";

export const STATUS_LABEL: Record<DayStatus, string> = {
  none: "Before start",
  future: "Upcoming",
  done: "Done",
  partial: "Partly done",
  pending: "Today",
  missed: "Missed",
  rest: "Rest day",
  open: "No check-in",
  clean: "Clean",
  slip: "Slipped",
};

export function dayCellClass(status: DayStatus, color: string) {
  const c = colorOf(color);
  switch (status) {
    case "done":
    case "clean":
      return cn(c.solid, "text-white");
    case "partial":
      return cn(c.soft, "text-neutral-900 dark:text-white");
    case "slip":
      return "bg-red-500 text-white";
    case "missed":
      return "bg-red-500/15 text-red-700 dark:text-red-300";
    case "pending":
      return cn("ring-2 ring-inset", c.ring, "text-neutral-900 dark:text-white");
    case "open":
      return "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400";
    case "rest":
      return "text-neutral-400 dark:text-neutral-500 [background-image:repeating-linear-gradient(45deg,transparent_0_4px,rgb(0_0_0/0.05)_4px_6px)] dark:[background-image:repeating-linear-gradient(45deg,transparent_0_4px,rgb(255_255_255/0.06)_4px_6px)]";
    default:
      return "text-neutral-300 dark:text-neutral-700";
  }
}

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

export interface MonthCalendarProps {
  year: number;
  month: number; // 1-12
  color: string;
  todayDate: ISODate;
  statusFor: (date: ISODate) => DayStatus;
  /** Optional decoration, e.g. a streak flame or value. */
  badgeFor?: (date: ISODate) => string | null;
  onDayClick?: (date: ISODate, status: DayStatus) => void;
  isClickable?: (date: ISODate, status: DayStatus) => boolean;
}

export function MonthCalendar({ year, month, color, todayDate, statusFor, badgeFor, onDayClick, isClickable }: MonthCalendarProps) {
  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-neutral-400">
        {WEEKDAYS.map((d, i) => <div key={i}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {monthGrid(year, month).flat().map((date, i) => {
          if (!date) return <div key={i} />;
          const status = statusFor(date);
          const clickable = !!onDayClick && (isClickable ? isClickable(date, status) : true);
          const badge = badgeFor?.(date);
          return (
            <button
              key={date}
              type="button"
              disabled={!clickable}
              title={`${date} · ${STATUS_LABEL[status]}`}
              aria-label={`${date}: ${STATUS_LABEL[status]}`}
              onClick={() => onDayClick?.(date, status)}
              className={cn(
                "relative flex aspect-square items-center justify-center rounded-lg text-sm font-medium transition",
                dayCellClass(status, color),
                date === todayDate && "font-bold underline decoration-2 underline-offset-4",
                clickable ? "cursor-pointer hover:scale-105 hover:shadow-md" : "cursor-default",
              )}
            >
              {Number(date.slice(8))}
              {badge && <span className="absolute -right-1 -top-1 text-[10px]">{badge}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface HeatmapProps {
  weeks?: number;
  color: string;
  todayDate: ISODate;
  statusFor: (date: ISODate) => DayStatus;
}

/** GitHub-style strip of the last N weeks (columns are weeks, rows Mon..Sun). */
export function Heatmap({ weeks = 26, color, todayDate, statusFor }: HeatmapProps) {
  const first = addDays(weekStart(todayDate), -7 * (weeks - 1));
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  return (
    <div className="flex gap-[3px] overflow-x-auto pb-1">
      {cols.map((col, i) => (
        <div key={i} className="flex flex-col gap-[3px]">
          {col.map((date) => {
            const status = statusFor(date);
            return (
              <div
                key={date}
                title={`${date} · ${STATUS_LABEL[status]}`}
                className={cn("size-3 rounded-[3px]", status === "none" || status === "future" ? "bg-neutral-100 dark:bg-neutral-800/60" : dayCellClass(status, color))}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function CalendarLegend({ kind, color }: { kind: "build" | "quit"; color: string }) {
  const items: DayStatus[] = kind === "quit" ? ["clean", "slip"] : ["done", "partial", "missed", "rest"];
  return (
    <div className="flex flex-wrap gap-3 text-xs text-neutral-500">
      {items.map((s) => (
        <span key={s} className="flex items-center gap-1.5">
          <span className={cn("inline-block size-3 rounded-[3px]", dayCellClass(s, color))} />
          {STATUS_LABEL[s]}
        </span>
      ))}
    </div>
  );
}
