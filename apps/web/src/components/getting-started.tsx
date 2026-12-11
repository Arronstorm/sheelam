"use client";
import { cn } from "@sheelam/ui";
import { Check, ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { ApiHabit } from "@/lib/api";
import { detectPlatform } from "@/lib/install";
import { enablePush, getPushState, type PushState } from "@/lib/push";
import { connectTelegram, useTelegram, useWaitForLink } from "@/lib/telegram";
import { InstallHelp } from "./install-help";
import { TelegramPrompt } from "./telegram-prompt";

const HIDDEN = "sheelam:getting-started-hidden";
const SKIPPED_INSTALL = "sheelam:install-skipped";

function Item({ done, title, children, open, onToggle }: { done: boolean; title: string; children?: ReactNode; open: boolean; onToggle: () => void }) {
  return (
    <li className="rounded-xl border border-neutral-100 dark:border-neutral-800">
      <button className="flex w-full items-center gap-3 p-3 text-left" onClick={onToggle} aria-expanded={open}>
        <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border-2", done ? "border-transparent bg-emerald-500 text-white" : "border-neutral-300 dark:border-neutral-700")}>
          {done && <Check className="size-3.5" strokeWidth={3} />}
        </span>
        <span className={cn("flex-1 text-sm font-medium", done && "text-neutral-400 line-through")}>{title}</span>
        {!done && children && <ChevronDown className={cn("size-4 text-neutral-400 transition", open && "rotate-180")} />}
      </button>
      {open && !done && children && <div className="px-3 pb-3 pl-12 text-sm">{children}</div>}
    </li>
  );
}

/** A short checklist for new people: first habit, a reminder time, reminders on, home screen. */
export function GettingStarted({ habits }: { habits: ApiHabit[] }) {
  const { data: tg, mutate } = useTelegram();
  const [waiting, setWaiting] = useWaitForLink(tg, mutate);
  const [push, setPush] = useState<PushState | null>(null);
  const [hidden, setHidden] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHidden(localStorage.getItem(HIDDEN) === "1");
    setInstalled(detectPlatform() === "installed" || localStorage.getItem(SKIPPED_INSTALL) === "1");
    getPushState().then(setPush).catch(() => setPush("unsupported"));
  }, []);

  const active = habits.filter((h) => !h.archivedAt);
  const withReminder = active.find((h) => h.reminderTime);
  const steps = [
    { done: active.length > 0, title: "Add your first habit" },
    { done: !!withReminder, title: "Pick a reminder time" },
    { done: push === "on" || !!tg?.linked, title: "Turn on reminders" },
    { done: installed, title: "Add Sheelam to your home screen" },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  // Wait for the checks so it doesn't flash, and get out of the way once everything's done.
  if (push === null || !tg) return null;
  // Once it's done or hidden, a one-line Telegram invite is all that's left (if not connected).
  if (hidden || doneCount === steps.length) return <TelegramPrompt />;
  const first = steps.findIndex((s) => !s.done);
  const isOpen = (i: number) => (open ?? first) === i;
  const toggle = (i: number) => setOpen(isOpen(i) ? -1 : i);

  return (
    <section className="card relative space-y-3">
      <button className="btn-ghost absolute right-2 top-2 px-2" aria-label="Hide getting started" title="Hide" onClick={() => { localStorage.setItem(HIDDEN, "1"); setHidden(true); }}>
        <X className="size-4" />
      </button>
      <div className="pr-8">
        <h2 className="font-semibold">🚀 Getting started</h2>
        <p className="text-sm text-neutral-500">{doneCount} of {steps.length} done. A few minutes now makes it much easier to keep going.</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
          <div className="h-full rounded-full bg-orange-500 transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
        </div>
      </div>
      <ol className="space-y-2">
        <Item {...steps[0]!} open={isOpen(0)} onToggle={() => toggle(0)}>
          <p className="mb-2 text-neutral-500">Start small: one habit you can do even on a bad day.</p>
          <Link href="/habits/new" className="btn-primary">Create a habit</Link>
        </Item>
        <Item {...steps[1]!} open={isOpen(1)} onToggle={() => toggle(1)}>
          <p className="mb-2 text-neutral-500">Choose when you'd like a nudge. You'll only be reminded if it isn't done yet.</p>
          {active[0] ? <Link href={`/habits/${active[0].id}/edit`} className="btn-primary">Set a time for {active[0].emoji} {active[0].name}</Link> : <p className="text-neutral-400">Add a habit first.</p>}
        </Item>
        <Item {...steps[2]!} open={isOpen(2)} onToggle={() => toggle(2)}>
          <p className="mb-2 text-neutral-500">{waiting ? "Waiting for you to tap Start in Telegram..." : "Get reminders as phone notifications, in Telegram, or both."}</p>
          <div className="flex flex-wrap gap-2">
            {push === "off" && (
              <button className="btn-primary" onClick={async () => { setError(null); try { setPush(await enablePush()); } catch (e) { setError((e as Error).message); } }}>Turn on notifications</button>
            )}
            {tg.enabled && !tg.linked && (
              <button className="btn bg-sky-500 text-white hover:bg-sky-600" onClick={async () => { setError(null); try { await connectTelegram(); setWaiting(true); } catch (e) { setError((e as Error).message); } }}>Connect Telegram</button>
            )}
          </div>
          {push === "unsupported" && <p className="mt-2 text-xs text-neutral-500">This browser can't show notifications here. On iPhone, add Sheelam to your home screen first (next step).</p>}
          {push === "denied" && <p className="mt-2 text-xs text-neutral-500">Notifications are blocked for this site in your browser settings.</p>}
          {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
        </Item>
        <Item {...steps[3]!} open={isOpen(3)} onToggle={() => toggle(3)}>
          <InstallHelp />
          <button className="btn-ghost mt-2 px-0 text-xs text-neutral-500" onClick={() => { localStorage.setItem(SKIPPED_INSTALL, "1"); setInstalled(true); }}>I've done this / skip</button>
        </Item>
      </ol>
    </section>
  );
}
