"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { DayPicker, type DateRange, type Matcher } from "react-day-picker";
import { utcToDay, type Day, type Weekday } from "@/lib/time/days";
import { cn } from "./cn";

/** The calendar works with local dates and Chronicle with plain days. */
const toDate = (day: Day) => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
};
/** The calendar opens on the month of today when it gets none. */
const monthOf = (day: Day | undefined) => (day ? toDate(day) : undefined);
const toDay = (date: Date): Day =>
  utcToDay(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));

const button =
  "flex size-9 items-center justify-center rounded-lg pointer-coarse:size-11 text-soft transition-colors hover:bg-fill hover:text-ink disabled:opacity-35 aria-disabled:pointer-events-none aria-disabled:opacity-35";

const classNames = {
  root: "w-fit select-none",
  months: "relative",
  nav: "absolute inset-x-0 top-0 flex justify-between",
  button_previous: button,
  button_next: button,
  month_caption: "flex h-9 items-center justify-center text-sm font-semibold pointer-coarse:h-11",
  month_grid: "mt-2 border-collapse",
  weekday: "h-8 w-10 text-xs font-medium text-faint",
  day: "p-0 text-center text-sm",
  day_button:
    "mx-auto flex size-10 items-center justify-center rounded-lg font-medium transition-colors hover:bg-fill pointer-coarse:size-11",
  today: "[&>button]:font-bold [&>button]:text-accent",
  outside: "text-faint",
  disabled: "[&>button]:pointer-events-none [&>button]:opacity-35",
  selected:
    "[&>button]:bg-accent [&>button]:text-on-accent [&>button]:hover:bg-accent [&>button]:hover:text-on-accent",
  range_middle:
    "[&>button]:rounded-none [&>button]:bg-accent-soft! [&>button]:text-ink! [&>button]:hover:text-ink!",
  // A single day is the start and the end at once, and keeps its round corners.
  range_start: "range-start [&:not(.range-end)>button]:rounded-e-none",
  range_end: "range-end [&:not(.range-start)>button]:rounded-s-none",
};

type Shared = {
  weekStartsOn: Weekday;
  /** The last day that can be chosen. */
  max?: Day;
  min?: Day;
};

function common({ weekStartsOn, max, min }: Shared) {
  const disabled: Matcher[] = [];
  if (max) disabled.push({ after: toDate(max) });
  if (min) disabled.push({ before: toDate(min) });
  return {
    weekStartsOn,
    disabled,
    classNames,
    showOutsideDays: true,
    endMonth: max ? toDate(max) : undefined,
    startMonth: min ? toDate(min) : undefined,
    components: {
      Chevron: ({ orientation }: { orientation?: string }) =>
        orientation === "left" ? (
          <ChevronLeft aria-hidden className="size-4" />
        ) : (
          <ChevronRight aria-hidden className="size-4" />
        ),
    },
  };
}

type SingleProps = Shared & { value: Day | null; onChange: (day: Day) => void; className?: string };

export function Calendar({ value, onChange, className, ...shared }: SingleProps) {
  return (
    <DayPicker
      mode="single"
      required
      autoFocus
      selected={value ? toDate(value) : undefined}
      defaultMonth={monthOf(value ?? shared.max)}
      onSelect={(date) => date && onChange(toDay(date))}
      className={cn("p-1", className)}
      {...common(shared)}
    />
  );
}

export type DayRange = { from: Day; to: Day };

type RangeProps = Shared & { value: DayRange | null; onChange: (range: DayRange) => void };

/** The first click starts a new range, whatever was chosen before, and the second one ends it. */
export function RangeCalendar({ value, onChange, ...shared }: RangeProps) {
  const [first, setFirst] = useState<Day | null>(null);
  const selected: DateRange | undefined = value
    ? { from: toDate(value.from), to: toDate(value.to) }
    : undefined;
  return (
    <DayPicker
      mode="range"
      autoFocus
      selected={selected}
      defaultMonth={monthOf(value?.to ?? shared.max)}
      onSelect={(_, clicked) => {
        const day = toDay(clicked);
        if (first === null) onChange({ from: day, to: day });
        else onChange(first <= day ? { from: first, to: day } : { from: day, to: first });
        setFirst(first === null ? day : null);
      }}
      className="p-1"
      {...common(shared)}
    />
  );
}
