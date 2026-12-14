/**
 * The latest release, shown once to everyone as a "What's new" banner on Today.
 * For each release: update this object (version, released, highlights). Keep the
 * highlights short and in plain words, and match CHANGELOG.md.
 */
export interface Highlight {
  emoji: string;
  title: string;
  text: string;
  /** Only shown to admins */
  adminOnly?: boolean;
  /** An optional page to open */
  href?: string;
}

export interface Release {
  version: string;
  /** When it went live (ISO). People who sign up after this don't see the banner: it's all new to them anyway. */
  released: string;
  headline: string;
  highlights: Highlight[];
}

export const LATEST_RELEASE: Release = {
  version: "1.1.0",
  released: "2026-12-15T02:45:00+05:30",
  // "sign\u2011in" keeps the word together on narrow screens.
  headline: "Password help and safer sign\u2011in",
  highlights: [
    {
      emoji: "🔑",
      title: "Forgot your password?",
      text: "Ask for a reset link from the login page any time. It reaches you by email, or the person who runs Sheelam sends it to you.",
    },
    {
      emoji: "🛡️",
      title: "Safer sign-in",
      text: "After 10 wrong passwords, that account waits 15 minutes, so nobody can guess their way in.",
    },
    {
      emoji: "⚡",
      title: "Fewer \"too many requests\" errors",
      text: "Lots of people on the same Wi-Fi or mobile network can use Sheelam at once without getting blocked.",
    },
    {
      emoji: "🧭",
      title: "Admin portal",
      text: "See sign-ups and activity, help people who are locked out, and block spam accounts. It shows accounts only, never anyone's habits.",
      adminOnly: true,
      href: "/admin",
    },
  ],
};

/** The running version. Small fixes bump this without showing the popup again. */
export const APP_VERSION = "1.1.1";

/** The popup shows for this long after a release, until you close it. */
export const SHOW_FOR_DAYS = 14;

export const RELEASE_NOTES_URL = "https://github.com/Arronstorm/sheelam/releases";

const SEEN = "sheelam:whats-new-seen";

export const seenVersion = () => (typeof localStorage === "undefined" ? null : localStorage.getItem(SEEN));
export const markSeen = (version: string) => localStorage.setItem(SEEN, version);

/** Whether this person should see the banner for a release. */
export function shouldShow(release: Release, opts: { joinedAt?: string | Date; seen: string | null; now?: number }) {
  const released = new Date(release.released).getTime();
  const now = opts.now ?? Date.now();
  if (opts.seen === release.version) return false;
  if (now - released > SHOW_FOR_DAYS * 86400_000) return false;
  // Joined after the release: everything is new to them, so skip "what's new".
  if (opts.joinedAt && new Date(opts.joinedAt).getTime() > released) return false;
  return true;
}
