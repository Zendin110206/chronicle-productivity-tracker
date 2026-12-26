"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { DurationInput } from "@/components/ui/duration-input";
import { Field, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { TimeInput } from "@/components/ui/time-input";
import { toast } from "@/components/ui/toast";
import { productiveSeconds, type Session } from "@/lib/sessions/session";
import type { Day } from "@/lib/time/days";
import { formatDay, formatDuration, formatTime } from "@/lib/time/format";
import { dayAt } from "@/lib/time/zone";
import { useChronicle } from "@/state/chronicle";
import { useSecond, useToday } from "@/state/time";
import { CategorySelect } from "./category-select";
import { OverlapWarning } from "./overlap-warning";
import { emptyForm, errorsOf, formOf, sessionOf, type SessionForm } from "./session-form";

type Props = {
  /** The session to edit. Without one, the dialog adds a new session. */
  session?: Session;
  /** The day that is filled in for a new session. */
  day?: Day;
  onClosed: () => void;
};

export function SessionDialog({ session = undefined, day, onClosed }: Props) {
  const { save, remove, settings, categories } = useChronicle();
  const dialog = useDialog(onClosed);
  const today = useToday(settings.time_zone);
  const now = useSecond();
  const [timeZone] = useState(settings.time_zone);
  const context = { timeZone, now };
  // The version that this form was made from. When another device changes the session in
  // the meantime, that change must not look like something that was typed here.
  const [before] = useState(session ?? null);
  const [id] = useState(() => session?.id ?? crypto.randomUUID());
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState<SessionForm>(() =>
    session
      ? formOf(session, context)
      : emptyForm(day ?? today, categories.find((category) => !category.archived)?.id ?? null),
  );
  const set = (change: Partial<SessionForm>) => setForm((current) => ({ ...current, ...change }));

  const problems = errorsOf(form, before, context);
  const errors = submitted ? problems : {};
  const valid = Object.keys(problems).length === 0;
  const result = valid ? sessionOf(form, before, id, context) : null;

  const switchTo = (mode: SessionForm["mode"]) => {
    // A length that differs from what the clock says stays a correction, or going back and
    // forth between the two ways would silently undo it.
    const onTheClock =
      before?.startedAt == null
        ? null
        : Math.floor(productiveSeconds({ ...before, fixedSeconds: null }, now) / 60);
    const corrected =
      mode === "times" &&
      onTheClock !== null &&
      form.duration !== null &&
      form.duration !== onTheClock;
    set({ mode, corrected });
  };

  const submit = () => {
    setSubmitted(true);
    if (!result) return;
    save(result, before);
    if (!before) toast(`Added ${formatDuration(productiveSeconds(result, 0))}`);
    dialog.close();
  };

  return (
    <Dialog
      state={dialog}
      title={session ? "Edit session" : "Add time"}
      description={
        session
          ? undefined
          : "For time that you forgot to track. Everything except the time is optional."
      }
      onSubmit={submit}
      footer={
        <>
          {session && (
            <Button
              variant="quiet"
              size="lg"
              className="text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => {
                remove(session);
                dialog.close();
              }}
            >
              <Trash2 aria-hidden />
              Delete
            </Button>
          )}
          <Button type="submit" variant="primary" size="lg" className="flex-1">
            {result
              ? `${session ? "Save" : "Add"} ${formatDuration(productiveSeconds(result, 0))}`
              : session
                ? "Save"
                : "Add time"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4.5">
        <Segmented
          label="How to enter the time"
          value={form.mode}
          onChange={switchTo}
          options={[
            { value: "duration", label: "Duration" },
            { value: "times", label: "Start and end" },
          ]}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
          <Field label="Day" error={errors.day} className="max-sm:col-span-2">
            {(control) => (
              <DateInput
                {...control}
                value={form.day}
                onChange={(next) => set({ day: next })}
                today={today}
                weekStartsOn={settings.week_starts_on}
              />
            )}
          </Field>
          {form.mode === "duration" ? (
            <Field label="How long" error={errors.duration} className="col-span-2">
              {(control) => (
                <DurationInput
                  {...control}
                  value={form.duration}
                  onChange={(duration) => set({ duration })}
                />
              )}
            </Field>
          ) : (
            <>
              <Field label="Start" error={errors.start}>
                {(control) => (
                  <TimeInput {...control} value={form.start} onChange={(start) => set({ start })} />
                )}
              </Field>
              <Field label="End" error={errors.end} hint={endHint(result, form.day, timeZone)}>
                {(control) => (
                  <TimeInput {...control} value={form.end} onChange={(end) => set({ end })} />
                )}
              </Field>
            </>
          )}
        </div>
        {form.mode === "duration" && result?.startedAt != null && result.endedAt !== null && (
          <p className="-mt-1.5 text-sm text-faint">
            It ran from {formatTime(result.startedAt, timeZone)} to{" "}
            {formatTime(result.endedAt, timeZone)}. That stays, only the time that counts changes.
          </p>
        )}
        {form.mode === "times" && (
          <Correction form={form} result={result} error={errors.duration} onChange={set} />
        )}
        {result && result.endedAt !== null && <OverlapWarning session={result} />}
        <Field label="Category">
          {(control) => (
            <CategorySelect
              id={control.id}
              value={form.categoryId}
              onChange={(categoryId) => set({ categoryId })}
              className="w-full"
            />
          )}
        </Field>
        <Field label="Note">
          {(control) => (
            <Textarea
              {...control}
              rows={2}
              maxLength={2000}
              value={form.note}
              onChange={(event) => set({ note: event.currentTarget.value })}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}

function endHint(result: Session | null, day: Day, timeZone: string): string | undefined {
  if (!result || result.endedAt === null) return undefined;
  const endDay = dayAt(result.endedAt, timeZone);
  return endDay === day ? undefined : `On ${formatDay(endDay)}`;
}

type CorrectionProps = {
  form: SessionForm;
  result: Session | null;
  error?: string;
  onChange: (change: Partial<SessionForm>) => void;
};

/** For the days when the clock says two hours and the person knows that it was three. */
function Correction({ form, result, error, onChange }: CorrectionProps) {
  // What follows from the times alone.
  const measured = result && productiveSeconds({ ...result, fixedSeconds: null }, 0);
  let text = "Start and end stay as they are.";
  if (measured !== null) {
    const length = formatDuration(measured);
    text =
      result?.source === "timer"
        ? `The timer measured ${length} of work.`
        : `From start to end it is ${length}.`;
  }
  return (
    <div className="rounded-control bg-fill p-3.5">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Correct the productive time</p>
          <p className="text-sm text-soft">{text}</p>
        </div>
        <Switch
          label="Correct the productive time"
          checked={form.corrected}
          onChange={(corrected) =>
            onChange({
              corrected,
              duration: corrected && measured !== null ? Math.floor(measured / 60) : form.duration,
            })
          }
        />
      </div>
      {form.corrected && (
        <Field label="Actual time" error={error} className="mt-3.5">
          {(control) => (
            <DurationInput
              {...control}
              value={form.duration}
              onChange={(duration) => onChange({ duration })}
            />
          )}
        </Field>
      )}
    </div>
  );
}
