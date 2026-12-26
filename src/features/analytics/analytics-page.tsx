"use client";

import { useState, type ReactNode } from "react";
import { CategoryMark } from "@/components/category-mark";
import { LoadingSquares } from "@/components/squares";
import { DateRangeSelect, formatRange } from "@/components/ui/date-range-select";
import { Select } from "@/components/ui/select";
import { useDaySessions } from "@/features/sessions/use-day-sessions";
import { FirstSession } from "@/features/shell/first-session";
import { Change, nextMilestone } from "@/features/today/figures";
import { CategoryFilterSelect } from "@/features/today/year-activity";
import { categoryName } from "@/lib/categories";
import {
  matchesCategory,
  totalsByDay,
  type CategoryFilter,
  type DayTotal,
  type LedgerRow,
} from "@/lib/stats/ledger";
import {
  bucketSizeFor,
  bucketsOf,
  periodFor,
  type Period,
  type PeriodKey,
  type Range,
} from "@/lib/stats/periods";
import { quartersOf } from "@/lib/stats/quarters";
import { streaksOf } from "@/lib/stats/streaks";
import { changeBetween, sharesOf, summarize, sumOf, weekdayAverages } from "@/lib/stats/summary";
import {
  addDays,
  addMonths,
  daysBetween,
  startOfMonth,
  startOfYear,
  weekdayOf,
  type Day,
  type Weekday,
} from "@/lib/time/days";
import {
  countOf,
  formatDay,
  formatDuration,
  formatLeft,
  formatMinutes,
  formatMonth,
  formatPastDay,
  weekdayName,
} from "@/lib/time/format";
import { minutesOfDay } from "@/lib/time/zone";
import { useChronicle } from "@/state/chronicle";
import { useLiveRows } from "@/state/figures";
import { useSecond, useToday } from "@/state/time";
import { BarList } from "./bar-list";
import { CumulativeChart } from "./cumulative-chart";
import { TimeBars, type TimeBar } from "./time-bars";

const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "last7", label: "Last 7 days" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Choose days" },
];

