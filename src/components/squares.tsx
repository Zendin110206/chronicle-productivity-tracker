import { cn } from "@/components/ui/cn";

const PLACES = Array.from({ length: 24 }, (_, index) => index);

/** Pale squares in the shape of a day, while something is still on its way. */
export function LoadingSquares({ label, rows = 1 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="flex animate-breathe flex-col gap-7 py-3">
      {PLACES.slice(0, rows).map((row) => (
        <div key={row} aria-hidden className="flex max-w-sm gap-0.75">
          {PLACES.map((place) => (
            <span key={place} className="cell flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

type WeekProps = {
  /** The names of the days, in the order of the calendar. */
  days: { name: string; today: boolean }[];
};

/** A week that is still empty, with a place for today. */
export function EmptyWeek({ days }: WeekProps) {
  return (
    <ol aria-hidden className="flex gap-1.5">
      {days.map(({ name, today }) => (
        <li key={name} className="flex w-9 flex-col items-center gap-1.5 text-xs text-faint">
          <span
            className={cn(
              "cell w-full rounded-[7px] bg-transparent ring-inset",
              today ? "bg-accent-soft ring-2 ring-accent" : "ring-1 ring-line-strong",
            )}
          />
          <span className={cn(today && "font-semibold text-ink")}>{name}</span>
        </li>
      ))}
    </ol>
  );
}
