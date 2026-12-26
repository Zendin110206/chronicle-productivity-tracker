"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { TimeInput } from "@/components/ui/time-input";
import { OverlapWarning } from "@/features/sessions/overlap-warning";
import type { Session } from "@/lib/sessions/session";
import { addDays } from "@/lib/time/days";
import { formatDay } from "@/lib/time/format";
import { dayAt, instantOf, minutesOfDay } from "@/lib/time/zone";
import { useChronicle } from "@/state/chronicle";
import { useSecond, useToday } from "@/state/time";

type Props = { session: Session; onClosed: () => void };

/** For everybody who starts to work first and remembers the timer later. */
export function StartTimeDialog({ session, onClosed }: Props) {
  const { changeRunning, settings } = useChronicle();
  const dialog = useDialog(onClosed);
  const zone = settings.time_zone;
  const now = useSecond();
  const today = useToday(zone);
  const original = session.startedAt ?? now;
  const originalMinutes = minutesOfDay(original, zone);
  const originalDay = dayAt(original, zone);
  // A session that began today only needs a clock time.
  const [asksForDay] = useState(originalDay !== today);
  const [day, setDay] = useState(originalDay);
  const [minutes, setMinutes] = useState<number | null>(originalMinutes);

  let at = minutes === null ? null : instantOf(day, minutes, zone);
  if (day === originalDay && minutes === originalMinutes) {
    at = original;
  } else if (at !== null && minutes !== null && at > now && !asksForDay) {
    // Without a day, a time means the last moment that showed it.
    at = instantOf(addDays(day, -1), minutes, zone);
  }

  const firstBreak = session.pauses[0]?.startedAt ?? null;
  let error: string | null = null;
  if (at !== null && at > now) error = "This time has not come yet.";
  else if (at !== null && firstBreak !== null && at > firstBreak) {
    error = "The first break of this session was earlier than that.";
  }
  const usable = at !== null && error === null;

  return (
    <Dialog
      state={dialog}
      title="When did you start?"
      onSubmit={() => {
        if (at === null || !usable) return;
        if (at !== original) changeRunning({ startedAt: at });
        dialog.close();
      }}
      footer={
        <Button type="submit" variant="primary" size="lg" className="flex-1" disabled={!usable}>
          Change start time
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className={asksForDay ? "grid grid-cols-2 gap-3" : undefined}>
          {asksForDay && (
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
          )}
          <Field
            label="Start"
            error={error}
            hint={
              at !== null && dayAt(at, zone) !== day ? `On ${formatDay(dayAt(at, zone))}` : null
            }
          >
            {(control) => <TimeInput {...control} value={minutes} onChange={setMinutes} />}
          </Field>
        </div>
        {usable && at !== original && <OverlapWarning session={{ ...session, startedAt: at }} />}
      </div>
    </Dialog>
  );
}
