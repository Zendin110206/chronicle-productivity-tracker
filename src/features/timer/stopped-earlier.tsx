"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { TimeInput } from "@/components/ui/time-input";
import {
  finishTimer,
  lastEventAt,
  LONGEST_SESSION_MS,
  productiveSeconds,
  type Session,
} from "@/lib/sessions/session";
import { addDays } from "@/lib/time/days";
import { formatDay, formatDuration, formatTime } from "@/lib/time/format";
import { dayAt, instantOf, minutesOfDay } from "@/lib/time/zone";
import { longestSilenceAfter } from "@/state/activity";
import { useChronicle } from "@/state/chronicle";
import { useSecond, useToday } from "@/state/time";

/** Asks for the moment when the work really ended. */
export function StoppedEarlier({ onClosed }: { onClosed: () => void }) {
  const { running } = useChronicle();
  // The dialog still needs the session while it fades out, when the timer has ended already.
  const [session] = useState(running);
  return session && <Question session={session} onClosed={onClosed} />;
}

/** Shorter than this, "you stopped here" would mean that nothing was done at all. */
const WORTH_GUESSING_MS = 5 * 60_000;

function Question({ session, onClosed }: { session: Session; onClosed: () => void }) {
  const { finish, settings } = useChronicle();
  const dialog = useDialog(onClosed);
  const now = useSecond();
  const zone = settings.time_zone;
  const today = useToday(zone);
  const startedAt = session.startedAt ?? now;
  const startDay = dayAt(startedAt, zone);

  // The beginning of the longest silence is the best guess there is.
  const [guess] = useState(() => {
    const since = lastEventAt(session);
    const silence = longestSilenceAfter(since);
    return silence !== null && silence - since > WORTH_GUESSING_MS ? silence : null;
  });
  const [day, setDay] = useState(dayAt(guess ?? startedAt, zone));
  const [time, setTime] = useState(guess === null ? null : minutesOfDay(guess, zone));

  let at = time === null ? null : instantOf(day, time, zone);
  if (at !== null && time !== null && at <= startedAt && day === startDay) {
    // Somebody who started at 23:30 and stopped at 01:00 means the next day.
    const next = instantOf(addDays(day, 1), time, zone);
    if (next <= now) at = next;
  }

  let error: string | null = null;
  if (at !== null && at <= startedAt) {
    error = `The session started at ${formatTime(startedAt, zone)}, on ${formatDay(startDay)}.`;
  } else if (at !== null && at > now) {
    error = "This time has not come yet.";
  } else if (at !== null && at - startedAt > LONGEST_SESSION_MS) {
    error = "A session can be 31 days at most.";
  }
  const result = at !== null && !error ? productiveSeconds(finishTimer(session, at), now) : null;

  return (
    <Dialog
      state={dialog}
      title="When did you stop?"
      description="The session ends there, and everything after it is not counted."
      onSubmit={() => {
        if (at === null || result === null) return;
        finish(at);
        dialog.close();
      }}
      footer={
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={result === null}
        >
          {result === null ? "Finish" : `Finish with ${formatDuration(result)}`}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Day">
          {(control) => (
            <DateInput
              {...control}
              value={day}
              onChange={setDay}
              today={today}
              weekStartsOn={settings.week_starts_on}
            />
          )}
        </Field>
        <Field
          label="Time"
          error={error}
          hint={at !== null && dayAt(at, zone) !== day ? `On ${formatDay(dayAt(at, zone))}` : null}
        >
          {(control) => <TimeInput {...control} value={time} onChange={setTime} />}
        </Field>
      </div>
      {guess !== null && (
        <p className="mt-3 text-sm text-soft">
          You last used Chronicle on {formatDay(dayAt(guess, zone))} at {formatTime(guess, zone)},
          so that is filled in.
        </p>
      )}
    </Dialog>
  );
}
