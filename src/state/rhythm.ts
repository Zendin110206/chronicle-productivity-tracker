"use client";

import { useSyncExternalStore } from "react";
import type { Progress, Rhythm } from "@/lib/sessions/rhythm";

export type RhythmChoice = {
  /** Null means that the timer just counts. */
  rhythm: Rhythm | null;
  /** Go on with the work after a break without waiting for somebody to press Resume. */
  goesOn: boolean;
  sound: boolean;
};

const DEFAULT: RhythmChoice = { rhythm: null, goesOn: false, sound: true };

/** A value in the storage of this browser. All tabs see the same one. */
function stored<Value>(key: string, fallback: Value) {
  const listeners = new Set<() => void>();
  let text: string | null = null;
  let value = fallback;

  const read = (): Value => {
    const next = window.localStorage.getItem(key);
    if (next !== text) {
      text = next;
      try {
        value = next === null ? fallback : (JSON.parse(next) as Value);
      } catch {
        value = fallback;
      }
    }
    return value;
  };
  const write = (next: Value) => {
    if (next === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(next));
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  };
  return { read, write, use: () => useSyncExternalStore(subscribe, read, () => fallback) };
}

/** What the next session will do. */
export const rhythmChoice = stored<RhythmChoice>("chronicle:rhythm", DEFAULT);

/** How far the running session is, or null when it just counts. */
export const rhythmProgress = stored<Progress | null>("chronicle:rhythm-progress", null);
