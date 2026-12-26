"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "./cn";

export const inputClass = cn(
  "h-11 w-full min-w-0 rounded-control border border-line-strong bg-surface px-3.5 text-base text-ink transition-[border-color,box-shadow] outline-none",
  "placeholder:text-faint hover:border-faint focus:border-accent focus:ring-3 focus:ring-accent/15",
  "aria-invalid:border-danger aria-invalid:focus:ring-danger/15",
  "disabled:pointer-events-none disabled:bg-fill disabled:opacity-60",
);

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "h-auto min-h-20 py-2.5", className)} {...props} />;
}

type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  /** Gets the ids that connect the control with its label, hint, and error. */
  children: (control: {
    id: string;
    "aria-describedby": string | undefined;
    "aria-invalid": boolean | undefined;
  }) => ReactNode;
};

/** A label, a control, and the text below it: the hint, or what is wrong. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        "aria-describedby": note ? `${id}-note` : undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {note && (
        <p
          id={`${id}-note`}
          role={error ? "alert" : undefined}
          className={cn("text-sm", error ? "text-danger" : "text-faint")}
        >
          {note}
        </p>
      )}
    </div>
  );
}
