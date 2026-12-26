/** The same "random" numbers on every visit, so the pattern does not jump. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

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

/** For the side of a large screen. It grows from the bottom, and the rest is cut off at the top. */
export function SquaresArt() {
  return (
    <div
      aria-hidden
      className="grid gap-[0.45vw]"
      style={{ gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))` }}
    >
      {TALL.map((level, index) => (
        <span
          key={index}
          data-level={level}
          className="cell animate-appear rounded-[18%]"
          style={{
            animationDelay: `${Math.floor(index / COLUMNS) * 38 + (index % COLUMNS) * 9}ms`,
          }}
        />
      ))}
    </div>
  );
}

const WEEKS = 58;
const DAYS = 5;
/** How many of the last weeks get greener and greener. That is what a phone can show. */
const RISING = 20;
const WIDE = levels(
  WEEKS * DAYS,
  7,
  (index) => (Math.floor(index / DAYS) - (WEEKS - RISING)) / RISING,
);

/** For the top of a phone. The newest weeks are at the right edge, like in the year of activity. */
export function SquaresBand() {
  return (
    <div aria-hidden className="flex justify-end overflow-hidden">
      <div className="grid shrink-0 grid-flow-col grid-rows-5 gap-1">
        {WIDE.map((level, index) => (
          <span
            key={index}
            data-level={level}
            className="cell size-3.5 animate-appear"
            style={{ animationDelay: `${Math.floor(index / DAYS) * 12}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
