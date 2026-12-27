"use client";

import { MoreHorizontal, Pencil, Play, SquareSplitHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { CategoryMark } from "@/components/category-mark";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import type { HistoryEntry } from "@/lib/api";
import { categoryName } from "@/lib/categories";
import { kindOf } from "@/lib/sessions/history";
import { breakSeconds, productiveSeconds } from "@/lib/sessions/session";
import type { Day } from "@/lib/time/days";
import { formatDuration, formatTime } from "@/lib/time/format";
import { dayAt } from "@/lib/time/zone";
import { useChronicle } from "@/state/chronicle";
import { SessionDialog } from "./session-dialog";
import { SplitDialog } from "./split-dialog";

const KIND_LABEL = { tracked: "Tracked", manual: "Manual", adjusted: "Adjusted" };

type Props = { entry: HistoryEntry; day: Day };

/** One session in a list: when, what, a note, and how long. */
export function SessionRow({ entry, day }: Props) {
  const { session, seconds } = entry;
  const { categories, settings, running, start, remove } = useChronicle();
  const [editing, setEditing] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const zone = settings.time_zone;
  const category = categories.find((other) => other.id === session.categoryId);
  const kind = KIND_LABEL[kindOf(session)];
  const whole = productiveSeconds(session, 0);
  const breaks = session.endedAt === null ? 0 : breakSeconds(session, session.endedAt);

  let when = "No clock time";
  if (session.startedAt !== null && session.endedAt !== null) {
    const from =
      dayAt(session.startedAt, zone) === day ? formatTime(session.startedAt, zone) : "00:00";
    const to = dayAt(session.endedAt, zone) === day ? formatTime(session.endedAt, zone) : "24:00";
    when = `${from} – ${to}`;
  }

  return (
    <li className="group relative grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-0.5 border-t border-line py-3 first:border-t-0 md:grid-cols-[7.5rem_minmax(0,14rem)_minmax(0,1fr)_auto_2.25rem] md:gap-x-5">
      <span className="text-soft max-md:col-start-1 max-md:row-start-2 max-md:text-sm">{when}</span>
      <span className="flex min-w-0 items-center gap-2.5 font-medium max-md:col-start-1 max-md:row-start-1">
        <CategoryMark category={category} />
        <span className="truncate">{categoryName(categories, session.categoryId)}</span>
      </span>
      <span
        title={session.note || undefined}
        className="min-w-0 [overflow-wrap:anywhere] text-soft max-md:col-span-3 max-md:row-start-3 max-md:text-sm max-md:empty:hidden md:line-clamp-2"
      >
        {session.note}
      </span>
      <span className="text-end max-md:col-start-2 max-md:row-span-2 max-md:row-start-1">
        <span className="block font-semibold">{formatDuration(seconds)}</span>
        <Details
          kind={kind}
          breaks={breaks}
          whole={whole > seconds ? formatDuration(whole) : null}
        />
      </span>
      <Menu
        trigger={
          <Button
            variant="quiet"
            size="icon"
            aria-label={`Actions for ${categoryName(categories, session.categoryId)}, ${when}`}
            className="max-md:row-span-2 max-md:row-start-1"
          >
            <MoreHorizontal aria-hidden />
          </Button>
        }
      >
        <MenuItem icon={Pencil} onClick={() => setEditing(true)}>
          Edit
        </MenuItem>
        <MenuItem
          icon={SquareSplitHorizontal}
          disabled={whole < 120}
          onClick={() => setSplitting(true)}
        >
          Split in two
        </MenuItem>
        <MenuItem
          icon={Play}
          disabled={running !== null}
          onClick={() => start({ categoryId: session.categoryId, note: session.note })}
        >
          Start again
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon={Trash2} danger onClick={() => remove(session)}>
          Delete
        </MenuItem>
      </Menu>
      {editing && <SessionDialog session={session} onClosed={() => setEditing(false)} />}
      {splitting && <SplitDialog session={session} onClosed={() => setSplitting(false)} />}
    </li>
  );
}

type DetailsProps = { kind: string; breaks: number; whole: string | null };

function Details({ kind, breaks, whole }: DetailsProps) {
  const parts = [
    whole && `of ${whole}`,
    breaks >= 60 && `${formatDuration(breaks)} break`,
    kind,
  ].filter(Boolean);
  return <span className="block text-xs text-faint">{parts.join(", ")}</span>;
}
