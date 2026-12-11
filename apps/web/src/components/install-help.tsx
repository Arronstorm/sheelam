"use client";
import { Download, EllipsisVertical, Share, SquarePlus } from "lucide-react";
import type { ReactNode } from "react";
import { useInstall } from "@/lib/install";

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-orange-500 text-xs font-bold text-white">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

/** Pill that looks like the button people need to find on their phone. */
const Key = ({ children }: { children: ReactNode }) => (
  <span className="mx-0.5 inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-1.5 py-0.5 align-middle text-xs font-medium text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200">{children}</span>
);

/** Step-by-step "Add to Home Screen" for this phone or browser. */
export function InstallHelp() {
  const { platform, canPrompt, prompt } = useInstall();

  if (platform === "installed") return <p className="text-sm text-emerald-600 dark:text-emerald-400">✓ Sheelam is on your home screen.</p>;

  if (canPrompt) {
    return (
      <div className="space-y-2 text-sm">
        <p className="text-neutral-600 dark:text-neutral-400">Install Sheelam like an app: it opens full screen from your home screen and can send reminders.</p>
        <button className="btn-primary" onClick={() => void prompt()}><Download className="size-4" />Install Sheelam</button>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-sm">
      {platform === "ios-other" && (
        <p className="rounded-xl bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200">On iPhone, this only works in <b>Safari</b>. Copy this page's address and open it in Safari first.</p>
      )}
      {(platform === "ios-safari" || platform === "ios-other") && (
        <ol className="space-y-2.5">
          <Step n={1}>Tap the <Key><Share className="size-3.5" />Share</Key> button at the bottom of Safari (top right on iPad).</Step>
          <Step n={2}>Scroll down and tap <Key><SquarePlus className="size-3.5" />Add to Home Screen</Key>.</Step>
          <Step n={3}>Tap <Key>Add</Key>. Open Sheelam from your home screen, then turn on notifications in Settings.</Step>
        </ol>
      )}
      {platform === "android" && (
        <ol className="space-y-2.5">
          <Step n={1}>Tap the <Key><EllipsisVertical className="size-3.5" />menu</Key> at the top right of Chrome.</Step>
          <Step n={2}>Tap <Key>Install app</Key> or <Key>Add to Home screen</Key>.</Step>
          <Step n={3}>Tap <Key>Install</Key>. Sheelam now opens from your home screen like an app.</Step>
        </ol>
      )}
      {platform === "desktop" && (
        <p className="text-neutral-600 dark:text-neutral-400">
          On a computer, look for the <Key><Download className="size-3.5" />install</Key> icon at the right of the address bar (Chrome and Edge), or in Safari choose <Key>File → Add to Dock</Key>. On your phone, open this site and follow the steps there.
        </p>
      )}
    </div>
  );
}
