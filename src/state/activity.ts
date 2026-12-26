"use client";

import { clock } from "@/lib/api";

const LAST = "chronicle:last-active";
const SILENCES = "chronicle:silences";
const EVERY_MS = 30_000;
const SILENCE_MS = 10 * 60_000;

/** From the last touch before a silence to the first one after it. */
type Silence = [from: number, to: number];

let last = 0;

function silences(): Silence[] {
  try {
    return JSON.parse(window.localStorage.getItem(SILENCES) ?? "[]") as Silence[];
  } catch {
    return [];
  }
}

/**
 * Remembers when somebody touched Chronicle, and when nobody did for a while. That
 * is a good guess for the end of a timer that was forgotten.
 */
export function rememberActivity(): void {
  const now = clock.now();
  if (now - last < EVERY_MS) return;
  last = now;
  const before = Number(window.localStorage.getItem(LAST));
  if (before > 0 && now - before > SILENCE_MS) {
    const recent = [...silences(), [before, now]].slice(-30);
    window.localStorage.setItem(SILENCES, JSON.stringify(recent));
  }
  window.localStorage.setItem(LAST, String(now));
}

/** When the longest silence after the given moment began, or null when there was none. */
export function longestSilenceAfter(moment: number): number | null {
  const [longest] = silences()
    .filter(([from]) => from > moment)
    .sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  return longest?.[0] ?? null;
}
