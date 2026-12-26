import {
  addDays,
  addMonths,
  daysBetween,
  startOfMonth,
  startOfWeek,
  startOfYear,
  type Day,
  type Weekday,
} from "../time/days";

/** From one day to another, both included. */
export type Range = { from: Day; to: Day };

export type PeriodKey = "today" | "last7" | "week" | "month" | "year" | "all" | "custom";

export type Period = {
  key: PeriodKey;
  range: Range;
  /** The days to compare with. Null when a comparison makes no sense. */
  previous: Range | null;
};

type Context = {
  today: Day;
  weekStartsOn: Weekday;
  /** The first day with any time on it. Null when nothing was recorded yet. */
  firstDay: Day | null;
};

/**
 * Works out the days of a period and the days to compare it with.
 *
 * A period that is still going on is never compared with a complete one. On a
 * Wednesday, this week is compared with Monday to Wednesday of last week.
 */
export function periodFor(key: PeriodKey, context: Context, custom?: Range): Period {
  const { today, weekStartsOn, firstDay } = context;
  switch (key) {
    case "today":
      return { key, range: { from: today, to: today }, previous: shift(today, today, 1) };
    case "last7":
      return {
        key,
        range: { from: addDays(today, -6), to: today },
        previous: shift(addDays(today, -6), today, 7),
      };
    case "week": {
      const from = startOfWeek(today, weekStartsOn);
      return { key, range: { from, to: today }, previous: shift(from, today, 7) };
    }
    case "month":
      return {
        key,
        range: { from: startOfMonth(today), to: today },
        previous: { from: addMonths(startOfMonth(today), -1), to: addMonths(today, -1) },
      };
    case "year":
      return {
        key,
        range: { from: startOfYear(today), to: today },
        previous: { from: addMonths(startOfYear(today), -12), to: addMonths(today, -12) },
      };
    case "all":
      return { key, range: { from: firstDay ?? today, to: today }, previous: null };
    case "custom": {
      const range = custom ?? { from: today, to: today };
      return {
        key,
        range,
        previous: shift(range.from, range.to, daysBetween(range.from, range.to) + 1),
      };
    }
  }
}

function shift(from: Day, to: Day, days: number): Range {
  return { from: addDays(from, -days), to: addDays(to, -days) };
}

export type BucketSize = "day" | "week" | "month";

export type Bucket = { key: Day; range: Range };

/** Days for short ranges, weeks for some months, and months for anything longer. */
export function bucketSizeFor(range: Range): BucketSize {
  const days = daysBetween(range.from, range.to) + 1;
  if (days <= 35) return "day";
  return days <= 190 ? "week" : "month";
}

/** Cuts a range into days, weeks, or months. The first and last one may be shorter. */
export function bucketsOf(range: Range, size: BucketSize, weekStartsOn: Weekday): Bucket[] {
  const buckets: Bucket[] = [];
  let from = range.from;
  while (from <= range.to) {
    const next =
      size === "day"
        ? addDays(from, 1)
        : size === "week"
          ? addDays(startOfWeek(from, weekStartsOn), 7)
          : addMonths(startOfMonth(from), 1);
    const to = addDays(next, -1);
    buckets.push({ key: from, range: { from, to: to < range.to ? to : range.to } });
    from = next;
  }
  return buckets;
}
