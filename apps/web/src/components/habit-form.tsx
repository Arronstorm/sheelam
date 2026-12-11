"use client";
import { today, type HabitKind, type Schedule } from "@sheelam/core";
import { cn, colorOf } from "@sheelam/ui";
import { HABIT_COLORS, habitCreateSchema, type HabitCreateInput } from "@sheelam/validators";
import { useState, type FormEvent } from "react";
import { EMOJIS, TEMPLATES } from "@/lib/templates";
import { WEEKDAY_NAMES } from "@/lib/format";

export type HabitFormValues = Required<Pick<HabitCreateInput, "name" | "kind" | "emoji" | "color" | "schedule" | "target" | "startDate">> & {
  why: string;
  unit: string;
  costPerDay: string;
  /** "HH:MM" or "" for no reminder */
  reminderTime: string;
};

const SHOWN_TEMPLATES = 8;

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function emptyForm(kind: HabitKind = "build"): HabitFormValues {
  return { name: "", kind, emoji: kind === "quit" ? "🚭" : "🔥", color: "orange", why: "", schedule: { type: "daily" }, target: 1, unit: "", costPerDay: "", reminderTime: "", startDate: today() };
}

export function HabitForm({ initial, submitLabel, onSubmit, showTemplates }: {
  initial: HabitFormValues;
  submitLabel: string;
  onSubmit: (input: HabitCreateInput) => Promise<void>;
  showTemplates?: boolean;
}) {
  const [v, setV] = useState<HabitFormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [allTemplates, setAllTemplates] = useState(false);
  const set = <K extends keyof HabitFormValues>(k: K, val: HabitFormValues[K]) => setV((p) => ({ ...p, [k]: val }));
  const isQuit = v.kind === "quit";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = habitCreateSchema.safeParse({
      ...v,
      why: v.why || null,
      unit: isQuit ? null : v.unit || null,
      costPerDay: isQuit && v.costPerDay ? Number(v.costPerDay) : null,
      reminderTime: v.reminderTime || null,
      target: isQuit ? 1 : v.target,
      schedule: isQuit ? { type: "daily" } : v.schedule,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Please check the form");
    setBusy(true);
    setError(null);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {/* Build vs quit */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-neutral-100 p-1 dark:bg-neutral-900">
        {(["build", "quit"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setV((p) => ({ ...p, kind: k, emoji: p.name ? p.emoji : k === "quit" ? "🚭" : "🔥" }))}
            className={cn("rounded-xl px-3 py-2.5 text-sm font-semibold transition", v.kind === k ? "bg-white shadow dark:bg-neutral-800" : "text-neutral-500")}
          >
            {k === "build" ? "🌱 Build a habit" : "🚫 Quit a habit"}
            <span className="block text-xs font-normal text-neutral-500">{k === "build" ? "Check in when you do it" : "Streak grows while you stay clean"}</span>
          </button>
        ))}
      </div>

      {showTemplates && (
        <div>
          <div className="label">Quick start</div>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.filter((tpl) => tpl.kind === v.kind).slice(0, allTemplates ? undefined : SHOWN_TEMPLATES).map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                className="rounded-full border border-neutral-200 px-3 py-1.5 text-sm hover:border-orange-400 hover:bg-orange-50 dark:border-neutral-800 dark:hover:bg-orange-500/10"
                onClick={() =>
                  setV((p) => ({
                    ...p,
                    name: tpl.name,
                    emoji: tpl.emoji ?? p.emoji,
                    color: tpl.color ?? p.color,
                    schedule: tpl.schedule ?? { type: "daily" },
                    target: tpl.target ?? 1,
                    unit: tpl.unit ?? "",
                    costPerDay: tpl.costPerDay ? String(tpl.costPerDay) : "",
                  }))
                }
              >
                {tpl.emoji} {tpl.name}
              </button>
            ))}
            {!allTemplates && TEMPLATES.filter((tpl) => tpl.kind === v.kind).length > SHOWN_TEMPLATES && (
              <button type="button" className="rounded-full px-3 py-1.5 text-sm font-medium text-orange-500 hover:underline" onClick={() => setAllTemplates(true)}>More ideas...</button>
            )}
          </div>
        </div>
      )}

      <div className="flex gap-3">
        <div>
          <label className="label" htmlFor="emoji">Icon</label>
          <input id="emoji" className="input w-16 text-center text-xl" value={v.emoji} maxLength={16} onChange={(e) => set("emoji", e.target.value)} />
        </div>
        <div className="flex-1">
          <label className="label" htmlFor="name">{isQuit ? "What do you want to stop?" : "What do you want to do?"}</label>
          <input id="name" className="input" required maxLength={60} placeholder={isQuit ? "e.g. Smoking" : "e.g. Read 20 pages"} value={v.name} onChange={(e) => set("name", e.target.value)} autoFocus />
        </div>
      </div>
      <div className="-mt-2 flex flex-wrap gap-1">
        {EMOJIS.map((em) => (
          <button key={em} type="button" onClick={() => set("emoji", em)} className={cn("size-9 rounded-lg text-lg hover:bg-neutral-100 dark:hover:bg-neutral-800", v.emoji === em && "bg-neutral-100 ring-2 ring-orange-400 dark:bg-neutral-800")}>{em}</button>
        ))}
      </div>

      <div>
        <div className="label">Color</div>
        <div className="flex gap-2">
          {HABIT_COLORS.map((col) => (
            <button key={col} type="button" aria-label={col} onClick={() => set("color", col)} className={cn("size-8 rounded-full transition", colorOf(col).solid, v.color === col ? "ring-2 ring-offset-2 ring-neutral-900 dark:ring-white dark:ring-offset-neutral-950" : "opacity-70 hover:opacity-100")} />
          ))}
        </div>
      </div>

      <div>
        <label className="label" htmlFor="why">Why does this matter to you? <span className="font-normal text-neutral-400">(we'll remind you when it gets hard)</span></label>
        <textarea id="why" className="input" rows={2} maxLength={280} placeholder={isQuit ? "I want to breathe easier and play football with my kids" : "I want to feel strong and confident"} value={v.why} onChange={(e) => set("why", e.target.value)} />
      </div>

      {!isQuit && (
        <>
          <div>
            <div className="label">How often?</div>
            <div className="flex flex-wrap gap-2">
              {([
                ["daily", "Every day"],
                ["days", "Specific days"],
                ["weekly", "Times per week"],
              ] as const).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => set("schedule", type === "daily" ? { type } : type === "days" ? { type, days: [1, 3, 5] } : { type, timesPerWeek: 3 })}
                  className={cn("rounded-full px-3 py-1.5 text-sm font-medium", v.schedule.type === type ? "bg-orange-500 text-white" : "bg-neutral-100 dark:bg-neutral-800")}
                >
                  {label}
                </button>
              ))}
            </div>
            {v.schedule.type === "days" && (
              <div className="mt-3 flex gap-1.5">
                {DAY_ORDER.map((d) => {
                  const sched = v.schedule as Extract<Schedule, { type: "days" }>;
                  const on = sched.days.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => set("schedule", { type: "days", days: on ? sched.days.filter((x) => x !== d) : [...sched.days, d] })}
                      className={cn("size-10 rounded-full text-xs font-semibold", on ? "bg-orange-500 text-white" : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800")}
                    >
                      {WEEKDAY_NAMES[d]!.slice(0, 2)}
                    </button>
                  );
                })}
              </div>
            )}
            {v.schedule.type === "weekly" && (
              <div className="mt-3 flex items-center gap-2 text-sm">
                <input type="number" min={1} max={7} className="input w-20" value={v.schedule.timesPerWeek} onChange={(e) => set("schedule", { type: "weekly", timesPerWeek: Math.min(7, Math.max(1, Number(e.target.value) || 1)) })} />
                times a week
              </div>
            )}
          </div>

          <div>
            <div className="label">Daily goal <span className="font-normal text-neutral-400">(leave at 1 for a simple check-in)</span></div>
            <div className="flex gap-2">
              <input type="number" min={1} max={100000} className="input w-24" value={v.target} onChange={(e) => set("target", Math.max(1, Number(e.target.value) || 1))} />
              <input className="input" maxLength={20} placeholder="unit, e.g. glasses, pages, min" value={v.unit} onChange={(e) => set("unit", e.target.value)} />
            </div>
          </div>
        </>
      )}

      {isQuit && (
        <div>
          <label className="label" htmlFor="cost">Money spent on it per day <span className="font-normal text-neutral-400">(optional, to show what you save)</span></label>
          <div className="flex items-center gap-2">
            <span className="text-neutral-500">₹</span>
            <input id="cost" type="number" min={0} step="any" className="input w-32" placeholder="200" value={v.costPerDay} onChange={(e) => set("costPerDay", e.target.value)} />
          </div>
        </div>
      )}

      <div>
        <label className="label" htmlFor="reminder">Daily reminder <span className="font-normal text-neutral-400">(optional · turn on notifications in Settings)</span></label>
        <div className="flex items-center gap-2">
          <input id="reminder" type="time" className="input w-36" value={v.reminderTime} onChange={(e) => set("reminderTime", e.target.value)} />
          {v.reminderTime && <button type="button" className="btn-ghost text-xs" onClick={() => set("reminderTime", "")}>No reminder</button>}
        </div>
        <p className="mt-1 text-xs text-neutral-400">{isQuit ? "We'll cheer you on at this time each day." : "We'll only remind you if it's not done yet."}</p>
      </div>

      <div>
        <label className="label" htmlFor="start">{isQuit ? "Clean since" : "Start date"}</label>
        <input id="start" type="date" className="input w-48" max={isQuit ? today() : undefined} value={v.startDate} onChange={(e) => set("startDate", e.target.value)} />
      </div>

      {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" className="btn-primary w-full py-3 text-base" disabled={busy}>{busy ? "Saving..." : submitLabel}</button>
    </form>
  );
}
