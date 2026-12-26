"use client";

import { Switch as Base } from "@base-ui/react/switch";

type Props = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

export function Switch({ label, checked, onChange, disabled }: Props) {
  return (
    <Base.Root
      aria-label={label}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
      className="relative inline-flex h-6.5 w-11 shrink-0 cursor-pointer items-center rounded-full bg-line-strong p-0.75 transition-colors after:absolute after:-inset-2 data-checked:bg-accent data-disabled:cursor-default data-disabled:opacity-50"
    >
      <Base.Thumb className="size-5 rounded-full bg-white shadow-sm transition-transform duration-150 data-checked:translate-x-4.5 dark:data-checked:bg-on-accent" />
    </Base.Root>
  );
}
