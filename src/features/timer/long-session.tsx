"use client";

import { useState } from "react";
import { lastEventAt, openPause, type Session } from "@/lib/sessions/session";
import type { Settings } from "@/lib/settings";
import { formatDuration } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { FieldNotice } from "./field-notice";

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
    <FieldNotice
      title="Is this still going?"
      className={className}
      actions={[
        { label: "I stopped earlier", onClick: () => askForEnd(true) },
        { label: "Finish now", onClick: () => finish() },
        {
          label: "Keep going",
          onClick: () => {
            window.localStorage.setItem(snoozeKey(session), String(now));
            setConfirmed(now);
          },
        },
      ]}
    >
      The timer has been running for {formatDuration((now - lastEventAt(session)) / 1000)} without a
      break. Chronicle has not changed anything. You decide what counts.
    </FieldNotice>
  );
}
