import type { ReactNode } from "react";
import { cn, colorOf } from "./colors";

/** Flame + streak count. The flame grows with the streak. */
export function StreakFlame({ count, unit = "days", size = "md", dim = false }: { count: number; unit?: "days" | "weeks"; size?: "sm" | "md" | "lg"; dim?: boolean }) {
  const flame = count >= 100 ? "🔥🔥🔥" : count >= 30 ? "🔥🔥" : "🔥";
  const text = { sm: "text-sm", md: "text-base", lg: "text-4xl" }[size];
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", text, dim || count === 0 ? "opacity-50 grayscale" : "")}>
      <span aria-hidden>{flame}</span>
      {count}
      <span className={cn("font-normal text-neutral-500", size === "lg" ? "text-base" : "text-xs")}>{unit === "weeks" ? (count === 1 ? "week" : "weeks") : count === 1 ? "day" : "days"}</span>
    </span>
  );
}

export function ProgressRing({ value, max, color, size = 44, children }: { value: number; max: number; color: string; size?: number; children?: ReactNode }) {
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={5} className="stroke-neutral-200 dark:stroke-neutral-800" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          className={cn(colorOf(color).stroke, "transition-[stroke-dashoffset] duration-500")}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold">{children}</div>
    </div>
  );
}

export function MilestoneBadges({ achieved, all, color }: { achieved: readonly number[]; all: readonly number[]; color: string }) {
  const c = colorOf(color);
  return (
    <div className="flex flex-wrap gap-2">
      {all.map((m) => {
        const got = achieved.includes(m);
        return (
          <span
            key={m}
            title={got ? `${m}-day milestone reached` : `${m}-day milestone`}
            className={cn("rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums", got ? cn(c.solid, "text-white shadow-sm") : "bg-neutral-100 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500")}
          >
            {got ? "🏅 " : ""}{m}
          </span>
        );
      })}
    </div>
  );
}
