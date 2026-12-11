/** Email providers people sign up with most, to catch typos like "gmai.com". */
const DOMAINS = [
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "ymail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "rediffmail.com", "zoho.com", "gmx.com",
];

/** Edit distance (insertions, deletions, substitutions, and swapping two neighbours). */
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/**
 * "Did you mean …?" for an email whose domain looks like a typo of a common
 * provider ("riya@gmai.com" → "riya@gmail.com"). Null when it looks fine.
 */
export function suggestEmail(email: string): string | null {
  const at = email.trim().lastIndexOf("@");
  if (at < 1) return null;
  const local = email.trim().slice(0, at);
  const domain = email.trim().slice(at + 1).toLowerCase();
  if (!domain || DOMAINS.includes(domain)) return null;
  let best: { d: string; n: number } | null = null;
  for (const d of DOMAINS) {
    const n = distance(domain, d);
    if (!best || n < best.n) best = { d, n };
  }
  // Short domains need a closer match, so "me.co" isn't "turned into" something else.
  const limit = domain.length <= 6 ? 1 : 2;
  return best && best.n > 0 && best.n <= limit ? `${local}@${best.d}` : null;
}
