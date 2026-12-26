"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { CategoryMark } from "@/components/category-mark";
import { cn } from "@/components/ui/cn";
import { Select, type SelectOption } from "@/components/ui/select";
import { NO_CATEGORY } from "@/lib/categories";
import { levelOf, rangeForYear, yearGrid, yearsSince, type Level } from "@/lib/stats/heatmap";
import { totalsByDay, type CategoryFilter } from "@/lib/stats/ledger";
import { addDays, type Day, type Weekday } from "@/lib/time/days";
import { formatDay, formatDuration, spokenDuration, weekdayName } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { useLiveRows } from "@/state/figures";
import { useToday } from "@/state/time";

const LEVELS: Level[] = [0, 1, 2, 3, 4];

export function CategoryFilterSelect(props: {
  value: CategoryFilter;
  onChange: (filter: CategoryFilter) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  const { categories } = useChronicle();
  const key = props.value.type === "one" ? props.value.id : props.value.type;
  const options: SelectOption<string>[] = [
    { value: "all", label: "All categories" },
    ...categories.map((category) => ({
      value: category.id,
      label: category.archived ? `${category.name} (archived)` : category.name,
      mark: <CategoryMark category={category} />,
    })),
    { value: "none", label: NO_CATEGORY, mark: <CategoryMark category={null} /> },
  ];
  return (
    <Select
      label="Filter by category"
      value={key}
      onChange={(next) =>
        props.onChange(
          next === "all" || next === "none" ? { type: next } : { type: "one", id: next },
        )
      }
      options={options}
      size={props.size ?? "sm"}
      align="end"
      className={props.className}
    />
  );
}

const ROLLING = "chronicle:activity-rolling";

/**
 * A year of days. The greener a square, the more time went into that day. On the first
 * of January it starts again, with 365 empty squares to fill.
 */
export function YearActivity() {
  const { settings } = useChronicle();
  const today = useToday(settings.time_zone);
  const rows = useLiveRows();
  const [filter, setFilter] = useState<CategoryFilter>({ type: "all" });
  const thisYear = Number(today.slice(0, 4));
  const [rolling, setRolling] = useState(() => window.localStorage.getItem(ROLLING) === "yes");
  const [earlier, setEarlier] = useState<number | null>(null);
  const year = earlier ?? (rolling ? "recent" : thisYear);

  const choose = (next: number | "recent") => {
    // An earlier year is only for a look back. The other two are remembered.
    const isEarlier = next !== "recent" && next !== thisYear;
    setEarlier(isEarlier ? next : null);
    if (isEarlier) return;
    setRolling(next === "recent");
    window.localStorage.setItem(ROLLING, next === "recent" ? "yes" : "no");
  };

  const firstDay = rows.reduce<Day | null>(
    (first, row) => (first === null || row.day < first ? row.day : first),
    null,
  );
  const range = rangeForYear(year, today);
  const totals = totalsByDay(rows, filter);
  const seconds = [...totals].reduce(
    (sum, [day, total]) => (day >= range.from && day <= range.to ? sum + total.seconds : sum),
    0,
  );

  return (
    <section aria-labelledby="activity" className="border-t border-line py-7">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="me-auto">
          <h2 id="activity" className="text-lg font-semibold">
            Activity
          </h2>
          <p className="text-sm text-faint">
            {formatDuration(seconds)} {year === "recent" ? "in the last 12 months" : `in ${year}`}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <CategoryFilterSelect
            value={filter}
            onChange={setFilter}
            className="max-sm:flex-1 sm:max-w-56"
          />
          <Select
            label="Year"
            size="sm"
            align="end"
            value={year}
            onChange={choose}
            options={[
              ...yearsSince(firstDay, today).map((value) => ({ value, label: String(value) })),
              { value: "recent" as const, label: "Last 12 months" },
            ]}
          />
        </div>
      </div>
      <YearSquares
        key={year}
        from={range.from}
        to={range.to}
        today={today}
        secondsOf={(day) => totals.get(day)?.seconds ?? 0}
      />
    </section>
  );
}

type SquaresProps = { from: Day; to: Day; today: Day; secondsOf: (day: Day) => number };
type Hover = { day: Day; left: number; top: number; touched: boolean };

function YearSquares({ from, to, today, secondsOf }: SquaresProps) {
  const router = useRouter();
  const { settings } = useChronicle();
  const scroller = useRef<HTMLDivElement>(null);
  const pointer = useRef("mouse");
  const [hover, setHover] = useState<Hover | null>(null);
  const [focused, setFocused] = useState<Day>(today >= from && today <= to ? today : to);
  const grid = yearGrid({ from, to }, settings.week_starts_on);
  const columns = grid.weeks.length;

  // On a phone the year is wider than the screen. Today is what matters, and in January
  // that is not the right end.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollLeft = element.scrollWidth;
    const cell = element.querySelector(`[data-day="${today}"]`);
    if (!cell) return;
    const beyond = element.getBoundingClientRect().right - cell.getBoundingClientRect().right;
    element.scrollLeft += 28 - beyond;
    // Only once. Later, people scroll where they want.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const show = (target: EventTarget) => {
    const cell = (target as HTMLElement).closest<HTMLElement>("[data-day]");
    const box = scroller.current?.parentElement?.getBoundingClientRect();
    if (!cell?.dataset.day || !box) return setHover(null);
    const rect = cell.getBoundingClientRect();
    const middle = rect.left + rect.width / 2 - box.left;
    setHover({
      day: cell.dataset.day,
      left: Math.min(Math.max(middle, 78), box.width - 78),
      top: rect.top - box.top,
      touched: pointer.current === "touch",
    });
  };

  const press = (day: Day, target: EventTarget) => {
    // A finger covers the square. So the first tap shows which day it is, and the second
    // one opens it.
    if (pointer.current === "touch" && hover?.day !== day) show(target);
    else router.push(`/history?day=${day}`);
  };

  // With a finger, nothing leaves the square. Touching anything else closes the label.
  useEffect(() => {
    if (!hover) return;
    const close = (event: Event) => {
      if (!scroller.current?.contains(event.target as Node)) setHover(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [hover]);

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowUp: -1,
      ArrowDown: 1,
      ArrowLeft: -7,
      ArrowRight: 7,
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const next = addDays(focused, step);
    if (next < from || next > to || next > today) return;
    setFocused(next);
    scroller.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
  };

  return (
    <div className="relative">
      <div
        ref={scroller}
        onScroll={() => setHover(null)}
        className="-mx-5 [scrollbar-width:none] overflow-x-auto px-5 py-1 md:-mx-1 md:px-1"
      >
        <div
          className="grid min-w-max gap-x-1 [--square:1rem] md:min-w-0 md:[--square:0.8125rem]"
          style={{ gridTemplateColumns: `2.1rem repeat(${columns}, minmax(var(--square), 1fr))` }}
        >
          {/* Hides month names that slide behind the weekday labels on a phone. */}
          <span className="sticky -left-5 z-1 col-start-1 row-start-1 -ms-5 bg-page md:hidden" />
          {grid.months.map(({ month, column }) => (
            <span
              key={month}
              className="row-start-1 h-5 text-xs whitespace-nowrap text-faint"
              style={{ gridColumn: `${column + 2} / span 3` }}
            >
              {formatDay(month, "month")}
            </span>
          ))}
          <WeekdayLabels />
          <div
            role="grid"
            aria-label="Productive time per day"
            className="row-start-2 grid grid-flow-col grid-rows-7 gap-1"
            style={{
              gridColumn: `2 / span ${columns}`,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
            onKeyDown={onKeyDown}
            onPointerOver={(event: PointerEvent) =>
              event.pointerType === "mouse" && show(event.target)
            }
            onPointerDown={(event: PointerEvent) => {
              pointer.current = event.pointerType;
            }}
            onPointerLeave={(event: PointerEvent) =>
              event.pointerType === "mouse" && setHover(null)
            }
            onFocus={(event) => event.target.matches(":focus-visible") && show(event.target)}
            onBlur={() => setHover(null)}
          >
            {grid.weeks.map((week, column) => (
              <div key={column} role="row" className="contents">
                {week.map((day, row) =>
                  day === null || day > today ? (
                    <span
                      key={row}
                      role="gridcell"
                      className={cn(
                        "aspect-square",
                        day && "cell bg-transparent ring-1 ring-line ring-inset",
                      )}
                    />
                  ) : (
                    <button
                      key={day}
                      type="button"
                      role="gridcell"
                      data-day={day}
                      data-level={levelOf(secondsOf(day), settings.heatmap_thresholds)}
                      tabIndex={day === focused ? 0 : -1}
                      aria-label={`${formatDay(day, "long")}, ${spokenDuration(secondsOf(day))}`}
                      onClick={(event) => press(day, event.currentTarget)}
                      className={cn(
                        "cell hover:ring-2 hover:ring-ink/45",
                        day === today && "ring-1 ring-ink/60 ring-offset-1 ring-offset-page",
                      )}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <Legend />
      {hover && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2.5 py-1.5 text-center text-xs whitespace-nowrap text-page"
          style={{ left: hover.left, top: hover.top - 7 }}
        >
          <span className="block text-sm font-semibold">
            {formatDuration(secondsOf(hover.day))}
          </span>
          {formatDay(hover.day)}
          {hover.touched && <span className="block opacity-75">Tap again to open</span>}
        </div>
      )}
    </div>
  );
}

function WeekdayLabels() {
  const { settings } = useChronicle();
  return (
    <div
      aria-hidden
      // The labels stay in place while the year is scrolled on a phone.
      className="sticky -left-5 z-1 col-start-1 row-start-2 -ms-5 grid grid-rows-7 gap-1 bg-page ps-5 text-xs text-faint md:static md:ms-0 md:ps-0"
    >
      {Array.from({ length: 7 }, (_, row) => {
        const weekday = ((settings.week_starts_on + row) % 7) as Weekday;
        return (
          <span key={row} className="flex items-center pe-1 leading-none">
            {[1, 3, 5].includes(weekday) && weekdayName(weekday, "short")}
          </span>
        );
      })}
    </div>
  );
}

/** Explains the colours with the limits that are really in use. */
function Legend() {
  const { settings } = useChronicle();
  const [low, middle, high] = settings.heatmap_thresholds.map((minutes) =>
    formatDuration(minutes * 60),
  );
  const meaning = [
    "Nothing",
    `Less than ${low}`,
    `${low} to ${middle}`,
    `${middle} to ${high}`,
    `${high} or more`,
  ];
  return (
    <div className="mt-3 flex items-center justify-end gap-1 text-xs text-faint">
      <span className="me-1">Less</span>
      {LEVELS.map((level) => (
        <span key={level} data-level={level} title={meaning[level]} className="cell size-3.25" />
      ))}
      <span className="ms-1">More</span>
    </div>
  );
}
