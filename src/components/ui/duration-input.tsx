"use client";

import { useState } from "react";
import { Input } from "./field";

type Props = {
  id?: string;
  /** In minutes. Null while both boxes are empty. */
  value: number | null;
  onChange: (minutes: number | null) => void;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

const digits = (text: string) => text.replace(/\D/g, "").slice(0, 4);
/** One point or comma is fine, because many people think of 1.5 hours. */
const decimal = (text: string) =>
  text
    .replace(/[^\d.,]/g, "")
    .replace(/^(\d*[.,]?\d*).*$/, "$1")
    .slice(0, 5);

function minutesOf(hours: string, minutes: string): number | null {
  if (hours === "" && minutes === "") return null;
  return Math.round(Number(hours.replace(",", ".") || 0) * 60) + Number(minutes);
}

const textsOf = (value: number | null) =>
  value === null
    ? { hours: "", minutes: "" }
    : { hours: String(Math.floor(value / 60)), minutes: String(value % 60) };

/** Two small boxes: hours and minutes. Afterwards, 1.5 hours or 90 minutes become 1h 30m. */
export function DurationInput({ id, value, onChange, ...control }: Props) {
  const [texts, setTexts] = useState(() => textsOf(value));

  const update = (change: Partial<typeof texts>) => {
    const next = { ...texts, ...change };
    setTexts(next);
    onChange(minutesOf(next.hours, next.minutes));
  };
  const tidy = () => setTexts(textsOf(minutesOf(texts.hours, texts.minutes)));

  return (
    <div className="flex items-center gap-2">
      <Box
        id={id}
        label="Hours"
        unit="h"
        inputMode="decimal"
        value={texts.hours}
        onChange={(text) => update({ hours: decimal(text) })}
        onBlur={tidy}
        {...control}
      />
      <Box
        label="Minutes"
        unit="m"
        inputMode="numeric"
        value={texts.minutes}
        onChange={(text) => update({ minutes: digits(text) })}
        onBlur={tidy}
        {...control}
      />
    </div>
  );
}

type BoxProps = {
  id?: string;
  label: string;
  unit: string;
  inputMode: "numeric" | "decimal";
  value: string;
  onChange: (text: string) => void;
  onBlur: () => void;
};

function Box({ label, unit, value, onChange, ...control }: BoxProps) {
  return (
    <div className="relative w-24">
      <Input
        {...control}
        aria-label={label}
        autoComplete="off"
        placeholder="0"
        value={value}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onChange(event.currentTarget.value)}
        className="pe-9"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-faint"
      >
        {unit}
      </span>
    </div>
  );
}
