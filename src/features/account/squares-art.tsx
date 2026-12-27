import { cn } from "@/components/ui/cn";
import { randomFrom } from "./random";

/** Quiet weeks at the start, and many good days later. `progress` goes from 0 to 1. */
function levels(count: number, seed: number, progress: (index: number) => number): number[] {
  const random = randomFrom(seed);
  return Array.from({ length: count }, (_, index) => {
    const now = Math.min(1, Math.max(0, progress(index)));
    if (random() > 0.16 + now * 0.72) return 0;
    return Math.min(4, 1 + Math.floor(random() * (0.9 + now * 3.6)));
  });
}

const COLUMNS = 16;
const ROWS = 24;
const TALL = levels(COLUMNS * ROWS, 41, (index) => Math.floor(index / COLUMNS) / (ROWS - 1));

const GAP = "0.45vw";
/** As many whole rows as there is room for, because half a square is not a day. */
const WHOLE_ROWS = `calc(round(down, 100cqh + ${GAP}, (100cqw + ${GAP}) / ${COLUMNS}) - ${GAP})`;

/** For the side of a large screen. It grows from the bottom, and the rest is cut off at the top. */
export function SquaresArt({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("[container-type:size] flex flex-col justify-end", className)}>
      <div className="flex flex-col justify-end overflow-hidden" style={{ height: WHOLE_ROWS }}>
        <div
          className="grid shrink-0"
          style={{ gap: GAP, gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))` }}
        >
          {TALL.map((level, index) => (
            <span
              key={index}
              data-level={level}
              className="cell animate-appear rounded-[18%] transition-colors duration-500"
              style={{
                animationDelay: `${Math.floor(index / COLUMNS) * 38 + (index % COLUMNS) * 9}ms`,
                // Megumi can switch them off, or let them bloom. That goes through them like a wave.
                transitionDelay: `${(ROWS - Math.floor(index / COLUMNS)) * 45 + (index % COLUMNS) * 18}ms`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
