"use client";

import { SessionRow } from "@/features/sessions/session-row";
import type { HistoryDay as Day } from "@/lib/api";
import { formatDay, formatDuration } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { DayTimeline } from "./day-timeline";

type Props = { day: Day; today: string };

/** One day: its date, its total, the hours that were used, and the sessions. */
export function HistoryDay({ day, today }: Props) {
  const { categories, settings } = useChronicle();
  const year = day.day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.day.slice(0, 4)}`;
  return (
    <section
      aria-label={formatDay(day.day, "long")}
      className="grid gap-x-12 border-t border-line py-6 md:grid-cols-[15rem_minmax(0,1fr)]"
    >
      <div className="md:sticky md:top-23 md:self-start">
        <div className="flex items-baseline justify-between gap-4 md:block">
          <h2 className="font-medium text-soft">
            {day.day === today ? "Today" : `${formatDay(day.day, "long")}${year}`}
          </h2>
          <p className="text-xl font-semibold tracking-tight md:mt-0.5">
            {formatDuration(day.seconds)}
          </p>
        </div>
        <DayTimeline
          day={day.day}
          sessions={day.entries.map((entry) => entry.session)}
          categories={categories}
          timeZone={settings.time_zone}
        />
      </div>
      <ul className="mt-2 md:mt-0 md:[&>li:first-child]:pt-0">
        {day.entries.map((entry) => (
          <SessionRow key={entry.session.id} entry={entry} day={day.day} />
        ))}
      </ul>
    </section>
  );
}
