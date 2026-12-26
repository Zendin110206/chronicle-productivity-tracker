import { workIntervals, type Session } from "../sessions/session";
import type { Day } from "../time/days";
import { instantOf } from "../time/zone";
import type { Level } from "./heatmap";

export const QUARTERS_PER_DAY = 96;

/**
 * How many seconds of work fall into each quarter of an hour of a day, from
 * midnight to midnight. Time that was typed without a clock time is not in here,
 * because nobody knows where it belongs.
 */
export function quartersOf(sessions: Session[], day: Day, timeZone: string, now: number): number[] {
  const starts = Array.from({ length: QUARTERS_PER_DAY + 1 }, (_, index) =>
    instantOf(day, index * 15, timeZone),
  );
  const seconds = Array<number>(QUARTERS_PER_DAY).fill(0);
  for (const session of sessions) {
    if (session.deletedAt !== null) continue;
    for (const [from, to] of workIntervals(session, now)) {
      if (to <= starts[0] || from >= starts[QUARTERS_PER_DAY]) continue;
      for (let index = 0; index < QUARTERS_PER_DAY; index += 1) {
        const overlap = Math.min(to, starts[index + 1]) - Math.max(from, starts[index]);
        if (overlap > 0) seconds[index] += overlap / 1000;
      }
    }
  }
  return seconds;
}

/** The darkest square is a quarter of an hour that was used almost completely. */
export function quarterLevel(seconds: number): Level {
  if (seconds <= 0) return 0;
  if (seconds < 4 * 60) return 1;
  if (seconds < 8 * 60) return 2;
  return seconds < 12 * 60 ? 3 : 4;
}
