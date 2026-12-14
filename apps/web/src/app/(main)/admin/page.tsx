"use client";
import { Ban, Bell, Check, ChevronLeft, ChevronRight, Copy, KeyRound, LogOut, Search, Share2, ShieldCheck, Trash2, Undo2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import {
  blockUser, deleteUserAccount, makeResetLink, markRequestDone, signOutEverywhere, unblockUser, useAdminOverview, useAdminUsers, useMe, useResetRequests,
  type AdminOverview, type AdminUser, type ResetRequest,
} from "@/lib/admin";
import { toast } from "@/lib/toast";

export default function AdminPage() {
  const { data: me, isLoading } = useMe();
  if (isLoading || !me) return <div className="card h-40 animate-pulse" />;
  if (!me.admin) {
    return (
      <div className="card space-y-2 text-center">
        <div className="text-4xl">🔒</div>
        <h1 className="text-lg font-bold">Admins only</h1>
        <p className="text-sm text-neutral-500">This page is for the people who run this Sheelam.</p>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="size-6 text-orange-500" />Admin</h1>
        <p className="text-sm text-neutral-500">Accounts only. Nobody's habits or check-ins are shown here.</p>
      </div>
      <Overview />
      <PasswordHelp />
      <People />
    </div>
  );
}

/* ---------- Overview ---------- */

function Overview() {
  const { data: o } = useAdminOverview();
  if (!o) return <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="card h-20 animate-pulse" />)}</div>;
  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="People" value={o.users} note={o.newThisWeek ? `+${o.newThisWeek} this week` : "None new this week"} />
        <Stat label="New today" value={o.newToday} note={`${o.newThisMonth} in 30 days`} />
        <Stat label="Active today" value={o.activeToday} note={`${o.activeThisWeek} this week`} />
        <Stat label="Need password help" value={o.resetRequestsWaiting} note={o.resetRequestsWaiting ? "See below" : "All clear"} alert={o.resetRequestsWaiting > 0} />
        <Stat label="Telegram connected" value={o.telegramConnected} note={pct(o.telegramConnected, o.users)} />
        <Stat label="Reminders on" value={o.remindersOn} note={pct(o.remindersOn, o.users)} />
        <Stat label="Blocked" value={o.blocked} note="Can't sign in" />
        <Stat label="Reset emails" value={o.emailReset ? "On" : "Off"} note={o.emailReset ? "Sent by email" : "Requests come here"} />
      </div>
      <SignupChart days={o.signupsPerDay} />
    </section>
  );
}

function Stat({ label, value, note, alert }: { label: string; value: number | string; note: string; alert?: boolean }) {
  return (
    <div className={`card ${alert ? "border-amber-400 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10" : ""}`}>
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-neutral-400">{note}</p>
    </div>
  );
}

const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}% of people` : "—");

const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString([], { day: "numeric", month: "short" });

/** Sign-ups per day, last 30 days: one series, so no legend; hover a bar for its number. */
function SignupChart({ days }: { days: AdminOverview["signupsPerDay"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const top = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((s, d) => s + d.count, 0);
  const shown = hover === null ? null : days[hover];
  return (
    <div className="card space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Sign-ups, last 30 days</h2>
        <p className="text-sm tabular-nums text-neutral-500">{shown ? `${shortDate(shown.date)}: ${shown.count} ${shown.count === 1 ? "sign-up" : "sign-ups"}` : `${total} in total`}</p>
      </div>
      <div className="flex gap-2">
        <div className="flex h-28 flex-col justify-between text-right text-[11px] tabular-nums text-neutral-400"><span>{top}</span><span>0</span></div>
        <div className="flex h-28 flex-1 items-end gap-[2px] border-b border-neutral-200 dark:border-neutral-800" onMouseLeave={() => setHover(null)}>
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              className="group flex h-full flex-1 items-end focus:outline-none"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${shortDate(d.date)}: ${d.count} sign-ups`}
            >
              <span
                className={`block w-full rounded-t-[4px] bg-orange-600 transition-opacity ${hover !== null && hover !== i ? "opacity-40" : ""}`}
                style={{ height: d.count ? `${(d.count / top) * 100}%` : 0 }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-between pl-6 text-[11px] text-neutral-400"><span>{shortDate(days[0]!.date)}</span><span>Today</span></div>
      <details className="text-sm">
        <summary className="cursor-pointer text-neutral-500">Show as a table</summary>
        <table className="mt-2 w-full text-left text-sm tabular-nums">
          <thead><tr className="text-neutral-500"><th className="py-1 font-medium">Day</th><th className="py-1 text-right font-medium">Sign-ups</th></tr></thead>
          <tbody>{[...days].reverse().filter((d) => d.count).map((d) => <tr key={d.date} className="border-t border-neutral-100 dark:border-neutral-800"><td className="py-1">{shortDate(d.date)}</td><td className="py-1 text-right">{d.count}</td></tr>)}</tbody>
        </table>
        {!total && <p className="mt-2 text-neutral-400">No sign-ups in the last 30 days.</p>}
      </details>
    </div>
  );
}

