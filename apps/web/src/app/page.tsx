import Link from "next/link";
import { Logo, LogoMark } from "@/components/logo";

type Feature = [icon: string, title: string, text: string];

const FEATURES: Feature[] = [
  ["🌱", "Build or quit", "Check in for habits you want to do. For habits you want to stop, your streak grows on its own while you stay clean."],
  ["📅", "Streak calendar", "A colour-coded calendar for every habit, so you can see your progress at a glance."],
  ["🗓️", "Flexible schedules", "Every day, Mon/Wed/Fri, or 3 times a week. Rest days never break a streak."],
  ["💰", "Money saved", "Quitting something that costs money? See exactly how much you've saved."],
  ["🫶", "Kind about slips", "A slip resets the streak, not your progress. Total clean days and your best streak stay."],
  ["🏅", "Milestones", "Celebrate 3, 7, 21, 30, 100 and 365 days."],
  ["⏰", "Reminders", "A nudge at the time you choose, on your phone or in Telegram."],
  ["✈️", "Telegram check-ins", "Check in, see your streaks and get reminders right in Telegram."],
  ["📴", "Works offline", "Check in without a connection. Sheelam syncs when you're back, and your data is yours to download."],
];

// Two rows moving in opposite directions.
const HALF = Math.ceil(FEATURES.length / 2);
const ROWS = [FEATURES.slice(0, HALF), FEATURES.slice(HALF)];
// Each copy of a row needs enough cards to be wider than the screen, so short rows repeat.
const fill = (fs: Feature[]): Feature[] => (fs.length >= 6 ? fs : fill([...fs, ...fs]));

function FeatureCard({ feature: [icon, title, text] }: { feature: Feature }) {
  return (
    <div className="pr-4">
      {/* Every card is the same size, whatever the length of its text. */}
      <div className="card group flex h-48 w-72 flex-col transition duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-lg hover:shadow-orange-500/10 sm:w-80">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-orange-500/10 text-2xl transition duration-300 group-hover:scale-110 group-hover:rotate-6">{icon}</div>
        <h3 className="mt-3 font-semibold">{title}</h3>
        <p className="mt-1 line-clamp-4 text-sm text-neutral-500">{text}</p>
      </div>
    </div>
  );
}

function FeatureRow({ features: row, reverse, seconds }: { features: Feature[]; reverse?: boolean; seconds: number }) {
  const features = fill(row);
  return (
    <div className={`marquee py-2 ${reverse ? "marquee-reverse" : ""}`} style={{ "--marquee-duration": `${seconds}s` } as React.CSSProperties}>
      <div className="marquee-track">
        <div className="flex">{features.map((f, i) => <FeatureCard key={i} feature={f} />)}</div>
        {/* The second copy makes the loop seamless; screen readers skip it. */}
        <div className="flex" aria-hidden="true">{features.map((f, i) => <FeatureCard key={i} feature={f} />)}</div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex gap-2">
          <Link href="/login" className="btn-ghost">Log in</Link>
          <Link href="/signup" className="btn-primary">Get started</Link>
        </div>
      </header>
      <main>
        <section className="relative mx-auto max-w-5xl px-5 py-16 text-center sm:py-24">
          <div aria-hidden="true" className="animate-glow pointer-events-none absolute left-1/2 top-10 -z-10 size-72 -translate-x-1/2 rounded-full bg-orange-400/30 blur-3xl sm:size-96" />
          <div className="animate-fade-up mx-auto mb-6 w-fit">
            <LogoMark size={72} animated className="rounded-[1.25rem] shadow-xl shadow-orange-500/30" />
          </div>
          <p className="animate-fade-up mb-3 text-sm font-semibold uppercase tracking-widest text-orange-500" style={{ animationDelay: "80ms" }}>ശീലം · Sheelam</p>
          <h1 className="animate-fade-up text-4xl font-extrabold tracking-tight sm:text-6xl" style={{ animationDelay: "160ms" }}>
            Build good habits.<br /><span className="bg-gradient-to-r from-orange-500 to-rose-500 bg-clip-text text-transparent">Break bad ones.</span>
          </h1>
          <p className="animate-fade-up mx-auto mt-5 max-w-xl text-lg text-neutral-500" style={{ animationDelay: "240ms" }}>
            One simple tracker for the habits you want to start and the ones you want to stop, with streaks that keep you going.
          </p>
          <div className="animate-fade-up mt-8 flex justify-center gap-3" style={{ animationDelay: "320ms" }}>
            <Link href="/signup" className="btn-primary px-6 py-3 text-base shadow-lg shadow-orange-500/25 hover:-translate-y-0.5">Start for free 🔥</Link>
          </div>
        </section>

        <section aria-label="Features" className="animate-fade-up space-y-2 pb-24" style={{ animationDelay: "420ms" }}>
          <FeatureRow features={ROWS[0]!} seconds={55} />
          <FeatureRow features={ROWS[1]!} seconds={48} reverse />
          <p className="pt-4 text-center text-sm text-neutral-400">Free for everyone. No ads, no limits, and your data is never sold. New features every week.</p>
        </section>
      </main>
    </div>
  );
}
