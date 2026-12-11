"use client";
import { Download, KeyRound, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { clearOfflineData } from "@/lib/offline";

/** Download everything you've entered. */
export function ExportData() {
  return (
    <section className="card space-y-3">
      <div>
        <h2 className="font-semibold">Your data</h2>
        <p className="text-sm text-neutral-500">Download everything you've entered: habits and check-ins.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a className="btn-ghost border border-neutral-200 dark:border-neutral-800" href="/api/export?format=csv" download><Download className="size-4" />Check-ins (CSV)</a>
        <a className="btn-ghost border border-neutral-200 dark:border-neutral-800" href="/api/export?format=json" download><Download className="size-4" />Everything (JSON)</a>
      </div>
      <p className="text-xs text-neutral-400">CSV opens in Excel, Numbers or Google Sheets.</p>
    </section>
  );
}

export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [others, setOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: others });
    setBusy(false);
    if (res.error) return setMsg({ ok: false, text: res.error.message ?? "Couldn't change your password" });
    setCurrent("");
    setNext("");
    setOpen(false);
    setMsg({ ok: true, text: others ? "Password changed. Your other devices were signed out." : "Password changed." });
  }

  return (
    <div>
      {!open ? (
        <button className="btn-ghost border border-neutral-200 dark:border-neutral-800" onClick={() => { setOpen(true); setMsg(null); }}><KeyRound className="size-4" />Change password</button>
      ) : (
        <form onSubmit={submit} className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
          <div>
            <label className="label" htmlFor="cur-pw">Current password</label>
            <input id="cur-pw" type="password" required className="input" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="new-pw">New password</label>
            <input id="new-pw" type="password" required minLength={8} className="input" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            <p className="mt-1 text-xs text-neutral-400">At least 8 characters</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-orange-500" checked={others} onChange={(e) => setOthers(e.target.checked)} />
            Sign out my other devices
          </label>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : "Save password"}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-600" : "text-red-500"}`}>{msg.text}</p>}
    </div>
  );
}

/** Deletes the account and everything in it, after the password is typed. */
export function DeleteAccount() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await authClient.deleteUser({ password });
    if (res.error) {
      setBusy(false);
      return setError(res.error.message === "Invalid password" ? "That password isn't right" : res.error.message ?? "Couldn't delete your account");
    }
    clearOfflineData();
    router.replace("/");
  }

  return (
    <section className="card space-y-3 border-red-200 dark:border-red-500/20">
      <div>
        <h2 className="font-semibold text-red-600 dark:text-red-400">Delete account</h2>
        <p className="text-sm text-neutral-500">Deletes your account and everything in it: habits and check-ins. This can't be undone, so download your data first if you want a copy.</p>
      </div>
      {!open ? (
        <button className="btn-danger" onClick={() => setOpen(true)}><Trash2 className="size-4" />Delete my account</button>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label" htmlFor="del-pw">Type your password to confirm</label>
            <input id="del-pw" type="password" required className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p className="text-sm text-red-500">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn-danger" disabled={busy}>{busy ? "Deleting..." : "Delete everything"}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Keep my account</button>
          </div>
        </form>
      )}
    </section>
  );
}
