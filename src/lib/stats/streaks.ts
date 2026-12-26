import { addDays, daysBetween, startOfMonth, type Day } from "../time/days";
import type { DayTotal } from "./ledger";

export type Streaks = {
  current: number;
  longest: number;
  /** False while today still has too little time. The streak is not lost before midnight. */
  todayCounts: boolean;
};

/** A day is active when it reaches the minimum. A minimum of 0 accepts any time at all. */
export function isActiveDay(total: DayTotal | undefined, minimumSeconds: number): boolean {
  return total !== undefined && total.seconds > 0 && total.seconds >= minimumSeconds;
}

export function streaksOf(totals: Map<Day, DayTotal>, minimumSeconds: number, today: Day): Streaks {
  const active = [...totals]
    .filter(([day, total]) => day <= today && isActiveDay(total, minimumSeconds))
    .map(([day]) => day)
    .sort();

  let longest = 0;
  let run = 0;
  let previous: Day | null = null;
  for (const day of active) {
    run = previous !== null && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }

  const todayCounts = previous === today;
  const alive = previous !== null && daysBetween(previous, today) <= 1;
  return { current: alive ? run : 0, longest, todayCounts };
}

export type Consistency = { activeDays: number; days: number };

/** Active days of this month, out of the days that have already begun. */
export function consistencyThisMonth(
  totals: Map<Day, DayTotal>,
  minimumSeconds: number,
  today: Day,
): Consistency {
  const first = startOfMonth(today);
  let activeDays = 0;
  for (const [day, total] of totals) {
    if (day >= first && day <= today && isActiveDay(total, minimumSeconds)) activeDays += 1;
  }
  return { activeDays, days: daysBetween(first, today) + 1 };
}
