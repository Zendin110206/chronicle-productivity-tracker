"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { DurationInput } from "@/components/ui/duration-input";
import { Field } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { clock } from "@/lib/api";
import { productiveSeconds, type Session } from "@/lib/sessions/session";
import { splitSession } from "@/lib/sessions/split";
import { formatDuration, formatTime } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { CategorySelect } from "./category-select";

type Props = { session: Session; onClosed: () => void };

/** For the hour that was Japanese first, and something else after that. */
export function SplitDialog({ session, onClosed }: Props) {
  const { categories, settings, save } = useChronicle();
  const dialog = useDialog(onClosed);
  const [original] = useState(session);
  const [id] = useState(() => crypto.randomUUID());
  const total = productiveSeconds(original, 0);
  const [minutes, setMinutes] = useState<number | null>(Math.floor(total / 120));
  const [first, setFirst] = useState(original.categoryId);
  const [second, setSecond] = useState(
    () =>
      categories.find((category) => !category.archived && category.id !== original.categoryId)
        ?.id ?? null,
  );

  const seconds = (minutes ?? 0) * 60;
  const parts =
    seconds > 0 && seconds < total
      ? splitSession({ ...original, categoryId: first }, seconds, { id, categoryId: second })
      : null;

  const submit = () => {
    if (!parts) return;
    const [one, two] = parts;
    save(one, original);
    save(two, null);
    dialog.close();
    toast("Session split in two", {
      action: {
        label: "Undo",
        onClick: () => {
          save({ ...two, deletedAt: clock.second() }, two);
          save(original, one);
        },
      },
    });
  };

  const when = (part: Session) =>
    part.startedAt === null || part.endedAt === null
      ? "no clock time"
      : `${formatTime(part.startedAt, settings.time_zone)} – ${formatTime(part.endedAt, settings.time_zone)}`;
  const colorOf = (categoryId: string | null) =>
    `var(--category-${categories.find((category) => category.id === categoryId)?.color ?? "none"})`;

  return (
    <Dialog
      state={dialog}
      title="Split this session"
      description={`For the times when you did two things in one go. It stays ${formatDuration(total)} in total.`}
      onSubmit={submit}
      footer={
        <Button type="submit" variant="primary" size="lg" className="flex-1" disabled={!parts}>
          {parts
            ? `Split into ${formatDuration(seconds)} and ${formatDuration(total - seconds)}`
            : "Split"}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div aria-hidden className="flex h-3.5 gap-0.5">
          {(parts ?? [original]).map((part) => (
            <span
              key={part.id}
              className="min-w-1 rounded-[3px]"
              style={{
                flex: `${productiveSeconds(part, 0)} 1 0`,
                background: colorOf(part.categoryId),
              }}
            />
          ))}
        </div>
        <Part label="First" when={parts && when(parts[0])}>
          <CategorySelect value={first} onChange={setFirst} className="min-w-0 flex-1 basis-52" />
          <Field
            label="How long"
            className="[&>label]:sr-only"
            error={parts ? null : `Between 1m and ${formatDuration(total)}.`}
          >
            {(control) => <DurationInput {...control} value={minutes} onChange={setMinutes} />}
          </Field>
        </Part>
        <Part label="Then" when={parts && when(parts[1])}>
          <CategorySelect value={second} onChange={setSecond} className="min-w-0 flex-1 basis-52" />
          <p className="flex h-11 w-50 items-center font-semibold">
            {parts ? formatDuration(total - seconds) : "–"}
          </p>
        </Part>
      </div>
    </Dialog>
  );
}

type PartProps = { label: string; when: string | null; children: React.ReactNode };

function Part({ label, when, children }: PartProps) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-faint">{when}</span>
      </p>
      <div className="flex flex-wrap items-start gap-2">{children}</div>
    </div>
  );
}
