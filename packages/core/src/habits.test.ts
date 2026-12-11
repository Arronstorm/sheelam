import { describe, expect, it } from "vitest";
import { addDays, monthGrid, weekStart } from "./dates";
import { dayStatus, milestones, summarize, type EntryLike, type HabitLike } from "./habits";

const done = (date: string, value = 1): EntryLike => ({ date, kind: "done", value });
const slip = (date: string): EntryLike => ({ date, kind: "slip", value: 1 });
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe("dates", () => {
  it("handles month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });
  it("finds Monday as week start", () => {
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday -> previous Monday
    expect(weekStart("2026-12-07")).toBe("2026-12-07"); // Monday
  });
  it("builds a Monday-first month grid", () => {
    const grid = monthGrid(2026, 12); // 1 Dec 2026 is a Tuesday
    expect(grid[0]![0]).toBeNull();
    expect(grid[0]![1]).toBe("2026-12-01");
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
  });
});

describe("daily build habit", () => {
  const habit: HabitLike = { kind: "build", schedule: { type: "daily" }, target: 1, startDate: "2026-12-01" };

  it("counts a streak and does not break it while today is pending", () => {
    const s = summarize(habit, days("2026-12-01", 5).map((d) => done(d)), "2026-12-06");
    expect(s.current).toBe(5);
    expect(s.best).toBe(5);
    expect(s.doneToday).toBe(false);
  });

  it("resets after a missed day but keeps the best", () => {
    const entries = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"].map((d) => done(d));
    const s = summarize(habit, entries, "2026-12-06");
    expect(s.current).toBe(2);
    expect(s.best).toBe(3);
    expect(s.totalFailures).toBe(1);
    expect(s.rate).toBeCloseTo(5 / 6);
  });

  it("needs the full target for quantity goals", () => {
    const water: HabitLike = { ...habit, target: 8 };
    expect(dayStatus(water, [done("2026-12-02", 5)], "2026-12-02", "2026-12-06")).toBe("partial");
    expect(dayStatus(water, [done("2026-12-02", 5), done("2026-12-02", 3)], "2026-12-02", "2026-12-06")).toBe("done");
  });
});

describe("specific-days build habit", () => {
  // Mon/Wed/Fri gym. 30 Nov 2026 is a Monday.
  const gym: HabitLike = { kind: "build", schedule: { type: "days", days: [1, 3, 5] }, target: 1, startDate: "2026-11-30" };

  it("rest days don't break the streak", () => {
    const entries = ["2026-11-30", "2026-12-02", "2026-12-04", "2026-12-07"].map((d) => done(d));
    const s = summarize(gym, entries, "2026-12-08");
    expect(dayStatus(gym, entries, "2026-12-01", "2026-12-08")).toBe("rest");
    expect(s.current).toBe(4);
  });

  it("a missed scheduled day breaks it", () => {
    const s = summarize(gym, [done("2026-11-30"), done("2026-12-04")], "2026-12-05");
    expect(s.current).toBe(1);
    expect(s.totalFailures).toBe(1);
  });
});

describe("weekly build habit", () => {
  const run3: HabitLike = { kind: "build", schedule: { type: "weekly", timesPerWeek: 3 }, target: 1, startDate: "2026-11-23" };

  it("counts streaks in weeks and ignores the in-progress week", () => {
    const entries = [
      ...["2026-11-23", "2026-11-25", "2026-11-27"], // week 1: 3
      ...["2026-11-30", "2026-12-01", "2026-12-03"], // week 2: 3
      "2026-12-07", //                                 current week: 1 so far
    ].map((d) => done(d));
    const s = summarize(run3, entries, "2026-12-08");
    expect(s.unit).toBe("weeks");
    expect(s.current).toBe(2);
  });

  it("a short week breaks the streak", () => {
    const entries = ["2026-11-23", "2026-11-25", "2026-11-27", "2026-11-30"].map((d) => done(d));
    expect(summarize(run3, entries, "2026-12-08").current).toBe(0);
  });
});

describe("quit habit", () => {
  const smoking: HabitLike = { kind: "quit", schedule: { type: "daily" }, target: 1, startDate: "2026-12-01", costPerDay: 150 };

  it("streak grows on its own and includes today", () => {
    const s = summarize(smoking, [], "2026-12-06");
    expect(s.current).toBe(6);
    expect(s.moneySaved).toBe(900);
  });

  it("a slip resets the current streak but keeps totals (kind slip handling)", () => {
    const s = summarize(smoking, [slip("2026-12-04")], "2026-12-08");
    expect(s.current).toBe(4);
    expect(s.best).toBe(4);
    expect(s.totalSuccess).toBe(7);
    expect(s.totalFailures).toBe(1);
    expect(s.moneySaved).toBe(1050);
  });

  it("slipping today shows 0 and today as slip", () => {
    const s = summarize(smoking, [slip("2026-12-06")], "2026-12-06");
    expect(s.current).toBe(0);
    expect(s.best).toBe(5);
    expect(s.doneToday).toBe(false);
  });
});

describe("milestones", () => {
  it("reports achieved and next", () => {
    expect(milestones(10, 4)).toEqual({ achieved: [3, 7], next: 7 });
    expect(milestones(0, 0)).toEqual({ achieved: [], next: 3 });
  });
});
