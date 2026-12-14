import { eq, userStatus, type DB } from "@sheelam/db";

export async function isBlocked(db: DB, userId: string) {
  const [s] = await db.select({ blockedAt: userStatus.blockedAt }).from(userStatus).where(eq(userStatus.userId, userId));
  return !!s?.blockedAt;
}

/** Remember when someone last used Sheelam, for the admin portal. At most one write per person every few minutes. */
const lastWrite = new Map<string, number>();
const EVERY_MS = 5 * 60_000;

export async function touchLastSeen(db: DB, userId: string, force = false) {
  const now = Date.now();
  if (!force && now - (lastWrite.get(userId) ?? 0) < EVERY_MS) return;
  lastWrite.set(userId, now);
  const at = new Date(now);
  await db.insert(userStatus).values({ userId, lastSeenAt: at }).onConflictDoUpdate({ target: userStatus.userId, set: { lastSeenAt: at } });
}
