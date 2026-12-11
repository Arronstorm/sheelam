/**
 * Tailwind needs literal class names, so every color's classes are spelled out.
 * Keep in sync with HABIT_COLORS in @sheelam/validators.
 */
export const colorClasses = {
  orange: { solid: "bg-orange-500", soft: "bg-orange-500/35", ring: "ring-orange-500", text: "text-orange-600 dark:text-orange-400", tint: "bg-orange-50 dark:bg-orange-500/10", stroke: "stroke-orange-500" },
  rose: { solid: "bg-rose-500", soft: "bg-rose-500/35", ring: "ring-rose-500", text: "text-rose-600 dark:text-rose-400", tint: "bg-rose-50 dark:bg-rose-500/10", stroke: "stroke-rose-500" },
  violet: { solid: "bg-violet-500", soft: "bg-violet-500/35", ring: "ring-violet-500", text: "text-violet-600 dark:text-violet-400", tint: "bg-violet-50 dark:bg-violet-500/10", stroke: "stroke-violet-500" },
  sky: { solid: "bg-sky-500", soft: "bg-sky-500/35", ring: "ring-sky-500", text: "text-sky-600 dark:text-sky-400", tint: "bg-sky-50 dark:bg-sky-500/10", stroke: "stroke-sky-500" },
  emerald: { solid: "bg-emerald-500", soft: "bg-emerald-500/35", ring: "ring-emerald-500", text: "text-emerald-600 dark:text-emerald-400", tint: "bg-emerald-50 dark:bg-emerald-500/10", stroke: "stroke-emerald-500" },
  amber: { solid: "bg-amber-500", soft: "bg-amber-500/35", ring: "ring-amber-500", text: "text-amber-600 dark:text-amber-400", tint: "bg-amber-50 dark:bg-amber-500/10", stroke: "stroke-amber-500" },
  slate: { solid: "bg-slate-500", soft: "bg-slate-500/35", ring: "ring-slate-500", text: "text-slate-600 dark:text-slate-300", tint: "bg-slate-100 dark:bg-slate-500/10", stroke: "stroke-slate-500" },
} as const;

export type ColorName = keyof typeof colorClasses;

export function colorOf(name: string) {
  return colorClasses[(name in colorClasses ? name : "orange") as ColorName];
}

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}
