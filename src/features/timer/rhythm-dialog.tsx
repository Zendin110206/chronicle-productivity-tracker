"use client";

import { ChevronDown, Repeat } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { DurationInput } from "@/components/ui/duration-input";
import { Field, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { blocksOf, wholeLength, type Rhythm } from "@/lib/sessions/rhythm";
import { countOf, formatDuration, formatTime } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { rhythmChoice } from "@/state/rhythm";
import { useSecond } from "@/state/time";

const PRESETS = [
  [25, 5],
  [30, 5],
  [30, 10],
  [40, 10],
  [50, 10],
];
const TOTALS = [null, 60, 90, 120, 180];

const nameOf = ({ focus, rest, total }: Rhythm) =>
  `${focus} / ${rest}${total === null ? "" : `, ${formatDuration(total * 60)}`}`;

/** Next to Start: how the next session will go. */
export function RhythmButton() {
  const { rhythm } = rhythmChoice.use();
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setChoosing(true)}
        aria-label={`Breaks: ${rhythm ? nameOf(rhythm) : "none"}`}
        className="flex h-13 min-w-0 flex-1 items-center justify-center gap-2.5 rounded-xl bg-field-control px-4 font-semibold whitespace-nowrap transition-colors select-none hover:bg-field-control-strong md:flex-none"
      >
        <Repeat aria-hidden className="size-4 shrink-0 optical" />
        <span className="truncate">{rhythm ? nameOf(rhythm) : "No breaks"}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 optical opacity-70" />
      </button>
      {choosing && <RhythmDialog onClosed={() => setChoosing(false)} />}
    </>
  );
}

const minutesFrom = (text: string) => text.replace(/\D/g, "").slice(0, 3);

function RhythmDialog({ onClosed }: { onClosed: () => void }) {
  const { settings } = useChronicle();
  const dialog = useDialog(onClosed);
  const choice = rhythmChoice.use();
  const now = useSecond();
  const [mode, setMode] = useState<"free" | "rhythm">(choice.rhythm ? "rhythm" : "free");
  const [focus, setFocus] = useState(String(choice.rhythm?.focus ?? 30));
  const [rest, setRest] = useState(String(choice.rhythm?.rest ?? 10));
  const [total, setTotal] = useState<number | null>(choice.rhythm?.total ?? null);
  // Draws the boxes for the length again after one of the buttons was used.
  const [round, setRound] = useState(0);
  const [goesOn, setGoesOn] = useState(choice.goesOn);
  const [sound, setSound] = useState(choice.sound);

  const usable = Number(focus) > 0 && Number(rest) > 0;
  const rhythm = usable ? { focus: Number(focus), rest: Number(rest), total: total || null } : null;
  const length = rhythm && wholeLength(rhythm);

  const submit = () => {
    if (mode === "rhythm" && !rhythm) return;
    rhythmChoice.write({ rhythm: mode === "rhythm" ? rhythm : null, goesOn, sound });
    if (mode === "rhythm" && "Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    dialog.close();
  };

  return (
    <Dialog
      state={dialog}
      title="How do you want to work?"
      description="For the next sessions on this device, until you change it."
      onSubmit={submit}
      footer={
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={mode === "rhythm" && !rhythm}
        >
          {mode === "rhythm" && rhythm ? `Use ${nameOf(rhythm)}` : "Just count"}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Segmented
          label="Breaks"
          value={mode}
          onChange={setMode}
          options={[
            { value: "free", label: "Just count" },
            { value: "rhythm", label: "With breaks" },
          ]}
        />
        {mode === "free" ? (
          <p className="text-soft">
            The timer runs until you press Pause or Finish. You take breaks when you like.
          </p>
        ) : (
          <>
            <div>
              <Chips
                label="Work and break"
                options={PRESETS.map(([work, pause]) => ({
                  name: `${work} / ${pause}`,
                  active: focus === String(work) && rest === String(pause),
                  onClick: () => {
                    setFocus(String(work));
                    setRest(String(pause));
                  },
                }))}
              />
              <div className="mt-3 grid grid-cols-2 gap-3">
                <MinutesField label="Work" value={focus} onChange={setFocus} />
                <MinutesField label="Break" value={rest} onChange={setRest} />
              </div>
            </div>
            <div>
              <Chips
                label="How much work in total"
                options={TOTALS.map((minutes) => ({
                  name: minutes === null ? "No end" : formatDuration(minutes * 60),
                  active: (total || null) === minutes,
                  onClick: () => {
                    setTotal(minutes);
                    setRound(round + 1);
                  },
                }))}
              />
              <div className="mt-3">
                <DurationInput key={round} value={total} onChange={setTotal} />
              </div>
            </div>
            {rhythm && (
              <p role="status" className="rounded-control bg-accent-soft px-3.5 py-2.5 text-sm">
                {length === null
                  ? `A break of ${rhythm.rest}m after every ${rhythm.focus}m of work, until you finish.`
                  : `${countOf(blocksOf(rhythm)!, "block")} of work, ${formatDuration(length * 60)} with the breaks. Start now, and you are done at ${formatTime(now + length * 60_000, settings.time_zone)}.`}
              </p>
            )}
            <div className="divide-y divide-line">
              <Option
                label="Go on by itself after a break"
                hint="Otherwise it rings and waits until you press Resume."
                checked={goesOn}
                onChange={setGoesOn}
              />
              <Option
                label="Sound"
                hint="Keep Chronicle open. A phone has to stay on this page to ring."
                checked={sound}
                onChange={setSound}
              />
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

type ChipsProps = {
  label: string;
  options: { name: string; active: boolean; onClick: () => void }[];
};

function Chips({ label, options }: ChipsProps) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map(({ name, active, onClick }) => (
          <button
            key={name}
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={cn(
              "h-9 rounded-control border px-3 text-sm font-medium transition-colors pointer-coarse:h-11",
              active
                ? "border-accent bg-accent-soft text-ink"
                : "border-line-strong text-soft hover:border-faint hover:text-ink",
            )}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

type MinutesProps = { label: string; value: string; onChange: (value: string) => void };

function MinutesField({ label, value, onChange }: MinutesProps) {
  return (
    <Field label={label} error={Number(value) > 0 ? null : "At least 1 minute."}>
      {(control) => (
        <div className="relative">
          <Input
            {...control}
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => onChange(minutesFrom(event.currentTarget.value))}
            className="pe-12"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-faint"
          >
            min
          </span>
        </div>
      )}
    </Field>
  );
}

type OptionProps = {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

function Option({ label, hint, checked, onChange }: OptionProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm text-soft">{hint}</p>
      </div>
      <Switch label={label} checked={checked} onChange={onChange} />
    </div>
  );
}
