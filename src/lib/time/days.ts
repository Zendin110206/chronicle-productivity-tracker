/** A calendar day, written like "2026-12-26". On its own it has no time zone. */
export type Day = string;

/** 0 is Sunday and 6 is Saturday, the same as in JavaScript and PostgreSQL. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const DAY_MS = 86_400_000;

/** Midnight UTC of a day. Only for calendar arithmetic, never for real instants. */
export function dayToUtc(day: Day): number {
  const [year, month, date] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date);
}

export function utcToDay(utc: number): Day {
  return new Date(utc).toISOString().slice(0, 10);
}

export function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && utcToDay(dayToUtc(value)) === value;
}

export function addDays(day: Day, amount: number): Day {
  return utcToDay(dayToUtc(day) + amount * DAY_MS);
}

/** How many days `to` lies after `from`. Negative when it lies before. */
export function daysBetween(from: Day, to: Day): number {
  return Math.round((dayToUtc(to) - dayToUtc(from)) / DAY_MS);
}

export function weekdayOf(day: Day): Weekday {
  return new Date(dayToUtc(day)).getUTCDay() as Weekday;
}

export function startOfWeek(day: Day, weekStartsOn: Weekday): Day {
  return addDays(day, -((weekdayOf(day) - weekStartsOn + 7) % 7));
}

export function startOfMonth(day: Day): Day {
  return `${day.slice(0, 7)}-01`;
}

export function startOfYear(day: Day): Day {
  return `${day.slice(0, 4)}-01-01`;
}

export function daysInMonth(day: Day): number {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Moves by whole months. 31 January plus one month is the last day of February. */
export function addMonths(day: Day, amount: number): Day {
  const [year, month, date] = day.split("-").map(Number);
  const first = utcToDay(Date.UTC(year, month - 1 + amount, 1));
  return `${first.slice(0, 8)}${String(Math.min(date, daysInMonth(first))).padStart(2, "0")}`;
}

/** Every day from `from` to `to`, both included. Empty when `to` is earlier. */
export function eachDay(from: Day, to: Day): Day[] {
  const days: Day[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
