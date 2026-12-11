"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}

function ResetPassword() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!token || params.get("error")) {
    return (
      <div className="space-y-3 text-center">
        <div className="text-5xl">⌛</div>
        <h1 className="text-xl font-bold">This link has expired</h1>
        <p className="text-sm text-neutral-500">Reset links work once, for an hour. Ask for a new one.</p>
        <Link href="/forgot-password" className="btn-primary w-full">Send a new link</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-3 text-center">
        <div className="text-5xl">🔑</div>
        <h1 className="text-xl font-bold">Password changed</h1>
        <p className="text-sm text-neutral-500">You've been signed out on your other devices. Log in with your new password.</p>
        <button className="btn-primary w-full" onClick={() => router.replace("/login")}>Log in</button>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError("The passwords don't match");
    setBusy(true);
    setError(null);
    const res = await authClient.resetPassword({ newPassword: password, token: token! });
    setBusy(false);
    if (res.error) return setError(res.error.message ?? "This link has expired. Ask for a new one.");
    setDone(true);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Choose a new password</h1>
        <p className="text-sm text-neutral-500">At least 8 characters.</p>
      </div>
      <div>
        <label className="label" htmlFor="password">New password</label>
        <input id="password" type="password" required minLength={8} className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="confirm">Type it again</label>
        <input id="confirm" type="password" required minLength={8} className="input" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy ? "Saving..." : "Save new password"}</button>
    </form>
  );
}
