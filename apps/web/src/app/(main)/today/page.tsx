"use client";
import { today } from "@sheelam/core";
import Link from "next/link";
import { useMilestoneWatcher } from "@/components/celebration";
import { HabitCard } from "@/components/habit-card";
import { GettingStarted } from "@/components/getting-started";
import { NamePrompt } from "@/components/name-prompt";
import { WhatsNew } from "@/components/whats-new";
import { summaryOf, useHabits, type ApiHabit } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { cachedUser } from "@/lib/offline";
import { useServerDown } from "@/lib/server-status";
import { formatDate, formatMoney } from "@/lib/format";
import { TEMPLATES } from "@/lib/templates";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Section({ title, habits }: { title: string; habits: ApiHabit[] }) {
  if (!habits.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{title}</h2>
      {habits.map((h) => <HabitCard key={h.id} habit={h} />)}
    </section>
  );
}

export default function TodayPage() {
  const { data: habits, error, isLoading } = useHabits();
  const { data: session } = useSession();
  const serverDown = useServerDown();
  useMilestoneWatcher(habits);

  // Saved habits keep showing if a refresh fails; while the server updates, the banner says so.
  if (error && !habits && !serverDown) return <p className="card text-red-500">Couldn't load your habits: {error.message}</p>;
  if (isLoading || !habits) return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="card h-24 animate-pulse" />)}</div>;

  const active = habits.filter((h) => !h.archivedAt);
  const t = today();
  const build = active.filter((h) => h.kind === "build");
  const quit = active.filter((h) => h.kind === "quit");
  const due = build.filter((h) => h.startDate <= t && summaryOf(h, t).dueToday);
  const doneCount = due.filter((h) => summaryOf(h, t).doneToday).length;
  const saved = quit.reduce((sum, h) => sum + (summaryOf(h, t).moneySaved ?? 0), 0);
  // Due habits first, then the order you added them.
  const byDue = (a: ApiHabit, b: ApiHabit) => Number(summaryOf(b, t).dueToday) - Number(summaryOf(a, t).dueToday) || a.position - b.position;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-neutral-500">{formatDate(t, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="text-2xl font-bold">{greeting()}, {(session?.user.name ?? cachedUser()?.name)?.split(" ")[0] ?? "friend"} 👋</h1>
        {active.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {due.length > 0 && <span className="rounded-full bg-orange-500/10 px-3 py-1 font-medium text-orange-600 dark:text-orange-400">{doneCount}/{due.length} done today{doneCount === due.length ? " 🎉" : ""}</span>}
            {saved > 0 && <span className="rounded-full bg-emerald-500/10 px-3 py-1 font-medium text-emerald-600 dark:text-emerald-400">💰 {formatMoney(saved)} saved</span>}
          </div>
        )}
      </div>

      <WhatsNew />
      <NamePrompt />
      <GettingStarted habits={habits} />

      {active.length === 0 ? (
        <>
        <div className="card py-10 text-center">
          <div className="text-5xl">🌱</div>
          <h2 className="mt-3 text-lg font-semibold">Start your first habit</h2>
          <p className="mt-1 text-sm text-neutral-500">Something to build, or something to quit. Pick one to begin:</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {TEMPLATES.slice(0, 4).concat(TEMPLATES.filter((x) => x.kind === "quit").slice(0, 2)).map((tpl) => (
              <Link key={tpl.name} href="/habits/new" className="rounded-full border border-neutral-200 px-3 py-1.5 text-sm hover:border-orange-400 dark:border-neutral-800">{tpl.emoji} {tpl.name}</Link>
            ))}
          </div>
          <Link href="/habits/new" className="btn-primary mt-6">Create a habit</Link>
        </div>
        </>
      ) : (
        <>
          <Section title="🌱 Building" habits={[...build].sort(byDue)} />
          <Section title="🚫 Quitting" habits={[...quit].sort((a, b) => a.position - b.position)} />
        </>
      )}
    </div>
  );
}
