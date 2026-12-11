"use client";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { connectTelegram, useTelegram, useWaitForLink } from "@/lib/telegram";

const DISMISSED = "sheelam:telegram-prompt-dismissed";

/** A one-line invite to connect Telegram. Hidden once connected, or after "Not now". */
export function TelegramPrompt() {
  const { data: tg, mutate } = useTelegram();
  const [waiting, setWaiting] = useWaitForLink(tg, mutate);
  const [dismissed, setDismissed] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setDismissed(localStorage.getItem(DISMISSED) === "1"), []);

  if (!tg?.enabled || tg.linked || dismissed) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 py-2 pl-3 pr-1.5 dark:border-sky-400/20 dark:bg-sky-400/10">
      <span className="text-xl" aria-hidden="true">✈️</span>
      <div className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">Check in from Telegram.</span>{" "}
        <span className="text-neutral-600 dark:text-neutral-400">{waiting ? "Waiting for you to tap Start..." : "Reminders and one-tap check-ins."}</span>
        {error && <span className="block text-xs text-red-500">{error}</span>}
      </div>
      <button
        className="btn shrink-0 bg-sky-500 px-3 py-1.5 text-xs text-white hover:bg-sky-600"
        onClick={async () => {
          setError(null);
          try {
            await connectTelegram();
            setWaiting(true);
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Connect
      </button>
      <button className="btn-ghost shrink-0 px-1.5" aria-label="Not now" title="Not now" onClick={() => { localStorage.setItem(DISMISSED, "1"); setDismissed(true); }}>
        <X className="size-4" />
      </button>
    </div>
  );
}
