"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { levelOf } from "@/lib/stats/heatmap";
import { totalsByDay } from "@/lib/stats/ledger";
import { periodFor } from "@/lib/stats/periods";
import { consistencyThisMonth, isActiveDay, streaksOf } from "@/lib/stats/streaks";
import { changeBetween, sumOf } from "@/lib/stats/summary";
import { addDays, startOfWeek } from "@/lib/time/days";
import { countOf, formatChange, formatDay, formatDuration, formatLeft } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { useLiveRows } from "@/state/figures";
import { useToday } from "@/state/time";

/** The next round number of hours, so that there is always something ahead. */
export function nextMilestone(seconds: number): number {
  const steps = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000];
  const hours = seconds / 3600;
  return steps.find((step) => step > hours) ?? (Math.floor(hours / 500) + 1) * 500;
}

export function Figures() {
  const { settings } = useChronicle();
  const today = useToday(settings.time_zone);
  const totals = totalsByDay(useLiveRows());
  const context = { today, weekStartsOn: settings.week_starts_on, firstDay: null };
  const minimum = settings.streak_minimum_minutes * 60;

  const week = periodFor("week", context);
  const month = periodFor("month", context);
  const weekSeconds = sumOf(totals, week.range);
  const change = changeBetween(weekSeconds, week.previous ? sumOf(totals, week.previous) : 0);
  const consistency = consistencyThisMonth(totals, minimum, today);
  const streaks = streaksOf(totals, minimum, today);
  const lifetime = [...totals.values()].reduce((sum, total) => sum + total.seconds, 0);
  const milestone = nextMilestone(lifetime);
  const weeklyGoal = settings.weekly_goal_minutes;

  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-y-7 py-8 md:py-9",
        settings.streak_enabled ? "md:grid-cols-4" : "md:grid-cols-3",
      )}
    >
      <Figure label="This week" value={formatDuration(weekSeconds)}>
        {weeklyGoal !== null ? (
          weekSeconds >= weeklyGoal * 60 ? (
            `Goal of ${formatDuration(weeklyGoal * 60)} reached`
          ) : (
            `${formatLeft(weeklyGoal * 60 - weekSeconds)} left of ${formatDuration(weeklyGoal * 60)}`
          )
        ) : change === null ? (
          "Nothing to compare with yet"
        ) : (
          <>
            <Change value={change} /> compared with the same days last week
          </>
        )}
      </Figure>
      <Figure label="This month" value={formatDuration(sumOf(totals, month.range))}>
        {consistency.activeDays} of {countOf(consistency.days, "day")} active
      </Figure>
      {settings.streak_enabled && (
        <Figure
          label="Streak"
          value={countOf(streaks.current, "day")}
          aside={<WeekSquares totals={totals} today={today} minimum={minimum} />}
        >
          {streaks.current > 0 && !streaks.todayCounts
            ? `${formatDuration(minimum || 60)} today keeps it going`
            : streaks.longest === 0
              ? "Starts with your first active day"
              : `Longest was ${countOf(streaks.longest, "day")}`}
        </Figure>
      )}
      <Figure label="All time" value={formatDuration(lifetime)}>
        {formatLeft(milestone * 3600 - lifetime)} to go to {countOf(milestone, "hour")}
      </Figure>
    </dl>
  );
}

type FigureProps = { label: string; value: string; aside?: ReactNode; children: ReactNode };

function Figure({ label, value, aside, children }: FigureProps) {
  return (
    <div className="border-line px-0 even:border-s even:ps-5 md:border-s md:ps-6 md:first:border-s-0 md:first:ps-0">
      <dt className="text-sm text-soft">{label}</dt>
      <dd className="mt-0.5 flex flex-wrap items-center gap-x-3 pe-3">
        <span
          className={cn(
            "text-2xl font-semibold tracking-tight whitespace-nowrap",
            // After a thousand hours, two of these do not fit next to each other on a phone.
            value.length > 8 && "max-md:text-xl",
          )}
        >
          {value}
        </span>
        {aside && <span className="max-md:order-1 max-md:mt-2 max-md:basis-full">{aside}</span>}
        <span className="mt-0.5 basis-full text-sm text-faint">{children}</span>
      </dd>
    </div>
  );
}

export function Change({ value }: { value: number }) {
  return (
    <span className={cn("font-semibold", value > 0 ? "text-accent" : "text-soft")}>
      {formatChange(value)}
    </span>
  );
}

type WeekProps = {
  totals: ReturnType<typeof totalsByDay>;
  today: string;
  minimum: number;
};

/** The seven days of this week. Days that have not come yet are only an outline. */
function WeekSquares({ totals, today, minimum }: WeekProps) {
  const { settings } = useChronicle();
  const first = startOfWeek(today, settings.week_starts_on);
  return (
    <span className="flex gap-0.75" aria-hidden>
      {Array.from({ length: 7 }, (_, index) => {
        const day = addDays(first, index);
        const total = totals.get(day);
        const active = isActiveDay(total, minimum);
        return (
          <span
            key={day}
            title={`${formatDay(day)}, ${formatDuration(total?.seconds ?? 0)}`}
            data-level={active ? levelOf(total!.seconds, settings.heatmap_thresholds) : 0}
            className={cn(
              "cell size-2.5",
              day > today && "bg-transparent ring-1 ring-line ring-inset",
            )}
          />
        );
      })}
    </span>
  );
}
