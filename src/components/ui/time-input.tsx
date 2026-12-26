"use client";

import { useState } from "react";
import { formatMinutes, parseTime } from "@/lib/time/format";
import { Input } from "./field";

type Props = {
  id?: string;
  /** Minutes since midnight, or null while the text is not a time. */
  value: number | null;
  onChange: (minutes: number | null) => void;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** Takes "830", "8.30", or "8:30 pm", and turns it into 08:30 or 20:30 afterwards. */
export function TimeInput({ value, onChange, ...control }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      {...control}
      inputMode="numeric"
      autoComplete="off"
      placeholder="08:30"
      value={draft ?? (value === null ? "" : formatMinutes(value))}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        setDraft(event.currentTarget.value);
        onChange(parseTime(event.currentTarget.value));
      }}
      onBlur={() => value !== null && setDraft(null)}
    />
  );
}
