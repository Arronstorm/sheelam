"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useServerConfig } from "@/lib/api";
import { authClient } from "@/lib/auth-client";

const WHERE = {
  email: "We've sent a reset link to your email.",
  telegram: "We've sent a reset link to your Telegram chat with the Sheelam bot.",
  both: "We've sent a reset link to your email, and to Telegram if you've connected it.",
} as const;

export default function ForgotPasswordPage() {
  const { data: config } = useServerConfig();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setBusy(false);
    if (res.error) return setError(res.error.message ?? "Something went wrong");
    setSent(true);
  }

  if (config && !config.passwordReset) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-bold">Forgot your password?</h1>
        <p className="text-sm text-neutral-500">Password reset isn't set up on this server. Ask the person who runs it to reset your account.</p>
        <Link href="/login" className="btn-ghost w-full">Back to log in</Link>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="space-y-3 text-center">
        <div className="text-5xl">📬</div>
        <h1 className="text-xl font-bold">Check your messages</h1>
        <p className="text-sm text-neutral-500">If <b>{email}</b> has an account, {config?.passwordReset ? WHERE[config.passwordReset].charAt(0).toLowerCase() + WHERE[config.passwordReset].slice(1) : "a reset link is on its way."} It works for an hour.</p>
        <div className="rounded-xl bg-neutral-100 p-3 text-left text-sm text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
          <b>Nothing arrived?</b>{" "}
          {config?.passwordReset === "telegram"
            ? "The link can only reach you if your account is connected to the Sheelam bot in Telegram. If it isn't, ask the person who runs this Sheelam to send you a reset link."
            : "Check your spam folder and that the email is spelled right. Still nothing? Ask the person who runs this Sheelam to send you a reset link."}
        </div>
        <Link href="/login" className="btn-ghost w-full">Back to log in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Forgot your password?</h1>
        <p className="text-sm text-neutral-500">
          Enter your email and we'll send you a link to choose a new one.
          {config?.passwordReset === "telegram" && " The link goes to your Telegram chat with the Sheelam bot, so this only works if you've connected Telegram."}
        </p>
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" type="email" required className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy ? "Sending..." : "Send reset link"}</button>
      <p className="text-center text-sm text-neutral-500"><Link className="font-semibold text-orange-500" href="/login">Back to log in</Link></p>
    </form>
  );
}