/* ---------- Forgot password requests ---------- */

function PasswordHelp() {
  const { data: requests } = useResetRequests();
  const { data: o } = useAdminOverview();
  if (!requests || !o) return null;
  return (
    <section className="card space-y-3">
      <div>
        <h2 className="font-semibold">Forgot password requests</h2>
        <p className="text-sm text-neutral-500">
          {o.emailReset
            ? "Reset links are emailed. If one couldn't be sent, the request waits here for you."
            : "Reset emails aren't set up yet, so requests wait here. Make a link and send it to the person yourself, for example on WhatsApp."}
        </p>
      </div>
      {requests.length === 0 ? (
        <p className="text-sm text-neutral-400">No requests in the last 2 weeks.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {requests.map((r) => <RequestRow key={r.id} r={r} />)}
        </ul>
      )}
    </section>
  );
}

function RequestRow({ r }: { r: ResetRequest }) {
  const [link, setLink] = useState<string | null>(null);
  const waiting = !r.sentVia && !r.handledAt;
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{r.name} <span className="font-normal text-neutral-500">· {r.email}</span></p>
          <p className="text-xs text-neutral-400">Asked {ago(r.createdAt)}</p>
        </div>
        {waiting ? (
          <div className="flex gap-2">
            <button className="btn-primary px-3 py-1.5" onClick={() => run(async () => setLink((await makeResetLink(r.userId)).url))}><KeyRound className="size-4" />Make link</button>
            <button className="btn-ghost px-3 py-1.5" onClick={() => run(() => markRequestDone(r.id), "Dismissed")}>Dismiss</button>
          </div>
        ) : (
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${r.handledAt ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"}`}>
            {r.handledAt ? <><Check className="mr-1 inline size-3" />Handled</> : `Link sent by ${r.sentVia!.replace("+", " and ")}`}
          </span>
        )}
      </div>
      {link && <ResetLinkBox url={link} name={r.name} />}
    </li>
  );
}

/* ---------- People ---------- */

function People() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading } = useAdminUsers(search, page);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">People {data && <span className="font-normal text-neutral-400">({data.total})</span>}</h2>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400" />
          <input className="input pl-9" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
        </div>
      </div>
      {!data && isLoading ? (
        <div className="h-32 animate-pulse rounded-xl bg-neutral-100 dark:bg-neutral-800" />
      ) : data && data.users.length === 0 ? (
        <p className="py-6 text-center text-sm text-neutral-400">{search ? `Nobody matches "${search}".` : "No accounts yet."}</p>
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {data?.users.map((u) => <PersonRow key={u.id} u={u} open={open === u.id} onToggle={() => setOpen(open === u.id ? null : u.id)} />)}
        </ul>
      )}
      {data && data.pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <button className="btn-ghost px-2" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="size-4" />Newer</button>
          <span className="text-neutral-500">Page {data.page} of {data.pages}</span>
          <button className="btn-ghost px-2" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Older<ChevronRight className="size-4" /></button>
        </div>
      )}
    </section>
  );
}

function PersonRow({ u, open, onToggle }: { u: AdminUser; open: boolean; onToggle: () => void }) {
  return (
    <li className="py-2">
      <button className="flex w-full items-center gap-3 rounded-xl p-1 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50" onClick={onToggle} aria-expanded={open}>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${u.blocked ? "bg-red-500/10 text-red-600" : "bg-orange-500/10 text-orange-600"}`}>{(u.name || u.email).charAt(0).toUpperCase()}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-medium">{u.name}</span>
            {u.you && <Badge>You</Badge>}
            {u.admin && <Badge tone="orange">Admin</Badge>}
            {u.blocked && <Badge tone="red">Blocked</Badge>}
          </span>
          <span className="block truncate text-sm text-neutral-500">{u.email}</span>
        </span>
        <span className="hidden shrink-0 text-right text-xs text-neutral-400 sm:block">
          <span className="block">Joined {joined(u.joinedAt)}</span>
          <span className="block">Active {u.lastSeenAt ? ago(u.lastSeenAt) : "never"}</span>
        </span>
        <span className="flex shrink-0 gap-1 text-sm" aria-hidden>
          <span title={u.telegram ? "Telegram connected" : "No Telegram"} className={u.telegram ? "" : "opacity-20 grayscale"}>✈️</span>
          <span title={u.reminders ? "Reminders on" : "No reminders"} className={u.reminders ? "" : "opacity-20 grayscale"}><Bell className="inline size-4 text-amber-500" /></span>
        </span>
      </button>
      {open && <PersonActions u={u} />}
    </li>
  );
}

function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "orange" | "red" }) {
  const c = { gray: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300", orange: "bg-orange-500/10 text-orange-700 dark:text-orange-300", red: "bg-red-500/10 text-red-600 dark:text-red-400" }[tone];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c}`}>{children}</span>;
}

