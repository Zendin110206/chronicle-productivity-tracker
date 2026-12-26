"use client";

import { Pause, Play } from "lucide-react";
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { isDoubleTap } from "@/features/timer/double-tap";
import { isForgotten } from "@/features/timer/long-session";
import { timerState } from "@/features/timer/timer-state";
import { useRhythm } from "@/features/timer/use-rhythm";
import { categoryName } from "@/lib/categories";
import { isPaused, productiveSeconds } from "@/lib/sessions/session";
import { formatClock, formatCountdown } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { useSecond } from "@/state/time";

/** The running timer on every page except Today, so that it is never out of sight. */
export function DockedTimer({ className }: { className?: string }) {
  const { running, categories, settings, pause, resume } = useChronicle();
  const now = useSecond(running !== null);
  const phase = useRhythm(now)?.phase;
  if (!running) return null;
  const paused = isPaused(running);
  const breakIsOver = phase?.kind === "rest" && phase.left <= 0;
  return (
    <div
      data-field={timerState(running)}
      className={cn(
        "flex h-10 items-center gap-1 rounded-control bg-field ps-3.5 pe-1 text-field-ink transition-colors duration-500",
        className,
      )}
    >
      <Link href="/" className="flex min-w-0 flex-1 items-baseline gap-2.5">
        <span className="font-semibold">
          {phase && phase.kind !== "done"
            ? formatCountdown(phase.left)
            : formatClock(productiveSeconds(running, now))}
        </span>
        <span className="truncate text-sm text-field-soft">
          {paused
            ? breakIsOver
              ? "The break is over"
              : "On a break"
            : isForgotten(running, settings, now)
              ? "Still going?"
              : categoryName(categories, running.categoryId)}
        </span>
      </Link>
      <button
        type="button"
        aria-label={paused ? "Resume" : "Pause"}
        onClick={(event) => {
          if (isDoubleTap(event)) return;
          if (paused) resume();
          else pause();
        }}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-field-control-strong max-md:size-11 [&_svg]:size-4 [&_svg]:fill-current"
      >
        {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
      </button>
    </div>
  );
}
