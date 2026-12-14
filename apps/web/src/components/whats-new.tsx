"use client";
import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMe } from "@/lib/admin";
import { useSession } from "@/lib/auth-client";
import { LATEST_RELEASE, markSeen, RELEASE_NOTES_URL, seenVersion, shouldShow } from "@/lib/whats-new";

/** "New in Sheelam": pops up on Today for a while after each release, until you close it. */
export function WhatsNew() {
  const { data: session } = useSession();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!session) return;
    setShow(shouldShow(LATEST_RELEASE, { joinedAt: session.user.createdAt, seen: seenVersion() }));
  }, [session]);

  return show ? <WhatsNewDialog onClose={() => setShow(false)} /> : null;
}

/** The version number, e.g. "v1.1". Tap it to see what's new in this version. */
export function VersionButton({ className = "", children }: { className?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} title="What's new in this version" aria-haspopup="dialog">
        {children ?? `v${shortVersion(LATEST_RELEASE.version)}`}
      </button>
      {open && <WhatsNewDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** "1.1.0" → "1.1", "1.1.2" stays. */
export const shortVersion = (v: string) => v.replace(/\.0$/, "");

function WhatsNewDialog({ onClose }: { onClose: () => void }) {
  const { data: session } = useSession();
  const { data: me } = useMe(!!session);
  const box = useRef<HTMLDivElement>(null);
  const r = LATEST_RELEASE;

  const close = useCallback(() => {
    markSeen(r.version);
    onClose();
  }, [r, onClose]);

  // Focus moves into the popup (so keyboard users land inside it); Escape closes it.
  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const items = r.highlights.filter((h) => !h.adminOnly || me?.admin);

  // Rendered at the end of <body>: inside the blurred header, "fixed" would be
  // positioned against the header instead of the screen and get cut off.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center" onClick={close} role="dialog" aria-modal aria-labelledby="whats-new-title">
      <div ref={box} tabIndex={-1} className="card animate-pop relative flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden p-0 outline-none" onClick={(e) => e.stopPropagation()}>
        <div className="shrink-0 bg-gradient-to-br from-orange-500 to-rose-500 px-5 pt-5 pb-4 text-white">
          <button className="absolute top-3 right-3 rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white" aria-label="Close what's new" title="Close" onClick={close}>
            <X className="size-4" />
          </button>
          <div className="text-3xl" aria-hidden="true">🎉</div>
          <p className="mt-2 text-xs font-semibold tracking-wide text-white/85 uppercase">New in Sheelam {shortVersion(r.version)}</p>
          <h2 id="whats-new-title" className="mt-0.5 pr-8 text-xl font-bold text-balance">{r.headline}</h2>
        </div>

        {/* Only the list scrolls on short screens; the buttons stay in view. */}
        <div className="min-h-0 overflow-y-auto px-5 pt-5">
          <ul className="space-y-3">
            {items.map((h) => (
              <li key={h.title} className="flex gap-3">
                <span className="text-xl leading-6" aria-hidden="true">{h.emoji}</span>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">
                    {h.title}
                    {h.adminOnly && <span className="ml-1.5 rounded-full bg-orange-500/15 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-orange-700 dark:text-orange-300">Admins</span>}
                  </p>
                  <p className="text-neutral-600 dark:text-neutral-400">{h.text}</p>
                  {h.href && (
                    <Link href={h.href} onClick={close} className="mt-1 inline-flex items-center gap-1 font-semibold text-orange-600 dark:text-orange-400">
                      Open it <ArrowRight className="size-3.5" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="shrink-0 px-5 pt-4 pb-5">
          <div className="flex flex-col-reverse items-center gap-3 sm:flex-row sm:justify-between">
            <a href={RELEASE_NOTES_URL} target="_blank" rel="noreferrer" className="text-sm text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300">All release notes ↗</a>
            <button className="btn-primary w-full sm:w-auto sm:px-6" onClick={close}>Got it</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