function PersonActions({ u }: { u: AdminUser }) {
  const [link, setLink] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"block" | "delete" | null>(null);
  const [typed, setTyped] = useState("");
  const protectedAccount = u.you || u.admin;

  async function del(e: FormEvent) {
    e.preventDefault();
    await run(() => deleteUserAccount(u.id, typed), `Deleted ${u.email}`);
  }

  return (
    <div className="mt-2 space-y-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
      <p className="text-xs text-neutral-500 sm:hidden">Joined {joined(u.joinedAt)} · Active {u.lastSeenAt ? ago(u.lastSeenAt) : "never"}</p>
      <div className="flex flex-wrap gap-2">
        {!u.blocked && <button className="btn-ghost border border-neutral-200 dark:border-neutral-800" onClick={() => run(async () => setLink((await makeResetLink(u.id)).url))}><KeyRound className="size-4" />Make reset link</button>}
        {!protectedAccount && (
          <>
            {!u.blocked && <button className="btn-ghost border border-neutral-200 dark:border-neutral-800" onClick={() => run(async () => { const r = await signOutEverywhere(u.id); toast(r.signedOut ? `Signed out of ${r.signedOut} ${r.signedOut === 1 ? "device" : "devices"}` : "They weren't signed in anywhere"); })}><LogOut className="size-4" />Sign out everywhere</button>}
            {u.blocked
              ? <button className="btn-ghost border border-neutral-200 dark:border-neutral-800" onClick={() => run(() => unblockUser(u.id), `Unblocked ${u.name}`)}><Undo2 className="size-4" />Unblock</button>
              : <button className="btn-danger" onClick={() => setConfirm(confirm === "block" ? null : "block")}><Ban className="size-4" />Block</button>}
            <button className="btn-danger" onClick={() => setConfirm(confirm === "delete" ? null : "delete")}><Trash2 className="size-4" />Delete account</button>
          </>
        )}
      </div>
      {protectedAccount && <p className="text-xs text-neutral-400">{u.you ? "This is you. Use Settings to change your own account." : "Admins can't be blocked or deleted here."}</p>}
      {link && <ResetLinkBox url={link} name={u.name} />}
      {confirm === "block" && (
        <div className="space-y-2 rounded-xl bg-red-500/5 p-3 text-sm">
          <p><b>Block {u.name}?</b> They'll be signed out everywhere and can't sign in again. Telegram is disconnected and reminders stop. Their data is kept, and you can unblock them any time.</p>
          <div className="flex gap-2">
            <button className="btn-danger" onClick={() => run(() => blockUser(u.id), `Blocked ${u.name}`).then(() => setConfirm(null))}>Block {u.name}</button>
            <button className="btn-ghost" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </div>
      )}
      {confirm === "delete" && (
        <form onSubmit={del} className="space-y-2 rounded-xl bg-red-500/5 p-3 text-sm">
          <p><b>Delete {u.name}'s account?</b> Everything in it is deleted for good: their habits, check-ins and settings. This can't be undone.</p>
          <label className="label" htmlFor={`del-${u.id}`}>Type <b>{u.email}</b> to confirm</label>
          <input id={`del-${u.id}`} className="input" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <div className="flex gap-2">
            <button type="submit" className="btn-danger" disabled={typed.trim().toLowerCase() !== u.email}>Delete for good</button>
            <button type="button" className="btn-ghost" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

/** A freshly made reset link, ready to send. */
function ResetLinkBox({ url, name }: { url: string; name: string }) {
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  return (
    <div className="space-y-2 rounded-xl bg-emerald-500/10 p-3 text-sm">
      <p className="text-emerald-800 dark:text-emerald-200">Send this link to <b>{name}</b>. It works <b>once</b>, for <b>1 hour</b>, and they choose the new password themselves.</p>
      <input className="input font-mono text-xs" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Reset link" />
      <div className="flex gap-2">
        <button className="btn-primary px-3 py-1.5" onClick={() => navigator.clipboard.writeText(url).then(() => toast("Link copied"), () => toast("Couldn't copy. Select the link and copy it."))}><Copy className="size-4" />Copy link</button>
        {canShare && <button className="btn-ghost px-3 py-1.5" onClick={() => navigator.share({ title: "Reset your Sheelam password", text: `Hi ${name}, here's a link to choose a new Sheelam password. It works once, for an hour:`, url }).catch(() => {})}><Share2 className="size-4" />Share</button>}
      </div>
    </div>
  );
}

/* ---------- Helpers ---------- */

async function run(fn: () => Promise<unknown>, done?: string) {
  try {
    await fn();
    if (done) toast(done);
  } catch (err) {
    toast(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
  }
}

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 5) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

const joined = (iso: string) => new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
