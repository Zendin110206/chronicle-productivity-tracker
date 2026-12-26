import type { Category } from "@/lib/categories";
import { workIntervals, type Session } from "@/lib/sessions/session";
import { addDays, type Day } from "@/lib/time/days";
import { formatDuration, formatTime } from "@/lib/time/format";
import { startOfDay } from "@/lib/time/zone";

type Props = { day: Day; sessions: Session[]; categories: Category[]; timeZone: string };

/**
 * The day from midnight to midnight. Every stretch of work lies where it really was,
 * in the colour of its category, and the breaks stay empty.
 */
export function DayTimeline({ day, sessions, categories, timeZone }: Props) {
  const from = startOfDay(day, timeZone);
  const to = startOfDay(addDays(day, 1), timeZone);
  const blocks = sessions.flatMap((session) =>
    workIntervals(session, 0)
      .map(([start, end]) => ({ session, start: Math.max(start, from), end: Math.min(end, to) }))
      .filter(({ start, end }) => end > start),
  );
  if (blocks.length === 0) return null;

  const percent = (length: number) => `${(length / (to - from)) * 100}%`;
  const untimed = sessions
    .filter((session) => session.startedAt === null)
    .reduce((sum, session) => sum + (session.fixedSeconds ?? 0), 0);

  return (
    // The rows next to it say the same in words.
    <div aria-hidden className="mt-3">
      <div className="relative h-3.5 overflow-hidden rounded-[4px] bg-fill">
        {["25%", "50%", "75%"].map((left) => (
          <span key={left} className="absolute inset-y-0 w-px bg-line-strong/60" style={{ left }} />
        ))}
        {blocks.map(({ session, start, end }) => {
          const category = categories.find((other) => other.id === session.categoryId);
          return (
            <span
              key={`${session.id}-${start}`}
              title={`${formatTime(start, timeZone)} to ${formatTime(end, timeZone)}, ${formatDuration((end - start) / 1000)}`}
              className="absolute inset-y-0 min-w-0.75 rounded-[2px] border-x border-page"
              style={{
                left: percent(start - from),
                width: percent(end - start),
                background: `var(--category-${category?.color ?? "none"})`,
              }}
            />
          );
        })}
      </div>
      <div className="mt-1 grid grid-cols-4 text-xs text-faint">
        <span>0</span>
        <span>6</span>
        <span>12</span>
        <span className="flex justify-between">
          18 <span>24</span>
        </span>
      </div>
      {untimed > 0 && (
        <p className="mt-1 text-xs text-faint">{formatDuration(untimed)} without a clock time</p>
      )}
    </div>
  );
}
