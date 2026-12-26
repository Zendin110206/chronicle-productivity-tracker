import { describe, expect, it } from "vitest";
import { finishTimer, startTimer, type Session } from "../sessions/session";
import { levelOf, rangeForYear, yearGrid, yearsSince } from "./heatmap";
import { totalsByDay, withChanges, type LedgerRow } from "./ledger";
import { bucketSizeFor, bucketsOf, periodFor } from "./periods";
import { consistencyThisMonth, streaksOf } from "./streaks";
import { changeBetween, sharesOf, sumOf, summarize, weekdayAverages } from "./summary";

const HOUR = 3600;
const row = (day: string, hours: number, categoryId: string | null = null): LedgerRow => ({
  day,
  categoryId,
  seconds: hours * HOUR,
  sessions: 1,
  longest: hours * HOUR,
});

// 26 December 2026 is a Saturday.
const today = "2026-12-26";
const context = { today, weekStartsOn: 1 as const, firstDay: "2026-12-01" };

describe("periods", () => {
  it("compares an unfinished week with the same days of last week", () => {
    expect(periodFor("week", { ...context, today: "2026-12-23" })).toMatchObject({
      range: { from: "2026-12-21", to: "2026-12-23" },
      previous: { from: "2026-12-14", to: "2026-12-16" },
    });
  });

  it("compares an unfinished month and year with the same dates", () => {
    expect(periodFor("month", context).previous).toEqual({ from: "2026-11-01", to: "2026-11-26" });
    expect(periodFor("month", { ...context, today: "2027-03-31" }).previous).toEqual({
      from: "2027-02-01",
      to: "2027-02-28",
    });
    expect(periodFor("year", context).previous).toEqual({ from: "2025-01-01", to: "2025-12-26" });
  });

  it("puts the comparison right before the other periods", () => {
    expect(periodFor("today", context).previous).toEqual({ from: "2026-12-25", to: "2026-12-25" });
    expect(periodFor("last7", context)).toMatchObject({
      range: { from: "2026-12-20", to: today },
      previous: { from: "2026-12-13", to: "2026-12-19" },
    });
    expect(periodFor("custom", context, { from: "2026-12-10", to: "2026-12-12" }).previous).toEqual(
      { from: "2026-12-07", to: "2026-12-09" },
    );
    expect(periodFor("all", context)).toMatchObject({
      range: { from: "2026-12-01", to: today },
      previous: null,
    });
  });

  it("cuts a range into parts that cover it exactly", () => {
    const range = { from: "2026-11-05", to: "2027-01-10" };
    for (const size of ["day", "week", "month"] as const) {
      const buckets = bucketsOf(range, size, 1);
      expect(buckets[0].range.from).toBe(range.from);
      expect(buckets.at(-1)!.range.to).toBe(range.to);
    }
    expect(bucketsOf(range, "month", 1)).toHaveLength(3);
    expect(bucketSizeFor({ from: "2026-12-01", to: "2026-12-31" })).toBe("day");
    expect(bucketSizeFor({ from: "2026-10-01", to: "2026-12-31" })).toBe("week");
    expect(bucketSizeFor({ from: "2026-01-01", to: "2026-12-31" })).toBe("month");
  });
});

describe("streaks", () => {
  const totals = totalsByDay([
    row("2026-12-18", 1),
    row("2026-12-19", 1),
    row("2026-12-20", 1),
    row("2026-12-21", 1),
    row("2026-12-23", 0.2),
    row("2026-12-24", 1),
    row("2026-12-25", 2),
  ]);

  it("does not break while today is still open", () => {
    expect(streaksOf(totals, 15 * 60, today)).toEqual({
      current: 2,
      longest: 4,
      todayCounts: false,
    });
  });

  it("ends after a whole day without enough time", () => {
    expect(streaksOf(totals, 15 * 60, "2026-12-27").current).toBe(0);
  });

  it("respects the minimum", () => {
    expect(streaksOf(totals, 10 * 60, today).current).toBe(3);
    expect(streaksOf(totals, 0, today).current).toBe(3);
    expect(streaksOf(totals, 90 * 60, today)).toMatchObject({ current: 1, longest: 1 });
    expect(streaksOf(new Map(), 0, today)).toEqual({ current: 0, longest: 0, todayCounts: false });
  });

  it("measures this month against the days that have begun", () => {
    expect(consistencyThisMonth(totals, 15 * 60, today)).toEqual({ activeDays: 6, days: 26 });
  });
});

