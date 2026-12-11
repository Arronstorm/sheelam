"use client";
import { useEffect } from "react";
import { mutate } from "swr";
import { flushQueue } from "@/lib/offline";
import { reportServerUp, useServerDown } from "@/lib/server-status";

/** "Updating, back in a moment": checks every few seconds and refreshes everything once the server answers. */
export function UpdatingBanner({ onBack }: { onBack?: () => unknown }) {
  const down = useServerDown();
  useEffect(() => {
    if (!down) return;
    const id = setInterval(async () => {
      const ok = await fetch("/api/config", { cache: "no-store" }).then((r) => r.ok).catch(() => false);
      if (!ok) return;
      reportServerUp();
      await onBack?.();
      await flushQueue(); // check-ins made while it was updating
      void mutate(() => true); // reload every list on screen
    }, 3000);
    return () => clearInterval(id);
  }, [down, onBack]);
  if (!down) return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-400/20 dark:bg-amber-400/10" role="status">
      <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" aria-hidden="true" />
      <span><b>Sheelam is updating.</b> Back in a moment. This page will refresh by itself.</span>
    </div>
  );
}
