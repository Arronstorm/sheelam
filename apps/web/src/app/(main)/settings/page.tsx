"use client";
import { Bell, BellOff, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChangePassword, DeleteAccount, ExportData } from "@/components/account-settings";
import { InstallHelp } from "@/components/install-help";
import { EditName } from "@/components/name-prompt";
import { ThemeToggle } from "@/components/theme";
import { useHabits, useServerConfig } from "@/lib/api";
import { request } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { VersionButton } from "@/components/whats-new";
import { APP_VERSION, RELEASE_NOTES_URL } from "@/lib/whats-new";
import { connectTelegram, useTelegram, useWaitForLink } from "@/lib/telegram";
import { disablePush, enablePush, getPushState, sendTestPush, type PushState } from "@/lib/push";

const STATE_TEXT: Record<PushState, string> = {
  unsupported: "This browser can't show notifications. On iPhone, add Sheelam to your Home Screen first.",
  denied: "Notifications are blocked for this site. Allow them in your browser settings, then come back.",
  off: "Reminders are off on this device.",
  on: "Reminders are on for this device.",
};

function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const { data: habits } = useHabits();
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const { data: tg } = useTelegram();
  const { data: config } = useServerConfig();

  useEffect(() => {
    getPushState().then(setPush).catch(() => setPush("unsupported"));
  }, []);

  const act = async (fn: () => Promise<PushState | void>, done?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const st = await fn();
      if (st) setPush(st);
      if (done) setMsg(done);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const withReminders = (habits ?? []).filter((h) => !h.archivedAt && h.reminderTime).sort((a, b) => a.reminderTime!.localeCompare(b.reminderTime!));
  const without = (habits ?? []).filter((h) => !h.archivedAt && !h.reminderTime);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Settings</h1>

      <section className="card space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500"><Bell className="size-5" /></div>
          <div className="flex-1">
            <h2 className="font-semibold">Reminders</h2>
            <p className="text-sm text-neutral-500">{push ? STATE_TEXT[push] : "Checking this device..."}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {push === "off" && <button className="btn-primary" disabled={busy} onClick={() => act(enablePush, "Reminders turned on.")}><Bell className="size-4" />Turn on reminders</button>}
          {push === "on" && (
            <>
              <button className="btn-ghost border border-neutral-200 dark:border-neutral-800" disabled={busy} onClick={() => act(async () => { const r = await sendTestPush(); if (!r.sent) throw new Error("No device received it. Try turning reminders off and on."); }, "Test sent. It should arrive in a few seconds.")}><Send className="size-4" />Send a test</button>
              <button className="btn-ghost" disabled={busy} onClick={() => act(disablePush, "Reminders turned off on this device.")}><BellOff className="size-4" />Turn off</button>
            </>
          )}
        </div>
        {push === "unsupported" && <div className="rounded-xl bg-neutral-50 p-3 dark:bg-neutral-900"><div className="mb-2 text-sm font-medium">Add Sheelam to your home screen</div><InstallHelp /></div>}
        {msg && <p className="text-sm text-neutral-600 dark:text-neutral-400">{msg}</p>}

        <div className="border-t border-neutral-100 pt-4 dark:border-neutral-800">
          <div className="label">Reminder times</div>
          {withReminders.length ? (
            <ul className="space-y-1.5 text-sm">
              {withReminders.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-2">
                  <Link href={`/habits/${h.id}/edit`} className="truncate hover:underline">{h.emoji} {h.name}</Link>
                  <span className="tabular-nums text-neutral-500">{formatTime(h.reminderTime!)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-neutral-500">No habit has a reminder time yet.</p>}
          {without.length > 0 && <p className="mt-2 text-xs text-neutral-400">Set a time when you edit a habit: {without.slice(0, 3).map((h) => h.name).join(", ")}{without.length > 3 ? "..." : ""}</p>}
          <p className="mt-3 text-xs text-neutral-400">Build habits only remind you if they're not done yet. Quit habits send a daily cheer while you stay clean.</p>
        </div>
      </section>

      <TelegramSection />

      <section className="card flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Theme</h2>
          <p className="text-sm text-neutral-500">Switch between system, light and dark.</p>
        </div>
        <ThemeToggle />
      </section>

      {session && (
        <section className="card space-y-3">
          <div>
            <h2 className="font-semibold">Account</h2>
            <p className="text-sm text-neutral-500">Signed in as {session.user.email}</p>
          </div>
          <EditName />
          {config?.passwordReset?.telegram && !config.passwordReset.email && !config.passwordReset.admin && tg && tg.enabled && !tg.linked && (
            <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
              🔑 If you forget your password, the reset link can only be sent to Telegram. <b>Connect Telegram</b> above so you can't get locked out.
            </p>
          )}
          <ChangePassword />
        </section>
      )}

      <ExportData />
      {session && <DeleteAccount />}
      <p className="text-center text-xs text-neutral-400">
        <VersionButton className="hover:text-neutral-600 dark:hover:text-neutral-300">Sheelam {APP_VERSION} · What's new</VersionButton>
        {" · "}
        <a className="hover:text-neutral-600 dark:hover:text-neutral-300" href={RELEASE_NOTES_URL} target="_blank" rel="noreferrer">All versions ↗</a>
      </p>
    </div>
  );
}

function TelegramSection() {
  const { data: tg, mutate } = useTelegram();
  const [waiting, setWaiting] = useWaitForLink(tg, mutate);
  if (!tg) return <section className="card h-24 animate-pulse" />;
  return (
    <section id="telegram" className="card flex scroll-mt-20 flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-xl">✈️</div>
        <div>
          <h2 className="font-semibold">Telegram</h2>
          <p className="text-sm text-neutral-500">
            {!tg.enabled ? "The Telegram bot isn't set up on this server yet." : tg.linked ? `Connected${tg.username ? ` as @${tg.username}` : ""}. Reminders arrive in Telegram, and /today lets you check in from the chat.` : waiting ? "Waiting for you to tap Start in Telegram..." : "Get reminders in Telegram and check in with one tap, without opening the app."}
          </p>
        </div>
      </div>
      {tg.enabled && (tg.linked ? (
        <button className="btn-ghost text-sm" onClick={async () => { await request("/api/telegram", { method: "DELETE" }); await mutate(); }}>Disconnect</button>
      ) : (
        <button className="btn bg-sky-500 text-white hover:bg-sky-600" onClick={async () => { await connectTelegram(); setWaiting(true); }}>
          Connect Telegram
        </button>
      ))}
    </section>
  );
}