export function AnalyticsPage() {
  const { settings, categories } = useChronicle();
  const today = useToday(settings.time_zone);
  const rows = useLiveRows();
  const [key, setKey] = useState<PeriodKey>("week");
  const [custom, setCustom] = useState<Range>({ from: addDays(today, -13), to: today });
  const [filter, setFilter] = useState<CategoryFilter>({ type: "all" });

  const firstDay = rows.reduce<Day | null>(
    (first, row) => (first === null || row.day < first ? row.day : first),
    null,
  );
  const totals = totalsByDay(rows, filter);
  const period = periodFor(key, { today, weekStartsOn: settings.week_starts_on, firstDay }, custom);

  return (
    <div className="py-7 md:py-9">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <h1 className="me-auto text-2xl font-semibold tracking-tight">Analytics</h1>
        {/* Without any time, there is nothing to choose from. */}
        <div hidden={firstDay === null} className="grid w-full grid-cols-2 gap-2 md:flex md:w-auto">
          <Select
            label="Period"
            size="sm"
            value={key}
            onChange={setKey}
            options={PERIODS}
            className="w-full md:w-auto"
          />
          <CategoryFilterSelect
            value={filter}
            onChange={setFilter}
            className="w-full md:w-auto md:max-w-60"
          />
          {key === "custom" && (
            <DateRangeSelect
              required
              className="order-first max-md:col-span-2 md:order-none"
              value={custom}
              onChange={(range) => range && setCustom(range)}
              today={today}
              weekStartsOn={settings.week_starts_on}
              placeholder="Choose days"
            />
          )}
        </div>
      </div>

      {firstDay === null ? (
        <div className="mt-7">
          <FirstSession title="There is nothing to compare yet">
            After your first session, this page shows where your time goes.
          </FirstSession>
        </div>
      ) : (
        <>
          <Overview period={period} totals={totals} filter={filter} today={today} />
          <div className="grid gap-x-14 border-t border-line md:grid-cols-2">
            {filter.type === "all" && (
              <Section title="Where the time went">
                <Shares rows={rows} range={period.range} onChoose={setFilter} />
              </Section>
            )}
            <Section title="In numbers">
              <Numbers totals={totals} period={period} firstDay={firstDay} today={today} />
            </Section>
          </div>
          {daysBetween(period.range.from, period.range.to) >= 20 && (
            <div className="border-t border-line">
              <Section title="An average week">
                <Weekdays totals={totals} period={period} firstDay={firstDay} />
              </Section>
            </div>
          )}
          <Beginning
            totals={totals}
            firstDay={firstDay}
            today={today}
            subject={
              filter.type === "all"
                ? null
                : filter.type === "none"
                  ? "without a category"
                  : `for ${categoryName(categories, filter.id)}`
            }
          />
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-7">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

type Totals = Map<Day, DayTotal>;

type OverviewProps = { period: Period; totals: Totals; filter: CategoryFilter; today: Day };

/** The total of the period, the comparison, and one bar for every part of it. */
function Overview({ period, totals, filter, today }: OverviewProps) {
  const { settings } = useChronicle();
  const { range, previous } = period;
  const seconds = sumOf(totals, range);
  const before = previous ? sumOf(totals, previous) : 0;
  const change = changeBetween(seconds, before);
  const single = range.from === range.to;
  const earlier =
    previous &&
    formatRange(previous, { withYear: previous.from.slice(0, 4) !== range.to.slice(0, 4) });
  const size = bucketSizeFor(shownRange(period));
  const goal =
    filter.type === "all" && size === "day" && !single ? settings.daily_goal_minutes : null;

  return (
    <section aria-label="Total" className="pt-6 pb-7">
      <p className="text-soft">{formatRange(range)}</p>
      <p className="mt-0.5 text-3xl font-semibold tracking-tight">{formatDuration(seconds)}</p>
      <p className="mt-0.5 min-h-6 text-soft">
        {earlier &&
          (change === null ? (
            `No time on ${earlier} to compare with`
          ) : (
            <>
              <Change value={change} /> compared with {formatDuration(before)} on {earlier}
            </>
          ))}
      </p>
      <div className="mt-5">
        {single ? (
          <HourBars day={range.from} today={today} filter={filter} seconds={seconds} />
        ) : (
          <TimeBars
            title={`Productive time from ${formatRange(range)}`}
            bars={barsFor(period, totals, today, settings.week_starts_on)}
            names={COMPARED[period.key]}
            goalSeconds={goal === null ? null : goal * 60}
          />
        )}
      </div>
    </section>
  );
}

/** Only for periods of seven days, the bars of the week before stand next to the others. */
const COMPARED: Partial<Record<PeriodKey, { now: string; before: string }>> = {
  week: { now: "This week", before: "Last week" },
  last7: { now: "Last 7 days", before: "The 7 days before" },
};

/** A week, month, or year is drawn completely, so that the bars keep their place. */
function shownRange({ key, range }: Period): Range {
  switch (key) {
    case "week":
      return { from: range.from, to: addDays(range.from, 6) };
    case "month":
      return { from: range.from, to: addDays(addMonths(startOfMonth(range.from), 1), -1) };
    case "year":
      return { from: range.from, to: addDays(addMonths(startOfYear(range.from), 12), -1) };
    default:
      return range;
  }
}

function barsFor(period: Period, totals: Totals, today: Day, weekStartsOn: Weekday): TimeBar[] {
  const shown = shownRange(period);
  const size = bucketSizeFor(shown);
  const compares = COMPARED[period.key] !== undefined;
  const severalYears = shown.from.slice(0, 4) !== shown.to.slice(0, 4);
  return bucketsOf(shown, size, weekStartsOn).map(({ key, range }) => {
    const past = range.from <= today;
    const before = addDays(range.from, -7);
    return {
      key,
      label:
        size === "month"
          ? formatMonth(key, severalYears)
          : size === "week"
            ? formatDay(key, "dayMonth")
            : compares
              ? `${weekdayName(weekdayOf(key), "short")} ${Number(key.slice(8))}`
              : String(Number(key.slice(8))),
      name:
        size === "month"
          ? formatDay(key, "monthYear")
          : size === "week"
            ? formatRange(range)
            : formatDay(key),
      value: past ? sumOf(totals, range) : null,
      previous: compares
        ? { name: `on ${formatDay(before)}`, value: totals.get(before)?.seconds ?? 0 }
        : undefined,
      open: past && range.to >= today,
    };
  });
}

type HourProps = {
  day: Day;
  today: Day;
  filter: CategoryFilter;
  /** The total of the day, with everything that has no place on a clock. */
  seconds: number;
};

/** For a single day, the hours are more interesting than one bar. */
function HourBars({ day, today, filter, seconds }: HourProps) {
  const { running, settings } = useChronicle();
  const entries = useDaySessions(day);
  const second = useSecond(running !== null && day === today);
  const now = Math.floor(second / 60_000) * 60_000;
  if (entries === undefined) return <LoadingSquares label="Loading the hours" />;

  const sessions = [
    ...entries.map((entry) => entry.session),
    ...(running && day === today ? [running] : []),
  ].filter((session) => matchesCategory(session.categoryId, filter));
  const quarters = quartersOf(sessions, day, settings.time_zone, now);
  const onTheClock = quarters.reduce((sum, value) => sum + value, 0);
  const currentHour =
    day === today ? Math.floor(minutesOfDay(second, settings.time_zone) / 60) : 24;

  if (onTheClock === 0) {
    return seconds > 0 ? (
      <p className="text-soft">
        This time was added without a clock time, so there are no hours to show.
      </p>
    ) : null;
  }
  // Time typed by hand has no hours. The chart must not look as if something got lost.
  const missing = seconds - onTheClock;
  return (
    <>
      <TimeBars
        title={`Productive time per hour on ${formatDay(day, "long")}`}
        bars={Array.from({ length: 24 }, (_, hour) => ({
          key: String(hour),
          label: String(hour).padStart(2, "0"),
          name: `${formatMinutes(hour * 60)} to ${formatMinutes(((hour + 1) % 24) * 60)}`,
          value:
            hour > currentHour
              ? null
              : quarters.slice(hour * 4, hour * 4 + 4).reduce((sum, value) => sum + value, 0),
          open: hour === currentHour,
        }))}
      />
      {Math.abs(missing) >= 60 && (
        <p className="mt-2 text-sm text-faint">
          {missing > 0
            ? `${formatDuration(missing)} was typed by hand and is not in this chart.`
            : `The chart shows ${formatDuration(-missing)} more than the total, because a session was corrected by hand.`}
        </p>
      )}
    </>
  );
}

type SharesProps = {
  rows: LedgerRow[];
  range: Range;
  onChoose: (filter: CategoryFilter) => void;
};

function Shares({ rows, range, onChoose }: SharesProps) {
  const { categories } = useChronicle();
  const shares = sharesOf(rows, range);
  if (shares.length === 0) return <p className="text-soft">No time in this period.</p>;
  return (
    <BarList
      items={shares.map((share) => {
        const category = categories.find((other) => other.id === share.categoryId);
        return {
          key: share.categoryId ?? "none",
          name: (
            <>
              <CategoryMark category={category} />
              <span className="truncate group-hover:underline">
                {categoryName(categories, share.categoryId)}
              </span>
            </>
          ),
          value: formatDuration(share.seconds),
          detail: `${Math.round(share.fraction * 100)}%`,
          length: share.seconds / shares[0].seconds,
          color: `var(--category-${category?.color ?? "none"})`,
          onClick: () =>
            onChoose(
              share.categoryId === null ? { type: "none" } : { type: "one", id: share.categoryId },
            ),
        };
      })}
    />
  );
}

type PeriodProps = { totals: Totals; period: Period; firstDay: Day };

function Weekdays({ totals, period, firstDay }: PeriodProps) {
  const { settings } = useChronicle();
  const from = firstDay > period.range.from ? firstDay : period.range.from;
  const averages = weekdayAverages(totals, { from, to: period.range.to });
  const highest = Math.max(...averages, 1);
  return (
    <ol className="grid grid-cols-7 gap-1 md:gap-4">
      {Array.from({ length: 7 }, (_, index) => {
        const weekday = ((settings.week_starts_on + index) % 7) as Weekday;
        const average = averages[weekday];
        return (
          <li key={weekday} className="flex flex-col items-center text-center">
            <span className="flex h-32 w-full flex-col items-center justify-end border-b border-line-strong">
              <span className="mb-1.5 text-sm font-semibold max-md:text-xs">
                {formatDuration(average)}
              </span>
              <span
                aria-hidden
                className="w-6 rounded-t-[4px]"
                style={{
                  height: `${(average / highest) * 70}%`,
                  background: average === highest ? "var(--level-4)" : "var(--level-2)",
                }}
              />
            </span>
            <span className="mt-1.5 text-sm text-soft">
              <span className="max-md:hidden">{weekdayName(weekday)}</span>
              <span className="md:hidden">{weekdayName(weekday, "short")}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Numbers({ totals, period, firstDay, today }: PeriodProps & { today: Day }) {
  const { settings } = useChronicle();
  const summary = summarize(totals, period.range, {
    minimumSeconds: settings.streak_minimum_minutes * 60,
    firstDay,
  });
  const { longestSession, bestDay, bestWeekday } = summary;
  const several = summary.calendarDays > 1;
  return (
    <dl>
      {summary.sessions === 0 && summary.seconds > 0 ? (
        // Sessions belong to the day they started on, and this one started earlier.
        <Row name="Sessions">Part of one from the day before</Row>
      ) : (
        <>
          <Row name="Sessions">{summary.sessions.toLocaleString("en-US")}</Row>
          <Row name="Average session">{formatDuration(summary.perSession)}</Row>
          <Row
            name="Longest session"
            detail={longestSession && formatPastDay(longestSession.day, today)}
          >
            {formatDuration(longestSession?.seconds ?? 0)}
          </Row>
        </>
      )}
      {several && (
        <>
          <Row name="Active days">
            {summary.activeDays} of {summary.calendarDays}
          </Row>
          <Row name="Average per active day">{formatDuration(summary.perActiveDay)}</Row>
          <Row name="Average per day" detail="days off included">
            {formatDuration(summary.perCalendarDay)}
          </Row>
          <Row name="Best day" detail={bestDay && formatPastDay(bestDay.day, today)}>
            {formatDuration(bestDay?.seconds ?? 0)}
          </Row>
          {bestWeekday && summary.calendarDays > 13 && (
            <Row name="Best weekday" detail={`${formatDuration(bestWeekday.average)} on average`}>
              {weekdayName(bestWeekday.weekday)}
            </Row>
          )}
        </>
      )}
    </dl>
  );
}

type RowProps = { name: string; detail?: string | null; children: ReactNode };

function Row({ name, detail, children }: RowProps) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 first:border-t-0">
      <dt className="text-soft">{name}</dt>
      <dd className="text-end">
        {detail && <span className="me-3 text-sm text-faint">{detail}</span>}
        <span className="font-semibold">{children}</span>
      </dd>
    </div>
  );
}

type BeginningProps = { totals: Totals; firstDay: Day; today: Day; subject: string | null };

/** Not about a period, but about everything since the first day. */
function Beginning({ totals, firstDay, today, subject }: BeginningProps) {
  const { settings } = useChronicle();
  const lifetime = [...totals.values()].reduce((sum, total) => sum + total.seconds, 0);
  const streaks = streaksOf(totals, settings.streak_minimum_minutes * 60, today);
  const milestone = nextMilestone(lifetime);
  return (
    <section aria-labelledby="beginning" className="border-t border-line py-7">
      <h2 id="beginning" className="text-lg font-semibold">
        Since the beginning
      </h2>
      <div className="mt-3 mb-5 flex flex-wrap items-end gap-x-12 gap-y-4">
        <div>
          <p className="text-3xl font-semibold tracking-tight">{formatDuration(lifetime)}</p>
          <p className="text-soft">
            {subject ? `${subject}, ` : ""}since {formatDay(firstDay, "date")}
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <Fact name={`Until ${milestone.toLocaleString("en-US")} hours`}>
            {formatLeft(milestone * 3600 - lifetime)}
          </Fact>
          {settings.streak_enabled && (
            <>
              <Fact name="Current streak">{countOf(streaks.current, "day")}</Fact>
              <Fact name="Longest streak">{countOf(streaks.longest, "day")}</Fact>
            </>
          )}
        </dl>
      </div>
      <CumulativeChart
        totals={totals}
        from={firstDay}
        to={today}
        title={`All productive time added up, ${formatDuration(lifetime)} so far`}
      />
    </section>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm text-faint">{name}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}
