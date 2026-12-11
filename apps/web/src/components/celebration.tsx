"use client";
import { MILESTONES } from "@sheelam/core";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { ApiHabit } from "@/lib/api";
import { summaryOf } from "@/lib/api";

interface Party { emoji: string; title: string; subtitle: string }
const Ctx = createContext<(p: Party) => void>(() => {});
export const useCelebrate = () => useContext(Ctx);

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [party, setParty] = useState<Party | null>(null);
  const celebrate = useCallback((p: Party) => setParty(p), []);
  return (
    <Ctx.Provider value={celebrate}>
      {children}
      {party && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm" onClick={() => setParty(null)} role="dialog" aria-modal>
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} className="animate-rise pointer-events-none absolute bottom-0 text-2xl" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.12}s` }}>
              {["🎉", "🔥", "✨", "🏅"][i % 4]}
            </span>
          ))}
          <div className="card animate-pop max-w-sm text-center" onClick={(e) => e.stopPropagation()}>
            <div className="text-6xl">{party.emoji}</div>
            <h2 className="mt-3 text-2xl font-bold">{party.title}</h2>
            <p className="mt-1 text-neutral-500">{party.subtitle}</p>
            <button className="btn-primary mt-5 w-full" onClick={() => setParty(null)}>Keep going 🔥</button>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** Celebrate each milestone once per habit (remembered in localStorage). */
export function useMilestoneWatcher(habits: ApiHabit[] | undefined) {
  const celebrate = useCelebrate();
  useEffect(() => {
    if (!habits) return;
    for (const h of habits) {
      if (h.archivedAt) continue;
      const s = summaryOf(h);
      const hit = [...MILESTONES].reverse().find((m) => s.current >= m && (s.unit === "days" || m <= 52));
      if (!hit) continue;
      const key = `milestone:${h.id}:${hit}`;
      if (localStorage.getItem(key)) continue;
      localStorage.setItem(key, "1");
      celebrate({
        emoji: h.emoji,
        title: `${hit}-${s.unit === "weeks" ? "week" : "day"} streak!`,
        subtitle: h.kind === "quit" ? `${hit} ${s.unit} free from ${h.name}. That's huge.` : `${h.name}: ${hit} ${s.unit} in a row. You're building something real.`,
      });
      break; // one party at a time
    }
  }, [habits, celebrate]);
}
