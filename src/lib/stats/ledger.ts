import { isActive, secondsByDay, type Session } from "../sessions/session";
import type { Day } from "../time/days";

/**
 * The productive time of one day in one category. The database sends one row for
 * every such pair, and every number in the app is computed from these rows.
 */
export type LedgerRow = {
  day: Day;
  categoryId: string | null;
  seconds: number;
  /** Sessions that started on this day. */
  sessions: number;
  /** The longest of those sessions, in seconds. */
  longest: number;
};

/** What to look at: every category, one category, or only time without a category. */
export type CategoryFilter = { type: "all" } | { type: "none" } | { type: "one"; id: string };

export const ALL_CATEGORIES: CategoryFilter = { type: "all" };

export function matchesCategory(categoryId: string | null, filter: CategoryFilter): boolean {
  if (filter.type === "all") return true;
  return filter.type === "none" ? categoryId === null : categoryId === filter.id;
}

export type DayTotal = Pick<LedgerRow, "seconds" | "sessions" | "longest">;

export function totalsByDay(
  rows: LedgerRow[],
  filter: CategoryFilter = ALL_CATEGORIES,
): Map<Day, DayTotal> {
  const totals = new Map<Day, DayTotal>();
  for (const row of rows) {
    if (!matchesCategory(row.categoryId, filter)) continue;
    const total = totals.get(row.day);
    if (total) {
      total.seconds += row.seconds;
      total.sessions += row.sessions;
      total.longest = Math.max(total.longest, row.longest);
    } else {
      totals.set(row.day, { seconds: row.seconds, sessions: row.sessions, longest: row.longest });
    }
  }
  return totals;
}

/** Turns one session into ledger rows, the same way the database does it. */
export function rowsOf(session: Session, timeZone: string, now: number): LedgerRow[] {
  if (session.deletedAt !== null) return [];
  const days = [...secondsByDay(session, timeZone, now)];
  const total = days.reduce((sum, [, seconds]) => sum + seconds, 0);
  return days.map(([day, seconds], index) => ({
    day,
    categoryId: session.categoryId,
    seconds,
    sessions: index === 0 ? 1 : 0,
    longest: index === 0 ? total : 0,
  }));
}

/** A change that the rows from the database do not contain yet. */
export type LedgerChange = { before: Session | null; after: Session };

/**
 * Puts changes from this device on top of the rows from the database, for example
 * sessions that still wait for a connection. The old version is taken out first,
 * so an edited session is never counted twice. A session that is still running is
 * not part of the rows, neither before nor after.
 */
export function withChanges(
  rows: LedgerRow[],
  changes: LedgerChange[],
  timeZone: string,
  now: number,
): LedgerRow[] {
  if (changes.length === 0) return rows;
  const result = [...rows];
  for (const { before, after } of changes) {
    if (before && !isActive(before)) {
      for (const row of rowsOf(before, timeZone, now)) {
        result.push({ ...row, seconds: -row.seconds, sessions: -row.sessions, longest: 0 });
      }
    }
    if (!isActive(after)) result.push(...rowsOf(after, timeZone, now));
  }
  return result;
}
