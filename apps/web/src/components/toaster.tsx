"use client";
import { dismissToast, useToasts } from "@/lib/toast";

/** Shows toasts above the mobile tab bar. */
export function Toaster() {
  const list = useToasts();
  if (!list.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-neutral-900 px-4 py-3 text-sm text-white shadow-xl dark:bg-neutral-100 dark:text-neutral-900">
          <span className="min-w-0 flex-1">{t.text}</span>
          {t.action && (
            <button className="shrink-0 font-semibold text-orange-400 dark:text-orange-600" onClick={() => { dismissToast(t.id); void t.action!.run(); }}>
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
