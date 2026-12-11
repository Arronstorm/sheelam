"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import useSWR, { mutate } from "swr";
import { request } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { claimTelegram, TELEGRAM_KEY } from "@/lib/telegram";

export default function ConnectTelegramPage() {
  return (
    <Suspense fallback={<div className="card mx-auto h-64 max-w-md animate-pulse" />}>
      <Connect />
    </Suspense>
  );
}

/** Opened from the "Connect your Sheelam account" button the bot sends. */
function Connect() {
  const code = useSearchParams().get("code") ?? "";
  const { data: session } = useSession();
  const { data: claim, error } = useSWR<{ username: string | null }>(code ? `/api/telegram/claim/${encodeURIComponent(code)}` : null, (u: string) => request(u), { revalidateOnFocus: false, shouldRetryOnError: false });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  if (!code || error) {
    return (
      <div className="card mx-auto max-w-md py-10 text-center">
        <div className="text-5xl">⌛</div>
        <h1 className="mt-3 text-lg font-semibold">This link has expired</h1>
        <p className="mt-1 text-sm text-neutral-500">Send any message to the Sheelam bot and it will send you a new one. Or connect from Settings.</p>
        <Link href="/settings" className="btn-primary mt-5">Go to Settings</Link>
      </div>
    );
  }
  if (!claim) return <div className="card mx-auto h-64 max-w-md animate-pulse" />;

  if (done) {
    return (
      <div className="card mx-auto max-w-md py-10 text-center">
        <div className="text-5xl">🎉</div>
        <h1 className="mt-3 text-lg font-semibold">Telegram connected</h1>
        <p className="mt-1 text-sm text-neutral-500">Go back to Telegram: the bot has sent you today's habits. Reminders will arrive there too.</p>
        <Link href="/today" className="btn-primary mt-5">Go to Today</Link>
      </div>
    );
  }

  return (
    <div className="card mx-auto max-w-md space-y-4 py-8 text-center">
      <div className="text-5xl">✈️</div>
      <div>
        <h1 className="text-lg font-semibold">Connect Telegram</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Connect {claim.username ? <b>@{claim.username}</b> : "this Telegram chat"} to your Sheelam account{session ? <> <b>{session.user.email}</b></> : ""}? You'll get reminders there and can check in with one tap.
        </p>
      </div>
      {failed && <p className="text-sm text-red-500">{failed}</p>}
      <div className="flex justify-center gap-2">
        <button
          className="btn bg-sky-500 text-white hover:bg-sky-600"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setFailed(null);
            try {
              await claimTelegram(code);
              await mutate(TELEGRAM_KEY);
              setDone(true);
            } catch (e) {
              setFailed((e as Error).message);
              setBusy(false);
            }
          }}
        >
          {busy ? "Connecting..." : "Connect"}
        </button>
        <Link href="/today" className="btn-ghost">Not now</Link>
      </div>
      <p className="text-xs text-neutral-400">Not your account? Sign out first, then open the link again.</p>
    </div>
  );
}
