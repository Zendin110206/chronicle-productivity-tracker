"use client";

/*
 * The look and the measurements of this select come from the free TailAdmin
 * template (MIT licence, https://github.com/TailAdmin/free-nextjs-admin-dashboard).
 */
import { Select as Base } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { optionClass } from "./option";

export type SelectOption<Value> = {
  value: Value;
  label: string;
  /** A small mark in front of the label, for example the colour of a category. */
  mark?: ReactNode;
};

const looks = {
  outline:
    "border border-line-strong bg-surface text-ink hover:border-faint data-popup-open:border-accent data-popup-open:ring-3 data-popup-open:ring-accent/15",
  /** For the field with the stopwatch, which brings its own colours. */
  field: "bg-field-control text-field-ink hover:bg-field-control-strong",
};

/** The list has the same distances as the field, so the names stay exactly where they were. */
const sizes = {
  sm: { field: "h-9 gap-3 ps-3 pe-2.5 text-sm pointer-coarse:h-11", option: "ps-2" },
  md: { field: "h-10 gap-2.5 ps-3.5 pe-3 text-sm pointer-coarse:h-11", option: "ps-2.5" },
  lg: { field: "h-11 gap-2.5 ps-3.5 pe-3 text-base", option: "ps-2.5" },
};

/**
 * A closed select jumps to another option when somebody presses a letter. Here, letters
 * are shortcuts, and a silent change is worse than none.
 */
const isLetter = (key: string) => key.length === 1 && key !== " ";

type Props<Value> = {
  label: string;
  value: Value;
  onChange: (value: Value) => void;
  options: SelectOption<Value>[];
  look?: keyof typeof looks;
  size?: keyof typeof sizes;
  align?: "start" | "end";
  className?: string;
  id?: string;
  disabled?: boolean;
  /** Something below the options, for example a link. */
  footer?: ReactNode;
};

export function Select<Value extends string | number | null>({
  label,
  value,
  onChange,
  options,
  look = "outline",
  size = "md",
  align = "start",
  className,
  id,
  disabled,
  footer,
}: Props<Value>) {
  const selected = options.find((option) => option.value === value);
  return (
    <Base.Root
      items={options}
      value={value}
      onValueChange={(next) => onChange(next as Value)}
      disabled={disabled}
    >
      <Base.Trigger
        id={id}
        aria-label={label}
        onKeyDown={(event) => {
          if (isLetter(event.key)) event.preventBaseUIHandler();
        }}
        className={cn(
          "group flex min-w-0 items-center justify-between rounded-control font-medium transition-[background-color,border-color,box-shadow] select-none",
          "disabled:pointer-events-none disabled:opacity-50",
          looks[look],
          sizes[size].field,
          className,
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {selected?.mark}
          <Base.Value className="truncate">{selected?.label ?? ""}</Base.Value>
        </span>
        <Base.Icon className="flex shrink-0 optical">
          <ChevronDown
            aria-hidden
            className="size-4 opacity-70 transition-transform duration-200 group-data-popup-open:rotate-180"
          />
        </Base.Icon>
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner
          className="z-50 outline-none"
          sideOffset={6}
          align={align}
          alignItemWithTrigger={false}
          collisionPadding={12}
        >
          <Base.Popup
            onKeyDown={(event) => {
              // The list still has the focus for a moment while it fades out.
              if ("closed" in event.currentTarget.dataset && isLetter(event.key)) {
                event.preventBaseUIHandler();
              }
            }}
            className={cn(
              "flex max-h-(--available-height) max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) flex-col rounded-menu border border-line bg-surface p-1 text-ink shadow-pop outline-none",
              "transition-[opacity,scale] duration-120 data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0",
            )}
          >
            <Base.List className="max-h-80 overflow-y-auto overscroll-contain outline-none scroll-hint">
              {options.map((option) => (
                <Base.Item
                  key={String(option.value)}
                  value={option.value}
                  className={cn(optionClass, sizes[size].option)}
                >
                  {option.mark}
                  <Base.ItemText className="min-w-0 flex-1 truncate">{option.label}</Base.ItemText>
                  <span className="flex size-4 shrink-0 optical items-center justify-center text-accent">
                    <Base.ItemIndicator className="flex">
                      <Check aria-hidden className="size-4" />
                    </Base.ItemIndicator>
                  </span>
                </Base.Item>
              ))}
            </Base.List>
            {footer && <div className="mt-1 border-t border-line pt-1">{footer}</div>}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
