"use client";

import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { cn } from "./cn";

type Props<Value extends string> = {
  label: string;
  value: Value;
  onChange: (value: Value) => void;
  options: { value: Value; label: string }[];
  className?: string;
};

/** A few choices next to each other, for when all of them should stay visible. */
export function Segmented<Value extends string>(props: Props<Value>) {
  return (
    <ToggleGroup
      aria-label={props.label}
      value={[props.value]}
      onValueChange={(next) => {
        const [value] = next as Value[];
        // Pressing the active choice again would clear it, and one must stay active.
        if (value) props.onChange(value);
      }}
      className={cn("flex rounded-control bg-fill p-1 pointer-coarse:p-0.5", props.className)}
    >
      {props.options.map((option) => (
        <Toggle
          key={option.value}
          value={option.value}
          className="h-8 flex-1 rounded-[7px] px-3 text-sm font-medium whitespace-nowrap text-soft transition-colors hover:text-ink data-pressed:bg-surface data-pressed:text-ink data-pressed:shadow-sm dark:data-pressed:bg-fill-strong pointer-coarse:h-10"
        >
          {option.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
