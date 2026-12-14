"use client";
import { CalendarDays, LogOut, Plus, Settings, ShieldCheck, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useMe } from "@/lib/admin";
import { VersionButton } from "./whats-new";
import { signOut, useSession } from "@/lib/auth-client";
import { cachedUser, clearOfflineData, rememberUser } from "@/lib/offline";
import { reportServerDown } from "@/lib/server-status";
import { CelebrationProvider } from "./celebration";
import { Logo, LogoMark } from "./logo";
import { OfflineBanner } from "./offline-banner";
import { Toaster } from "./toaster";
import { UpdatingBanner } from "./updating-banner";
import { ThemeToggle } from "./theme";

const NAV = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
];
const ADMIN_NAV = { href: "/admin", label: "Admin", icon: ShieldCheck };

export { Logo } from "./logo";

export function AppShell({ children }: { children: ReactNode }) {
  const { data: session, isPending, error: sessionError, refetch } = useSession();
  const router = useRouter();
  const path = usePathname();
  // Offline, the session can't be checked: carry on as the last signed-in user.
  const [offlineUser, setOfflineUser] = useState(false);
  const { data: me } = useMe(!!session);
  const nav = me?.admin ? [...NAV, ADMIN_NAV] : NAV;

  useEffect(() => {
    if (session) {
      rememberUser(session.user);
      setOfflineUser(false);
      return;
    }
    if (isPending) return;
    if (!navigator.onLine && cachedUser()) return setOfflineUser(true);
    // The server is restarting (an update): don't sign anyone out, wait for it.
    if (sessionError && cachedUser()) {
      reportServerDown();
      return setOfflineUser(true);
    }
    // Keep the query string too (?code= on Telegram links).
    router.replace(`/login?next=${encodeURIComponent(path + window.location.search)}`);
  }, [isPending, session, sessionError, router, path]);

  if (!session && !offlineUser) {
    return <div className="flex min-h-dvh items-center justify-center"><LogoMark size={56} animated className="rounded-2xl" /></div>;
  }

  return (
    <CelebrationProvider>
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/80 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/80">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Link href="/today"><Logo /></Link>
            {/* Very narrow phones skip it (it's also at the bottom of Settings). */}
            <VersionButton className="hidden min-[360px]:inline-block rounded-full bg-orange-500/10 px-2 py-0.5 text-xs font-semibold text-orange-700 hover:bg-orange-500/20 dark:text-orange-300" />
          </div>
          <nav className="hidden items-center gap-0.5 sm:flex">
            {nav.map(({ href, label }) => (
              <Link key={href} href={href} className={`btn-ghost ${path.startsWith(href) ? "bg-neutral-100 dark:bg-neutral-800" : ""}`}>{label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <Link href="/habits/new" className="btn-primary px-2.5" title="New habit" aria-label="New habit"><Plus className="size-4" /></Link>
            <ThemeToggle />
            <Link href="/settings" className={`btn-ghost px-2 ${path.startsWith("/settings") ? "bg-neutral-100 dark:bg-neutral-800" : ""}`} title="Settings" aria-label="Settings"><Settings className="size-4" /></Link>
            <button className="btn-ghost px-2" title="Sign out" aria-label="Sign out" onClick={() => signOut().then(() => { clearOfflineData(); router.replace("/login"); })}>
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-28 pt-6 sm:pb-12"><UpdatingBanner onBack={refetch} /><OfflineBanner />{children}</main>
      <Toaster />
      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-neutral-800 dark:bg-neutral-950/95">
        <div className="grid grid-cols-5">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${path.startsWith(href) ? "text-orange-500" : "text-neutral-500"}`}>
              <Icon className="size-5" />{label}
            </Link>
          ))}
        </div>
      </nav>
    </CelebrationProvider>
  );
}
