"use client";

import { useState } from "react";
import { lastEventAt, openPause, type Session } from "@/lib/sessions/session";
import type { Settings } from "@/lib/settings";
import { formatDuration } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";

const HOUR = 3_600_000;
const snoozeKey = (session: Session) => `chronicle:keep-going:${session.id}`;

/** True when a timer runs for so long without a break that it was probably forgotten. */
export function isForgotten(session: Session, settings: Settings, now: number): boolean {
  if (settings.long_session_hours === null || openPause(session)) return false;
  const confirmed = Number(window.localStorage.getItem(snoozeKey(session)));
  const since = Math.max(lastEventAt(session), confirmed);
  return now - since > settings.long_session_hours * HOUR;
}

type Props = { session: Session; now: number; className?: string };

/**
 * Asks what to do with a timer that has been running for many hours. Chronicle
 * never cuts the time by itself, because only the person knows what happened.
 */
export function LongSessionNotice({ session, now, className }: Props) {
  const { finish, askForEnd, settings } = useChronicle();
  const [, setConfirmed] = useState(0);
  if (!isForgotten(session, settings, now)) return null;

  return (
    <div className={className}>
      <div className="rounded-menu bg-field-control p-4">
        <p className="font-semibold">Is this still going?</p>
        <p className="mt-0.5 text-field-soft">
          The timer has been running for {formatDuration((now - lastEventAt(session)) / 1000)}{" "}
          without a break. Chronicle has not changed anything. You decide what counts.
        </p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          <button type="button" className={choice} onClick={() => askForEnd(true)}>
            I stopped earlier
          </button>
          <button type="button" className={choice} onClick={() => finish()}>
            Finish now
          </button>
          <button
            type="button"
            className={choice}
            onClick={() => {
              window.localStorage.setItem(snoozeKey(session), String(now));
              setConfirmed(now);
            }}
          >
            Keep going
          </button>
        </div>
      </div>
    </div>
  );
}

const choice =
  "h-10 rounded-control bg-field-control px-3.5 text-sm font-semibold transition-colors hover:bg-field-control-strong pointer-coarse:h-11";
