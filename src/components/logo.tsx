import { cn } from "@/components/ui/cn";

/** Nine days, some better than others. The same squares as in the year of activity. */
const LEVELS = [1, 2, 4, 0, 3, 4, 1, 3, 2];

export function LogoMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-5.5 grid-cols-3 gap-0.5", className)}>
      {LEVELS.map((level, index) => (
        <span key={index} data-level={level} className="cell rounded-[1.5px]" />
      ))}
    </span>
  );
}

type Props = {
  className?: string;
  /** Leaves out the name on a phone, when something more important needs the room. */
  short?: boolean;
};

export function Logo({ className, short }: Props) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-lg font-bold", className)}>
      <LogoMark className="optical" />
      <span className={cn(short && "max-sm:hidden")}>Chronicle</span>
    </span>
  );
}
