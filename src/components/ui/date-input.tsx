"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";
import type { Day, Weekday } from "@/lib/time/days";
import { formatDay } from "@/lib/time/format";
import { Calendar } from "./calendar";
import { cn } from "./cn";
import { inputClass } from "./field";
import { Popover } from "./popover";

type Props = {
  id?: string;
  value: Day;
  onChange: (day: Day) => void;
  today: Day;
  weekStartsOn: Weekday;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

export function DateInput({ value, onChange, today, weekStartsOn, ...control }: Props) {
  const [open, setOpen] = useState(false);
  const text = value === today ? "Today" : formatDay(value, "date");
  return (
    <Popover
      label="Choose a day"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button
          type="button"
          {...control}
          aria-label={`Day, ${text}`}
          className={cn(inputClass, "flex items-center justify-between gap-2 text-start")}
        >
          <span className="truncate">{text}</span>
          <CalendarDays aria-hidden className="size-4 shrink-0 optical text-faint" />
        </button>
      }
    >
      <Calendar
        value={value}
        max={today}
        weekStartsOn={weekStartsOn}
        onChange={(day) => {
          onChange(day);
          setOpen(false);
        }}
      />
    </Popover>
  );
}
