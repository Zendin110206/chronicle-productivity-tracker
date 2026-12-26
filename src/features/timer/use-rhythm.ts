"use client";

import { useEffect, useEffectEvent } from "react";
import { clock } from "@/lib/api";
import { ringBell, type Tune } from "@/lib/bell";
import { phaseOf, takeBreak, type Phase, type Progress } from "@/lib/sessions/rhythm";
import { isPaused } from "@/lib/sessions/session";
import { formatDuration, formatTime } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { rhythmChoice, rhythmProgress } from "@/state/rhythm";
import { useSecond } from "@/state/time";

/** A page that notices the end of a block later than this was asleep. Then it asks first. */
export const ON_TIME_SECONDS = 90;

/** What the running session should be doing, or null when it just counts. */
export function useRhythm(now: number): { phase: Phase; progress: Progress } | null {
  const { running } = useChronicle();
  const progress = rhythmProgress.use();
  if (!running || progress?.sessionId !== running.id) return null;
  return { phase: phaseOf(running, progress, now), progress };
}

let alarm: Worker | undefined;

/** Starts the breaks, and rings the bell. It runs on every page while a session has a rhythm. */
export function useRhythmBell(): void {
  const { running, settings, pause, resume } = useChronicle();
  const progress = rhythmProgress.use();
  const active = running !== null && progress?.sessionId === running.id;
  const now = useSecond(active);

  const check = useEffectEvent(() => {
    // Read again, because another tab may have been faster.
    const latest = rhythmProgress.read();
    if (!running || latest?.sessionId !== running.id) return;
    const moment = clock.second();
    const phase = phaseOf(running, latest, moment);
    if (phase.kind === "done") {
      // Somebody pressed Resume after the last block. From here on, the timer just counts.
      if (!isPaused(running)) rhythmProgress.write(null);
      return;
    }
    if (phase.left > 0) return;
    const onTime = -phase.left <= ON_TIME_SECONDS;
    const { sound, goesOn } = rhythmChoice.read();
    const { rest, total } = latest.rhythm;

    if (phase.kind === "focus") {
      if (isPaused(running) || !onTime) return;
      const end = moment + phase.left * 1000;
      const breakId = pause(end);
      if (breakId === null) return;
      const next = takeBreak(latest, breakId);
      rhythmProgress.write(next);
      const isLast = phaseOf(running, next, moment).kind === "done";
      announce(
        isLast ? `${formatDuration(total! * 60)} done` : "Time for a break",
        isLast
          ? "Finish the session, or keep going."
          : `Back to work at ${formatTime(end + rest * 60_000, settings.time_zone)}.`,
        "rest",
        sound,
      );
    } else if (!latest.called) {
      rhythmProgress.write({ ...latest, called: true });
      const startsAgain = goesOn && onTime;
      if (startsAgain) resume(phase.endsAt);
      announce(
        "The break is over",
        startsAgain ? "The timer is running again." : "Press Resume when you are back.",
        "focus",
        sound,
      );
    }
  });

  useEffect(() => check(), [now, running, progress]);

  useEffect(() => {
    if (!active || !running || !progress) return;
    const phase = phaseOf(running, progress, clock.now());
    const waits =
      phase.kind === "rest" ? !progress.called : phase.kind === "focus" && !isPaused(running);
    if (!waits || phase.kind === "done" || phase.left <= 0) return;

    alarm ??= new Worker("/alarm.js");
    // When two tabs are open, the one that somebody looks at goes first.
    const onRing = () => setTimeout(() => check(), document.hidden ? 300 : 0);
    alarm.addEventListener("message", onRing);
    alarm.postMessage(phase.left * 1000 + 50);
    return () => {
      alarm?.removeEventListener("message", onRing);
      alarm?.postMessage(null);
    };
  }, [active, running, progress]);

  useWakeLock(active);
}

function announce(title: string, body: string, tune: Tune, sound: boolean): void {
  if (sound) ringBell(tune);
  if (document.hasFocus() || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  void navigator.serviceWorker?.ready.then((registration) =>
    registration.showNotification(title, {
      body,
      tag: "chronicle-rhythm",
      icon: "/icons/icon-192.png",
    }),
  );
}

/** A phone that falls asleep cannot ring. So its screen stays on while a rhythm is running. */
function useWakeLock(active: boolean): void {
  useEffect(() => {
    const isPhone = window.matchMedia("(pointer: coarse)").matches;
    if (!active || !isPhone || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const hold = async () => {
      if (document.hidden) return;
      const next = await navigator.wakeLock.request("screen").catch(() => undefined);
      if (over) void next?.release();
      else lock = next;
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [active]);
}
