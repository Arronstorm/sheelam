import Link from "next/link";

/**
 * Older bot messages linked here. Connecting now always starts from Settings, so this
 * page just points there.
 */
export default function ConnectTelegramPage() {
  return (
    <div className="card mx-auto max-w-md py-10 text-center">
      <div className="text-5xl">✈️</div>
      <h1 className="mt-3 text-lg font-semibold">Connect Telegram from Settings</h1>
      <p className="mt-1 text-sm text-neutral-500">
        For your safety, connecting now starts here in Sheelam. Open Settings, tap <b>Connect</b> under Telegram, and you'll be taken to the bot, connected.
      </p>
      <Link href="/settings#telegram" className="btn-primary mt-5">Go to Settings</Link>
    </div>
  );
}
