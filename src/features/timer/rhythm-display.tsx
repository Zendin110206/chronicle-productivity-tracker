"use client";

import { blocksOf, skipBreaks, takeBreak, type Phase, type Progress } from "@/lib/sessions/rhythm";
import { isPaused, type Session } from "@/lib/sessions/session";
import { formatDuration, formatTime } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { rhythmProgress } from "@/state/rhythm";
import { FieldNotice } from "./field-notice";
import { isForgotten } from "./long-session";
import { ON_TIME_SECONDS } from "./use-rhythm";

type Props = { phase: Phase; progress: Progress; session: Session; now: number };

/** What comes next, in one line. Null while somebody takes a break of their own. */
export function rhythmStatus({ phase, progress, session, now }: Props, zone: string) {
  const { rhythm, blocks } = progress;
  if (phase.kind === "done") {
    return `${formatDuration(rhythm.total! * 60)} done. Finish, or press Resume to keep going.`;
  }
  if (phase.kind === "rest") {
    return phase.left > 0
      ? `Break until ${formatTime(phase.endsAt, zone)}`
      : "The break is over. Press Resume when you are back.";
  }
  if (isPaused(session)) return null;
  const all = blocksOf(rhythm);
  const block = blocks + 1;
  const end = formatTime(now + phase.left * 1000, zone);
  const count = all === null ? `Focus ${block}` : `Focus ${block} of ${all}`;
  if (phase.left < 0) return `${count}, break was due at ${end}`;
  return `${count}, ${block === all ? "done" : "break"} at ${end}`;
}

/** The whole plan as a line: thick where there is work, and thin where there is a break. */
export function RhythmBar({ phase, progress }: Pick<Props, "phase" | "progress">) {
  const { rhythm, blocks } = progress;
  const all = blocksOf(rhythm);
  const first = all === null ? blocks + (phase.kind === "rest" ? 0 : 1) : 1;
  const last = all ?? first;
  const left = phase.kind === "done" ? 0 : Math.max(0, phase.left) / 60;

  const parts = Array.from({ length: last - first + 1 }, (_, index) => first + index).flatMap(
    (block) => {
      const focus =
        block === all ? rhythm.total! - (block - 1) * rhythm.focus : Math.max(1, rhythm.focus);
      const isNow = phase.kind === "focus" && block === blocks + 1;
      const work = {
        key: `focus-${block}`,
        minutes: focus,
        done: block <= blocks ? 1 : isNow ? 1 - left / focus : 0,
      };
      if (block === all) return [work];
      const resting = phase.kind === "rest" && block === blocks;
      const rest = {
        key: `rest-${block}`,
        minutes: rhythm.rest,
        done: resting ? 1 - left / rhythm.rest : block <= blocks ? 1 : 0,
      };
      return [work, rest];
    },
  );

  return (
    <div aria-hidden className="flex items-center gap-1">
      {parts.map(({ key, minutes, done }) => (
        <span
          key={key}
          className={`${key.startsWith("rest") ? "h-0.5" : "h-1.5"} overflow-hidden rounded-full bg-level-0`}
          style={{ flex: `${minutes} 1 0` }}
        >
          <span
            className="block h-full rounded-full bg-level-3"
            style={{ width: `${Math.min(100, Math.max(0, done * 100))}%` }}
          />
        </span>
      ))}
    </div>
  );
}

/** Shown when the end of a block passed while the device was asleep. */
export function RhythmNotice(props: Props & { className?: string }) {
  const { phase, progress, session, now, className } = props;
  const { settings, pause } = useChronicle();
  const overdue =
    phase.kind === "focus" && !isPaused(session) && phase.left < -ON_TIME_SECONDS
      ? now + phase.left * 1000
      : null;
  if (overdue === null || isForgotten(session, settings, now)) return null;
  const since = formatTime(overdue, settings.time_zone);

  return (
    <FieldNotice
      title={`It was time for a break at ${since}`}
      className={className}
      actions={[
        {
          label: `Break since ${since}`,
          onClick: () => {
            const id = pause(overdue);
            if (id) rhythmProgress.write(takeBreak(progress, id));
          },
        },
        {
          label: "Break from now",
          onClick: () => {
            const next = skipBreaks(progress, session, now);
            const breakId = pause();
            if (breakId) rhythmProgress.write({ ...next, breakId });
          },
        },
        {
          label: "I kept working",
          onClick: () => rhythmProgress.write(skipBreaks(progress, session, now)),
        },
      ]}
    >
      This device was asleep and could not ring, so the timer went on. What did you do?
    </FieldNotice>
  );
}
