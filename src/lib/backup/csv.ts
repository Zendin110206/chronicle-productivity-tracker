import { categoryName, type Category } from "../categories";
import { kindOf } from "../sessions/history";
import { breakSeconds, productiveSeconds, type Session } from "../sessions/session";
import { formatClock, formatTime } from "../time/format";
import { dayAt } from "../time/zone";

const COLUMNS = [
  "Date",
  "Start",
  "End date",
  "End",
  "Category",
  "Productive time",
  "Hours",
  "Break",
  "Kind",
  "Note",
];

/**
 * Puts a value into quotes when it needs them. A note like "=SUM" or "-に" would
 * be read as a formula by Excel, so it gets an apostrophe in front.
 */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One line per session, oldest first, with clock times in the time zone of the account. */
export function toCsv(sessions: Session[], categories: Category[], timeZone: string): string {
  const lines = sessions
    .filter((session) => session.endedAt !== null || session.entryDate !== null)
    .map((session) => {
      const seconds = productiveSeconds(session, 0);
      const { startedAt, endedAt } = session;
      const timed = startedAt !== null && endedAt !== null;
      return [
        timed ? dayAt(startedAt, timeZone) : (session.entryDate ?? ""),
        timed ? formatTime(startedAt, timeZone) : "",
        timed ? dayAt(endedAt, timeZone) : "",
        timed ? formatTime(endedAt, timeZone) : "",
        categoryName(categories, session.categoryId),
        formatClock(seconds),
        (seconds / 3600).toFixed(2),
        timed ? formatClock(breakSeconds(session, 0)) : "",
        { tracked: "Tracked", manual: "Manual", adjusted: "Adjusted" }[kindOf(session)],
        session.note,
      ];
    })
    .sort((a, b) => (`${a[0]} ${a[1]}` < `${b[0]} ${b[1]}` ? -1 : 1));

  // The mark at the start tells Excel that this is UTF-8. Without it, Japanese
  // notes turn into random letters.
  return `\uFEFF${[COLUMNS, ...lines].map((line) => line.map(cell).join(",")).join("\r\n")}\r\n`;
}
