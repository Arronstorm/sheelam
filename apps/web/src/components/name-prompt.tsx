"use client";
import { useState, type FormEvent } from "react";
import { authClient, useSession } from "@/lib/auth-client";
import { rememberUser } from "@/lib/offline";

async function saveName(name: string) {
  const res = await authClient.updateUser({ name });
  if (res.error) throw new Error(res.error.message ?? "Couldn't save your name");
  const s = await authClient.getSession({ query: { disableCookieCache: true } });
  if (s.data) rememberUser(s.data.user);
}

/**
 * Accounts made before names were asked for are called by their email ("riya.k" for riya.k@example.com).
 * Once someone saves a name it counts as chosen, even if it matches their email.
 */
export const needsName = (u: { name: string; email: string; nameChosen?: boolean | null }) =>
  !u.nameChosen && u.name.trim().toLowerCase() === u.email.split("@")[0]!.toLowerCase();

function NameForm({ initial, onSaved, cta }: { initial: string; onSaved?: () => void; cta: string }) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { refetch } = useSession();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await saveName(name.trim());
      await refetch();
      onSaved?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <input className="input min-w-0 flex-1" aria-label="Your name" required maxLength={40} autoComplete="given-name" placeholder="Your first name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary shrink-0" disabled={busy || !name.trim()}>{busy ? "Saving..." : cta}</button>
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
    </form>
  );
}

/** On Today: "What should we call you?" for accounts still named after their email. */
export function NamePrompt() {
  const { data: session } = useSession();
  const [hidden, setHidden] = useState(false);
  if (!session || hidden || !needsName(session.user)) return null;
  return (
    <div className="card space-y-3">
      <div>
        <div className="font-semibold">👋 What should we call you?</div>
        <p className="text-sm text-neutral-500">Right now we greet you by your email. Add your first name instead.</p>
      </div>
      <NameForm initial="" cta="Save" onSaved={() => setHidden(true)} />
    </div>
  );
}

/** In Settings: change your name. */
export function EditName() {
  const { data: session } = useSession();
  const [saved, setSaved] = useState(false);
  if (!session) return null;
  return (
    <div>
      <div className="label">Name</div>
      <NameForm initial={needsName(session.user) ? "" : session.user.name} cta="Save" onSaved={() => setSaved(true)} />
      {saved && <p className="mt-1 text-sm text-neutral-500">Saved.</p>}
    </div>
  );
}
