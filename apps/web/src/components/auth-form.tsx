"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { suggestEmail } from "@sheelam/core";
import { useServerConfig } from "@/lib/api";
import { signIn, signUp, useSession } from "@/lib/auth-client";
import { clearOfflineData } from "@/lib/offline";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") && !params.get("next")!.startsWith("//") ? params.get("next")! : "/today";
  const { data: config } = useServerConfig();
  const keep = next !== "/today" ? `?next=${encodeURIComponent(next)}` : "";
  const router = useRouter();
  const { data: session } = useSession();
  // Already signed in: no need to sign in again.
  useEffect(() => {
    if (session) router.replace(next);
  }, [session, next, router]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const suggestion = suggestEmail(email);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = mode === "signup"
      ? await signUp.email({ name: name.trim(), email: email.trim(), password })
      : await signIn.email({ email, password });
    if (res.error) {
      setError(res.error.message ?? "Something went wrong");
      setBusy(false);
      return;
    }
    clearOfflineData();
    // A full page load, so every part of the app starts with the new session
    // (a client-side jump could briefly see "signed out" and bounce back to login).
    window.location.replace(next);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
        <p className="text-sm text-neutral-500">{mode === "signup" ? "Start building better habits today." : "Your streaks missed you 🔥"}</p>
      </div>
      {mode === "signup" && (
        <div>
          <label className="label" htmlFor="name">First name</label>
          <input id="name" required maxLength={40} className="input" autoComplete="given-name" placeholder="What should we call you?" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" type="email" required className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode === "signup" && suggestion && (
          <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
            Did you mean <button type="button" className="font-semibold underline" onClick={() => setEmail(suggestion)}>{suggestion}</button>?
          </p>
        )}
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" type="password" required minLength={8} className="input" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        {mode === "signup" && <p className="mt-1 text-xs text-neutral-400">At least 8 characters</p>}
        {mode === "login" && config?.passwordReset && <Link href="/forgot-password" className="mt-1 block text-right text-xs font-medium text-orange-500 hover:underline">Forgot password?</Link>}
      </div>
      {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy ? "Please wait..." : mode === "signup" ? "Create account" : "Log in"}</button>
      <p className="text-center text-sm text-neutral-500">
        {mode === "signup" ? <>Already have an account? <Link className="font-semibold text-orange-500" href={`/login${keep}`}>Log in</Link></> : <>New here? <Link className="font-semibold text-orange-500" href={`/signup${keep}`}>Create an account</Link></>}
      </p>
    </form>
  );
}