describe("summary", () => {
  const rows = [
    row("2026-12-21", 2, "japanese"),
    row("2026-12-21", 1, "capstone"),
    row("2026-12-23", 4, "japanese"),
    row("2026-12-26", 1),
  ];
  const week = { from: "2026-12-21", to: "2026-12-26" };

  it("computes the figures of a range", () => {
    const summary = summarize(totalsByDay(rows), week, {
      minimumSeconds: 0,
      firstDay: "2026-12-21",
    });
    expect(summary).toMatchObject({
      seconds: 8 * HOUR,
      sessions: 4,
      calendarDays: 6,
      activeDays: 3,
      perSession: 2 * HOUR,
      bestDay: { day: "2026-12-23", seconds: 4 * HOUR },
      longestSession: { day: "2026-12-23", seconds: 4 * HOUR },
      bestWeekday: { weekday: 3, average: 4 * HOUR },
    });
    expect(summary.perCalendarDay).toBeCloseTo((8 * HOUR) / 6);
    expect(summary.perActiveDay).toBeCloseTo((8 * HOUR) / 3);
  });

  it("does not divide by days from before the first session", () => {
    const year = { from: "2026-01-01", to: today };
    const summary = summarize(totalsByDay(rows), year, {
      minimumSeconds: 0,
      firstDay: "2026-12-21",
    });
    expect(summary.calendarDays).toBe(6);
  });

  it("stays calm without any data", () => {
    const summary = summarize(new Map(), week, { minimumSeconds: 0, firstDay: null });
    expect(summary).toMatchObject({ seconds: 0, perSession: 0, perActiveDay: 0, bestDay: null });
    expect(changeBetween(10, 0)).toBeNull();
    expect(changeBetween(125, 100)).toBe(0.25);
  });

  it("shares the time between categories", () => {
    expect(sharesOf(rows, week)).toEqual([
      { categoryId: "japanese", seconds: 6 * HOUR, fraction: 0.75 },
      { categoryId: "capstone", seconds: HOUR, fraction: 0.125 },
      { categoryId: null, seconds: HOUR, fraction: 0.125 },
    ]);
    expect(sumOf(totalsByDay(rows, { type: "one", id: "japanese" }), week)).toBe(6 * HOUR);
    expect(sumOf(totalsByDay(rows, { type: "none" }), week)).toBe(HOUR);
  });

  it("averages weekdays over all of them, also the empty ones", () => {
    const averages = weekdayAverages(totalsByDay([row("2026-12-21", 2)]), {
      from: "2026-12-14",
      to: "2026-12-27",
    });
    expect(averages[1]).toBe(HOUR);
    expect(averages[2]).toBe(0);
  });
});

describe("heatmap", () => {
  it("uses the chosen limits", () => {
    const levels = [0, 1, 59 * 60, 60 * 60, 2 * HOUR, 4 * HOUR, 9 * HOUR].map((seconds) =>
      levelOf(seconds, [60, 120, 240]),
    );
    expect(levels).toEqual([0, 1, 1, 2, 3, 4, 4]);
  });

  it("covers a whole year in columns of a week", () => {
    const grid = yearGrid(rangeForYear(2027, today), 1);
    const days = grid.weeks.flat().filter(Boolean);
    expect(days).toHaveLength(365);
    expect(days[0]).toBe("2027-01-01");
    expect(grid.weeks.every((week) => week.length === 7)).toBe(true);
    expect(grid.months).toHaveLength(12);
  });

  it("shows exactly the last twelve months", () => {
    expect(rangeForYear("recent", today)).toEqual({ from: "2025-12-27", to: today });
    expect(yearGrid(rangeForYear("recent", today), 1).weeks.flat().filter(Boolean)).toHaveLength(
      365,
    );
  });

  it("offers every year since the first session", () => {
    expect(yearsSince("2026-12-26", "2028-01-05")).toEqual([2028, 2027, 2026]);
    expect(yearsSince(null, today)).toEqual([2026]);
  });
});

describe("changes on top of the database rows", () => {
  const start = Date.parse("2026-12-26T01:00:00Z");
  const finished: Session = finishTimer(startTimer({ id: "a", at: start }), start + HOUR * 1000);
  const base = [row(today, 1)];

  it("adds a session that is not saved yet", () => {
    const rows = withChanges(base, [{ before: null, after: finished }], "Asia/Jakarta", start);
    expect(totalsByDay(rows).get(today)).toMatchObject({ seconds: 2 * HOUR, sessions: 2 });
  });

  it("replaces an edited session instead of counting it twice", () => {
    const edited: Session = { ...finished, fixedSeconds: 3 * HOUR };
    const rows = withChanges(base, [{ before: finished, after: edited }], "Asia/Jakarta", start);
    expect(totalsByDay(rows).get(today)).toMatchObject({ seconds: 3 * HOUR, sessions: 1 });
  });

  it("takes out a deleted session", () => {
    const deleted: Session = { ...finished, deletedAt: start };
    const rows = withChanges(base, [{ before: finished, after: deleted }], "Asia/Jakarta", start);
    expect(totalsByDay(rows).get(today)).toMatchObject({ seconds: 0, sessions: 0 });
  });

  it("does not subtract a session that was still running", () => {
    const running = startTimer({ id: "a", at: start });
    const rows = withChanges([], [{ before: running, after: finished }], "Asia/Jakarta", start);
    expect(totalsByDay(rows).get(today)).toMatchObject({ seconds: HOUR, sessions: 1 });
  });

  it("takes out a session that is running again", () => {
    const running = startTimer({ id: "a", at: start });
    const rows = withChanges(base, [{ before: finished, after: running }], "Asia/Jakarta", start);
    expect(totalsByDay(rows).get(today)).toMatchObject({ seconds: 0, sessions: 0 });
  });
});
