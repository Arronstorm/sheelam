import { asc, entries, eq, habits, user, type DB } from "@sheelam/db";
import { Hono } from "hono";
import { utcToday, type Vars } from "./shared";

const csvCell = (v: unknown) => {
  const s = v == null ? "" : Array.isArray(v) ? v.join("; ") : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Signed-in routes: data export. */
export function accountRoutes(db: DB) {
  const r = new Hono<Vars>();

  /* ---------- Export ---------- */

  /** Everything you've entered, as JSON or as a CSV of check-ins. */
  r.get("/export", async (c) => {
    const userId = c.get("userId");
    const format = c.req.query("format") === "csv" ? "csv" : "json";
    const [u] = await db.select({ name: user.name, email: user.email, createdAt: user.createdAt }).from(user).where(eq(user.id, userId));
    const hs = await db.select().from(habits).where(eq(habits.userId, userId)).orderBy(asc(habits.position), asc(habits.createdAt));
    const es = await db.select().from(entries).where(eq(entries.userId, userId)).orderBy(asc(entries.date));
    const stamp = utcToday();

    if (format === "csv") {
      const names = new Map(hs.map((h) => [h.id, h.name]));
      const rows = [["date", "habit", "kind", "value"]];
      for (const e of es) rows.push([e.date, names.get(e.habitId) ?? "", e.kind, String(e.value)]);
      // A BOM so Excel opens UTF-8 (emoji, ₹) correctly.
      const body = "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
      return c.body(body, 200, { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="sheelam-checkins-${stamp}.csv"` });
    }

    const strip = <T extends { userId?: unknown }>(row: T) => {
      const { userId: _u, ...rest } = row;
      return rest;
    };
    const data = {
      app: "Sheelam",
      exportedAt: new Date().toISOString(),
      account: u,
      habits: hs.map((h) => ({ ...strip(h), entries: es.filter((e) => e.habitId === h.id).map(({ id: _id, habitId: _h, userId: _u, ...e }) => e) })),
    };
    return c.body(JSON.stringify(data, null, 2), 200, { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="sheelam-export-${stamp}.json"` });
  });

  return r;
}
