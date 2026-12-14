"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useServerConfig, type ServerConfig } from "@/lib/api";
import { authClient } from "@/lib/auth-client";

type ResetOptions = NonNullable<ServerConfig["passwordReset"]>;

/** Where the reset link goes, as the end of "If <email> has an account, ..." */
function whereItGoes(o: ResetOptions) {
  if (o.email && o.telegram) return "we've sent a reset link to your email, and to Telegram if you've connected it. It works for an hour.";
  if (o.email) return "we've sent a reset link to your email. It works for an hour.";
  if (o.telegram) return "we've sent a reset link to your Telegram chat with the Sheelam bot. It works for an hour.";
  return "the person who runs this Sheelam can now see your request. They'll send you a link to choose a new password, usually within a day.";
}

/** What to do when nothing arrives. */
function nothingArrived(o: ResetOptions) {
  if (!o.email && !o.telegram) return "Make sure the person who runs this Sheelam knows how to reach you, and that the email above is the one you signed up with.";
  const check = o.email ? "Check your spam folder and that the email is spelled right." : "The link can only reach you if your account is connected to the Sheelam bot in Telegram.";
  return o.admin
    ? `${check} The person who runs this Sheelam can also see your request and send you a link.`
    : `${check} Still nothing? Ask the person who runs this Sheelam to send you a reset link.`;
}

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
        <h1 className="text-xl font-bold">{config?.passwordReset && !config.passwordReset.email && !config.passwordReset.telegram ? "Request sent" : "Check your messages"}</h1>
        <p className="text-sm text-neutral-500">If <b>{email}</b> has an account, {config?.passwordReset ? whereItGoes(config.passwordReset) : "a reset link is on its way."}</p>
        {config?.passwordReset && (
          <div className="rounded-xl bg-neutral-100 p-3 text-left text-sm text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
            <b>{config.passwordReset.email || config.passwordReset.telegram ? "Nothing arrived?" : "Waiting too long?"}</b> {nothingArrived(config.passwordReset)}
          </div>
        )}
        <Link href="/login" className="btn-ghost w-full">Back to log in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Forgot your password?</h1>
        <p className="text-sm text-neutral-500">
          {config?.passwordReset && !config.passwordReset.email && !config.passwordReset.telegram
            ? "Enter the email you signed up with. The person who runs this Sheelam will get your request and send you a link to choose a new password."
            : "Enter your email and we'll send you a link to choose a new one."}
          {config?.passwordReset?.telegram && !config.passwordReset.email && " The link goes to your Telegram chat with the Sheelam bot, so it only reaches you if you've connected Telegram."}
        </p>
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" type="email" required className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy ? "Sending..." : config?.passwordReset && !config.passwordReset.email && !config.passwordReset.telegram ? "Ask for a reset link" : "Send reset link"}</button>
      <p className="text-center text-sm text-neutral-500"><Link className="font-semibold text-orange-500" href="/login">Back to log in</Link></p>
    </form>
  );
}
