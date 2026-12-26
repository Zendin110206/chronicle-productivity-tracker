"use client";

import { useSyncExternalStore } from "react";
import { clock } from "@/lib/api";
import type { Day } from "@/lib/time/days";
import { dayAt } from "@/lib/time/zone";

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function tick() {
  for (const listener of listeners) listener();
  schedule();
}

/** Waits for the next full second, so that the display never skips or doubles one. */
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(tick, 1000 - (clock.now() % 1000) + 4);
}

/** Browsers slow timers down in hidden tabs. Catch up as soon as somebody looks. */
function onVisibilityChange() {
  if (!document.hidden) tick();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}

const nothing = () => () => {};

/**
 * The current second, by the clock of the server. The component renders again
 * every second while `active` is true. Durations are always computed from this
 * and the stored times, and never by counting the ticks.
 */
export function useSecond(active = true): number {
  return useSyncExternalStore(
    active ? subscribe : nothing,
    () => clock.second(),
    () => 0,
  );
}

/** Today in the time zone of the account. Changes by itself at midnight. */
export function useToday(timeZone: string): Day {
  return useSyncExternalStore(
    subscribe,
    () => dayAt(clock.now(), timeZone),
    () => "1970-01-01",
  );
}
