import { addDays, dayToUtc, utcToDay, type Day } from "./days.ts";

const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * What a clock on the wall shows at an instant, packed into a number as if the
 * wall clock ran on UTC. Handy because the UTC getters then read the local parts.
 */
function wallClockAt(instant: number, timeZone: string): number {
  const part: Record<string, number> = {};
  for (const { type, value } of formatterFor(timeZone).formatToParts(instant)) {
    part[type] = Number(value);
  }
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
}

function offsetAt(instant: number, timeZone: string): number {
  return wallClockAt(instant, timeZone) - Math.floor(instant / 1000) * 1000;
}

/**
 * The instant at which the wall clock shows a given time.
 *
 * Twice a year this is not obvious in zones with daylight saving time. The rules
 * are the ones PostgreSQL uses, because the database splits days as well and
 * both sides have to agree: a time that is skipped counts from the old offset,
 * and a time that happens twice means the second one.
 */
function fromWallClock(wall: number, timeZone: string): number {
  const before = offsetAt(wall - DAY_MS, timeZone);
  const after = offsetAt(wall + DAY_MS, timeZone);
  if (offsetAt(wall - after, timeZone) === after) return wall - after;
  return wall - before;
}

/** The first instant of a day. */
export function startOfDay(day: Day, timeZone: string): number {
  return fromWallClock(dayToUtc(day), timeZone);
}

/** The instant of a clock time on a day, for example 08:30 is 510 minutes. */
export function instantOf(day: Day, minutes: number, timeZone: string): number {
  return fromWallClock(dayToUtc(day) + minutes * 60_000, timeZone);
}

/** The day an instant belongs to. */
export function dayAt(instant: number, timeZone: string): Day {
  const day = utcToDay(wallClockAt(instant, timeZone));
  // Some zones turn the clock back at midnight, so that midnight comes twice.
  // startOfDay() picks the second one, and the hour before it is still yesterday.
  return instant < startOfDay(day, timeZone) ? addDays(day, -1) : day;
}

/** Minutes since midnight on the wall clock, for example 510 for 08:30. */
export function minutesOfDay(instant: number, timeZone: string): number {
  const wall = new Date(wallClockAt(instant, timeZone));
  return wall.getUTCHours() * 60 + wall.getUTCMinutes();
}

export function isTimeZone(value: string): boolean {
  try {
    formatterFor(value);
    return true;
  } catch {
    return false;
  }
}
