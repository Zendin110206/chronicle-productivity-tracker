import { addDays, daysBetween, weekdayOf, type Day, type Weekday } from "../time/days";
import type { DayTotal, LedgerRow } from "./ledger";
import type { Range } from "./periods";
import { isActiveDay } from "./streaks";

export type Summary = {
  seconds: number;
  sessions: number;
  /** Days of the range since the first recorded day, with the empty ones. */
  calendarDays: number;
  activeDays: number;
  perCalendarDay: number;
  perActiveDay: number;
  perSession: number;
  longestSession: { day: Day; seconds: number } | null;
  bestDay: { day: Day; seconds: number } | null;
  /** The weekday with the highest average, not simply the highest sum. */
  bestWeekday: { weekday: Weekday; average: number } | null;
};

export function sumOf(totals: Map<Day, DayTotal>, range: Range): number {
  let seconds = 0;
  for (const [day, total] of totals) {
    if (day >= range.from && day <= range.to) seconds += total.seconds;
  }
  return seconds;
}

/**
 * All figures for a range. Averages start at the first day that was ever
 * recorded. Otherwise "this year" would be divided by months in which nobody
 * was using the app yet.
 */
export function summarize(
  totals: Map<Day, DayTotal>,
  range: Range,
  options: { minimumSeconds: number; firstDay: Day | null },
): Summary {
  const from = options.firstDay && options.firstDay > range.from ? options.firstDay : range.from;
  const calendarDays = Math.max(0, daysBetween(from, range.to) + 1);

  let seconds = 0;
  let sessions = 0;
  let activeDays = 0;
  let longestSession: Summary["longestSession"] = null;
  let bestDay: Summary["bestDay"] = null;

  for (const [day, total] of [...totals].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (day < range.from || day > range.to) continue;
    seconds += total.seconds;
    sessions += total.sessions;
    if (isActiveDay(total, options.minimumSeconds)) activeDays += 1;
    if (total.longest > (longestSession?.seconds ?? 0))
      longestSession = { day, seconds: total.longest };
    if (total.seconds > (bestDay?.seconds ?? 0)) bestDay = { day, seconds: total.seconds };
  }

  const averages = weekdayAverages(totals, { from, to: range.to });
  const best = averages.reduce<Summary["bestWeekday"]>(
    (top, average, weekday) =>
      average > (top?.average ?? 0) ? { weekday: weekday as Weekday, average } : top,
    null,
  );

  return {
    seconds,
    sessions,
    calendarDays,
    activeDays,
    perCalendarDay: calendarDays > 0 ? seconds / calendarDays : 0,
    perActiveDay: activeDays > 0 ? seconds / activeDays : 0,
    perSession: sessions > 0 ? seconds / sessions : 0,
    longestSession,
    bestDay,
    bestWeekday: best,
  };
}

/** The average time per weekday, Sunday first. Empty days count as well. */
export function weekdayAverages(totals: Map<Day, DayTotal>, range: Range): number[] {
  const sums = Array<number>(7).fill(0);
  const counts = Array<number>(7).fill(0);
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
    const weekday = weekdayOf(day);
    counts[weekday] += 1;
    sums[weekday] += totals.get(day)?.seconds ?? 0;
  }
  return sums.map((sum, weekday) => (counts[weekday] > 0 ? sum / counts[weekday] : 0));
}

export type Share = { categoryId: string | null; seconds: number; fraction: number };

/** The time per category in a range, with the largest first. */
export function sharesOf(rows: LedgerRow[], range: Range): Share[] {
  const byCategory = new Map<string | null, number>();
  let all = 0;
  for (const row of rows) {
    if (row.day < range.from || row.day > range.to) continue;
    byCategory.set(row.categoryId, (byCategory.get(row.categoryId) ?? 0) + row.seconds);
    all += row.seconds;
  }
  return [...byCategory]
    .filter(([, seconds]) => seconds > 0)
    .map(([categoryId, seconds]) => ({ categoryId, seconds, fraction: seconds / all }))
    .sort((a, b) => b.seconds - a.seconds);
}

/** The change against an earlier value, for example 0.25 for a quarter more. */
export function changeBetween(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}
