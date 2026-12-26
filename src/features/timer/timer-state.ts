import { isPaused, type Session } from "@/lib/sessions/session";
import type { Finished } from "@/state/chronicle";

/** What the colour of the field says. */
export type TimerState = "idle" | "running" | "paused";

/** A finished session stays green for a moment, before the field gets quiet again. */
export function timerState(running: Session | null, finished: Finished | null = null): TimerState {
  if (!running) return finished ? "running" : "idle";
  return isPaused(running) ? "paused" : "running";
}
