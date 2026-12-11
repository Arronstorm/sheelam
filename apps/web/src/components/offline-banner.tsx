"use client";
import { CloudOff, RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { flushQueue, useOfflineState } from "@/lib/offline";

/** Shows when you're offline or have check-ins waiting, and sends them once you're back. */
export function OfflineBanner() {
  const { online, pending } = useOfflineState();

  useEffect(() => {
    void flushQueue();
    const retry = () => void flushQueue();
    window.addEventListener("online", retry);
    // Also retry now and then: "online" doesn't always fire after a flaky connection.
    const id = setInterval(retry, 30_000);
    return () => { window.removeEventListener("online", retry); clearInterval(id); };
  }, []);

  if (online && !pending) return null;
  return (
    <div role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
      {online ? <RefreshCw className="size-4 shrink-0 animate-spin" /> : <CloudOff className="size-4 shrink-0" />}
      <span className="flex-1">
        {online
          ? `Syncing ${pending} check-in${pending === 1 ? "" : "s"}...`
          : `You're offline. Check-ins are saved on this device${pending ? ` (${pending} waiting)` : ""} and sync when you're back.`}
      </span>
    </div>
  );
}
