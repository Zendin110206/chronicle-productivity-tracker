import { addDays, addMonths, startOfWeek, startOfYear, type Day, type Weekday } from "../time/days";
import type { Range } from "./periods";

/** From nothing (0) to the darkest green (4). */
export type Level = 0 | 1 | 2 | 3 | 4;

/** Where the levels 2, 3, and 4 begin, in minutes. Level 1 is any time below that. */
export type Thresholds = [number, number, number];

export const DEFAULT_THRESHOLDS: Thresholds = [60, 120, 240];

export function levelOf(seconds: number, thresholds: Thresholds): Level {
  if (seconds <= 0) return 0;
  const reached = thresholds.filter((minutes) => seconds >= minutes * 60).length;
  return (reached + 1) as Level;
}

/** One column of the grid. A day is null when it lies outside of the range. */
export type Week = (Day | null)[];

export type MonthLabel = { month: Day; column: number };

export type YearGrid = { range: Range; weeks: Week[]; months: MonthLabel[] };

/** A calendar year, or the last twelve months when `year` is "recent". */
export function rangeForYear(year: number | "recent", today: Day): Range {
  if (year !== "recent") return { from: `${year}-01-01`, to: `${year}-12-31` };
  return { from: addDays(addMonths(today, -12), 1), to: today };
}

/** Lays the days of a range out in columns of one week each. */
export function yearGrid(range: Range, weekStartsOn: Weekday): YearGrid {
  const weeks: Week[] = [];
  const months: MonthLabel[] = [];
  for (
    let first = startOfWeek(range.from, weekStartsOn);
    first <= range.to;
    first = addDays(first, 7)
  ) {
    const week = Array.from({ length: 7 }, (_, index) => {
      const day = addDays(first, index);
      return day >= range.from && day <= range.to ? day : null;
    });
    const newMonth =
      week.find((day) => day?.endsWith("-01")) ?? (weeks.length === 0 ? week.find(Boolean) : null);
    if (newMonth) months.push({ month: `${newMonth.slice(0, 7)}-01`, column: weeks.length });
    weeks.push(week);
  }
  // The first label is dropped when the next month starts right after it, or they would overlap.
  if (months.length > 1 && months[1].column - months[0].column < 3) months.shift();
  return { range, weeks, months };
}

/** The years that can be chosen, newest first. */
export function yearsSince(firstDay: Day | null, today: Day): number[] {
  const last = Number(startOfYear(today).slice(0, 4));
  const first = firstDay ? Math.min(last, Number(firstDay.slice(0, 4))) : last;
  return Array.from({ length: last - first + 1 }, (_, index) => last - index);
}
