"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { request } from "./api";

export interface TelegramState { enabled: boolean; botUsername: string | null; linked: boolean; username: string | null }

export const TELEGRAM_KEY = "/api/telegram";

export function useTelegram() {
  return useSWR<TelegramState>(TELEGRAM_KEY, (u: string) => request<TelegramState>(u));
}

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Opens the bot with a one-time code. The user taps Start there and the chat is linked. */
export async function connectTelegram() {
  // Open the window first so pop-up blockers allow it, then point it at the bot.
  const win = window.open("", "_blank");
  try {
    const { url } = await request<{ url: string }>("/api/telegram/link", { method: "POST", body: JSON.stringify({ timezone: timezone() }) });
    if (win) win.location.href = url;
    else window.location.href = url;
  } catch (e) {
    win?.close();
    throw e;
  }
}

/** Links the chat from a link the bot sent. */
export function claimTelegram(code: string) {
  return request<{ linked: true; username: string | null }>(`/api/telegram/claim/${encodeURIComponent(code)}`, { method: "POST", body: JSON.stringify({ timezone: timezone() }) });
}

/** While the user is over in Telegram, check every few seconds whether the link went through. */
export function useWaitForLink(tg: TelegramState | undefined, refresh: () => unknown) {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    if (tg?.linked) return setWaiting(false);
    const id = setInterval(() => void refresh(), 3000);
    const stop = setTimeout(() => setWaiting(false), 10 * 60_000);
    return () => { clearInterval(id); clearTimeout(stop); };
  }, [waiting, tg?.linked, refresh]);
  return [waiting, setWaiting] as const;
}
