import { cn } from "@/components/ui/cn";
import type { Session } from "@/lib/sessions/session";
import { quarterLevel, quartersOf } from "@/lib/stats/quarters";
import type { Day } from "@/lib/time/days";
import { formatDuration, formatMinutes } from "@/lib/time/format";
import { minutesOfDay } from "@/lib/time/zone";

type Props = {
  day: Day;
  sessions: Session[];
  timeZone: string;
  now: number;
  /** Lets the square of this moment breathe while the timer counts. */
  live?: boolean;
  /** A session that was just finished. Its squares fill up once more, one after another. */
  fresh?: Session;
};

/**
 * A whole day at a glance: one column per hour and one square per fifteen minutes.
 * It shows when somebody worked, and that Chronicle really wrote it down.
 */
export function DaySquares({ day, sessions, timeZone, now, live, fresh }: Props) {
  const quarters = quartersOf(sessions, day, timeZone, now);
  const current = live ? Math.floor(minutesOfDay(now, timeZone) / 15) : -1;
  const total = quarters.reduce((sum, seconds) => sum + seconds, 0);
  const filling = fresh
    ? quartersOf([fresh], day, timeZone, now).flatMap((seconds, index) =>
        seconds > 0 ? [index] : [],
      )
    : [];

  return (
    <div role="img" aria-label={`${formatDuration(total)} on the clock today`}>
      <div className="grid grid-flow-col grid-cols-24 grid-rows-4 gap-0.75">
        {quarters.map((seconds, index) => {
          const place = filling.indexOf(index);
          return (
            <span
              key={index}
              data-level={quarterLevel(seconds)}
              title={`${formatMinutes(index * 15)} to ${formatMinutes(((index + 1) * 15) % 1440)}, ${formatDuration(seconds)}`}
              className={cn(
                "cell",
                index === current && "animate-breathe",
                place >= 0 && "animate-appear",
              )}
              style={place >= 0 ? { animationDelay: `${place * 70}ms` } : undefined}
            />
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-4 text-xs text-field-soft">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
      </div>
    </div>
  );
}
