/**
 * Sign-in protection. Better Auth counts requests per visitor (IP); these add limits
 * per account, so guessing one person's password from many addresses doesn't work and
 * nobody can flood one person with reset messages. Counts live in memory and start
 * fresh when the API restarts.
 */
export interface AuthLimits {
  /** Sign-in and sign-up tries per visitor (IP) per minute */
  signInPerMinute: number;
  /** "Forgot password" requests per visitor (IP) per 10 minutes */
  resetRequestsPer10Min: number;
  /** Reset links sent to one account per hour (more requests are quietly ignored) */
  resetsPerAccountPerHour: number;
  /** Wrong passwords for one account before it has to wait; 0 turns this off */
  lockAfterFailures: number;
  /** How long that wait is, and the window the wrong passwords are counted in */
  lockMinutes: number;
}

export const DEFAULT_LIMITS: AuthLimits = {
  signInPerMinute: 30,
  resetRequestsPer10Min: 5,
  resetsPerAccountPerHour: 3,
  lockAfterFailures: 10,
  lockMinutes: 15,
};

/** Past this many keys, forget the ones with nothing recent (stops someone growing memory with made-up emails). */
const PRUNE_ABOVE = 10_000;

/** At most `max` events per key in any `windowMs`. */
export class Quota {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}

  /** Uses one if there's room. False when the limit is reached. */
  take(key: string, now = Date.now()) {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) return false;
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > PRUNE_ABOVE) {
      for (const [k, ts] of this.hits) if (!ts.some((t) => now - t < this.windowMs)) this.hits.delete(k);
    }
    return true;
  }
}

/** After `after` wrong passwords within `ms`, the account waits `ms` before it can sign in again. */
export class AccountLock {
  private failures = new Map<string, number[]>();
  private until = new Map<string, number>();
  constructor(private after: number, private ms: number) {}

  /** Milliseconds left to wait, or 0. */
  waitFor(key: string, now = Date.now()) {
    const end = this.until.get(key);
    if (!end) return 0;
    if (now >= end) {
      this.until.delete(key);
      return 0;
    }
    return end - now;
  }

  fail(key: string, now = Date.now()) {
    if (this.after <= 0) return;
    const recent = (this.failures.get(key) ?? []).filter((t) => now - t < this.ms);
    recent.push(now);
    if (recent.length >= this.after) {
      this.until.set(key, now + this.ms);
      this.failures.delete(key);
    } else {
      this.failures.set(key, recent);
    }
    if (this.failures.size > PRUNE_ABOVE) {
      for (const [k, ts] of this.failures) if (!ts.some((t) => now - t < this.ms)) this.failures.delete(k);
    }
    if (this.until.size > PRUNE_ABOVE) {
      for (const [k, end] of this.until) if (now >= end) this.until.delete(k);
    }
  }

  /** A correct password or a new one clears the count. */
  clear(key: string) {
    this.failures.delete(key);
    this.until.delete(key);
  }
}
