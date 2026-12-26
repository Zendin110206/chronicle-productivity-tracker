import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

type SectionProps = { id?: string; title: string; description: ReactNode; children: ReactNode };

/** A topic: what it is about on the left, and its settings on the right. */
export function Section({ id, title, description, children }: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id ?? title}-title`}
      className="grid scroll-mt-2 gap-x-14 gap-y-5 border-t border-line py-8 md:scroll-mt-17 md:grid-cols-[17rem_minmax(0,1fr)]"
    >
      <div>
        <h2 id={`${id ?? title}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-sm text-soft">{description}</p>
      </div>
      <div className="min-w-0 divide-y divide-line">{children}</div>
    </section>
  );
}

type RowProps = {
  label: string;
  hint?: ReactNode;
  children?: ReactNode;
  /** Puts the control below the text, for wide controls. */
  stacked?: boolean;
};

export function Row({ label, hint, children, stacked }: RowProps) {
  return (
    <div
      className={cn(
        "flex gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0",
        stacked ? "flex-col" : "flex-wrap items-center justify-between",
      )}
    >
      <div className={cn("min-w-0 flex-1", hint ? "basis-56" : "basis-32")}>
        <p className="font-medium">{label}</p>
        {hint && <p className="mt-0.5 text-sm text-soft">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
