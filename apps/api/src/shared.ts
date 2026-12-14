import type { Context } from "hono";
import type { z } from "zod";

export type Vars = { Variables: { userId: string; userEmail: string } };

export const bad = (c: Context, err: z.ZodError) => c.json({ error: err.issues[0]?.message ?? "Invalid input", issues: err.issues }, 400);

export const readJson = (c: Context) => c.req.json().catch(() => null);

/** Today's date in UTC. Used for server-side bookkeeping only; streaks use the user's own time zone. */
export const utcToday = () => new Date().toISOString().slice(0, 10);

/** Readable random code for link URLs (no look-alike characters). */
export function randomCode(length = 10) {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
