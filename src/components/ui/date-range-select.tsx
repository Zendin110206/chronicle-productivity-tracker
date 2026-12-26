"use client";

import { CalendarDays, X } from "lucide-react";
import { useState } from "react";
import type { Day, Weekday } from "@/lib/time/days";
import { formatDay } from "@/lib/time/format";
import { Button, buttonClass } from "./button";
import { RangeCalendar, type DayRange } from "./calendar";
import { cn } from "./cn";
import { Popover } from "./popover";

/** "21 – 26 Dec 2026", as short as it can be without a doubt. */
export function formatRange({ from, to }: DayRange, { withYear = true } = {}): string {
  const style = withYear ? "date" : "dayMonth";
  if (from === to) return formatDay(from, style);
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return `${Number(from.slice(8))} – ${formatDay(to, style)}`;
  }
  if (from.slice(0, 4) === to.slice(0, 4)) {
    return `${formatDay(from, "dayMonth")} – ${formatDay(to, style)}`;
  }
  return `${formatDay(from, "date")} – ${formatDay(to, "date")}`;
}

type Props = {
  value: DayRange | null;
  onChange: (range: DayRange | null) => void;
  today: Day;
  weekStartsOn: Weekday;
  /** The text while no days are chosen. */
  placeholder: string;
  /** Hides the button that removes the choice. */
  required?: boolean;
  className?: string;
};

export function DateRangeSelect(props: Props) {
  const { value, onChange, today, weekStartsOn, placeholder, required, className } = props;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DayRange | null>(null);
  const chosen = draft ?? value;

  return (
    <span className={cn("relative inline-flex", className)}>
      <Popover
        label="Choose days"
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setDraft(null);
        }}
        trigger={
          <button
            type="button"
            className={buttonClass({
              size: "sm",
              className: cn(
                "w-full justify-start gap-2.5 px-3 font-medium data-popup-open:border-accent",
                value && !required && "pe-9 pointer-coarse:pe-11",
              ),
            })}
          >
            <CalendarDays aria-hidden className="text-faint" />
            <span className="truncate">{value ? formatRange(value) : placeholder}</span>
          </button>
        }
      >
        <RangeCalendar value={chosen} max={today} weekStartsOn={weekStartsOn} onChange={setDraft} />
        <div className="mt-1.5 flex items-center justify-between gap-3 border-t border-line px-1 pt-2.5">
          <span className="text-sm text-soft">
            {chosen ? formatRange(chosen) : "Choose the first day"}
          </span>
          <Button
            size="sm"
            variant="primary"
            disabled={!chosen}
            onClick={() => {
              onChange(chosen);
              setOpen(false);
              setDraft(null);
            }}
          >
            Show
          </Button>
        </div>
      </Popover>
      {value && !required && (
        <button
          type="button"
          aria-label="Remove the dates"
          onClick={() => onChange(null)}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-control text-faint hover:text-ink pointer-coarse:w-11"
        >
          <X aria-hidden className="size-4" />
        </button>
      )}
    </span>
  );
}
