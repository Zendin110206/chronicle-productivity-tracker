import type { HistoryDay, HistoryFilter, SessionKind } from "../api";
import { matchesCategory, type LedgerChange } from "../stats/ledger";
import type { Day } from "../time/days";
import { isActive, secondsByDay, type Session } from "./session";

export function kindOf(session: Session): SessionKind {
  if (session.source === "manual") return "manual";
  return session.adjusted ? "adjusted" : "tracked";
}

/** The same rules as in get_history() in the database. */
export function matchesFilter(
  session: Session,
  day: Day,
  filter: HistoryFilter,
  categoryName: string,
): boolean {
  if (filter.from && day < filter.from) return false;
  if (filter.to && day > filter.to) return false;
  if (filter.kind && kindOf(session) !== filter.kind) return false;
  if (!matchesCategory(session.categoryId, filter.category)) return false;
  const search = filter.search.trim().toLowerCase();
  return `${session.note}\n${session.categoryId ? categoryName : ""}`
    .toLowerCase()
    .includes(search);
}

/**
 * Puts changes from this device on top of a part of the history that was loaded
 * earlier. Without this, a session would disappear between Finish and the answer
 * of the server.
 */
export function withHistoryChanges(
  days: HistoryDay[],
  changes: LedgerChange[],
  options: { timeZone: string; now: number; accepts: (session: Session, day: Day) => boolean },
): HistoryDay[] {
  if (changes.length === 0) return days;
  const changed = new Set(changes.map((change) => change.after.id));
  const byDay = new Map(
    days.map((day) => [day.day, day.entries.filter((entry) => !changed.has(entry.session.id))]),
  );
  for (const { after } of changes) {
    if (after.deletedAt !== null || isActive(after)) continue;
    const parts = [...secondsByDay(after, options.timeZone, options.now)];
    parts.forEach(([day, seconds], index) => {
      if ((index > 0 && seconds === 0) || !options.accepts(after, day)) return;
      byDay.set(day, [...(byDay.get(day) ?? []), { seconds, session: after }]);
    });
  }
  return [...byDay]
    .filter(([, entries]) => entries.length > 0)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, entries]) => ({
      day,
      seconds: entries.reduce((sum, entry) => sum + entry.seconds, 0),
      entries: entries.sort((a, b) => (b.session.startedAt ?? 0) - (a.session.startedAt ?? 0)),
    }));
}
