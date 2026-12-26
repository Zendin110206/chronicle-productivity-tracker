"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { cn } from "@/components/ui/cn";

type Props = {
  value: string;
  onChange: (note: string) => void;
  /** How long to wait after the last letter before the note is handed over. */
  delay: number;
  className?: string;
};

/**
 * The note keeps what is typed here, and hands it over after a short pause. It does not
 * wait until somebody leaves the box, because the browser could be closed before that.
 */
export function NoteInput({ value, onChange, delay, className }: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  const handOver = useEffectEvent(() => {
    if (draft !== null && draft.trim() !== value) onChange(draft.trim());
  });
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => handOver(), delay);
    return () => clearTimeout(timer);
  }, [draft, delay]);

  return (
    <input
      aria-label="Note"
      placeholder="Add a note"
      maxLength={2000}
      autoComplete="off"
      enterKeyHint="done"
      value={draft ?? value}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => {
        if (draft !== null && draft.trim() !== value) onChange(draft.trim());
        setDraft(null);
      }}
      onKeyDown={(event) => {
        // While a Japanese word is being composed, Enter belongs to the keyboard.
        if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
      }}
      className={cn(
        "h-11 min-w-0 rounded-control bg-field-control px-3.5 text-base text-field-ink transition-colors placeholder:text-field-soft hover:bg-field-control-strong focus:bg-field-control-strong",
        className,
      )}
    />
  );
}
