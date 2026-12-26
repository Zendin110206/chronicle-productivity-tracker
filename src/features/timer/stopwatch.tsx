import type { CSSProperties, ReactNode } from "react";
import { formatClock, formatCountdown, spokenDuration } from "@/lib/time/format";

/** A colon sits on the baseline, made for sentences. Between digits it has to be in the middle. */
function Digits({ text }: { text: string }) {
  return text.split(/(:)/).map((part, index) =>
    part === ":" ? (
      <span key={index} className="relative bottom-[0.105em]">
        :
      </span>
    ) : (
      part
    ),
  );
}

/**
 * The biggest thing on the page. The digits all have the same width, so it stands
 * still while it counts.
 */
function Big({ letters, children }: { letters: number; children: ReactNode }) {
  return (
    <span
      className="-ml-[0.05em] block text-[length:min(7.25rem,var(--size))] leading-none font-medium tracking-[-0.02em] whitespace-nowrap"
      style={{ "--size": `${174 / Math.max(8, letters)}cqw` } as CSSProperties}
    >
      {children}
    </span>
  );
}

/** The running session as hours, minutes, and seconds. */
export function Stopwatch({ seconds }: { seconds: number }) {
  return <Clock text={formatClock(seconds)} label={spokenDuration(seconds)} />;
}

/** What is left of a block of work or of a break. */
export function Countdown({ left }: { left: number }) {
  const label = `${spokenDuration(Math.abs(left))} ${left < 0 ? "over" : "left"}`;
  return <Clock text={formatCountdown(left)} label={label} />;
}

function Clock({ text, label }: { text: string; label: string }) {
  return (
    <p role="timer" aria-label={label} className="@container">
      <span aria-hidden>
        <Big letters={text.length}>
          <Digits text={text.slice(0, -3)} />
          <span className="opacity-60">
            <Digits text={text.slice(-3)} />
          </span>
        </Big>
      </span>
    </p>
  );
}

/** A total as hours and minutes, exactly as high as the stopwatch that takes its place. */
export function BigDuration({ seconds, label }: { seconds: number; label: string }) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return (
    <p className="@container">
      <span className="sr-only">
        {label}: {spokenDuration(seconds)}
      </span>
      <span aria-hidden>
        <Big letters={8}>
          {hours > 0 && (
            <>
              {hours}
              <Unit>h</Unit>
            </>
          )}
          {(minutes > 0 || hours === 0) && (
            <span className={hours > 0 ? "ms-[0.14em]" : undefined}>
              {minutes}
              <Unit>m</Unit>
            </span>
          )}
        </Big>
      </span>
    </p>
  );
}

function Unit({ children }: { children: string }) {
  return <span className="ms-[0.06em] text-[0.5em] opacity-60">{children}</span>;
}
