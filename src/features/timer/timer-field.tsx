"use client";

import { Clock3, MoreHorizontal, Pause, Play, Repeat, Square, Trash2, Undo2 } from "lucide-react";
import { useRef, useState, type ReactNode, type Ref } from "react";
import { cn } from "@/components/ui/cn";
import { Menu, MenuItem } from "@/components/ui/menu";
import { useDaySessions } from "@/features/sessions/use-day-sessions";
import { CategorySelect } from "@/features/sessions/category-select";
import { clock } from "@/lib/api";
import {
  breakSeconds,
  isPaused,
  openPause,
  productiveSeconds,
  secondsByDay,
  type Session,
} from "@/lib/sessions/session";
import { totalsByDay } from "@/lib/stats/ledger";
import { addDays, type Day } from "@/lib/time/days";
import {
  countOf,
  formatClock,
  formatDay,
  formatDuration,
  formatLeft,
  formatTime,
} from "@/lib/time/format";
import { dayAt } from "@/lib/time/zone";
import { useChronicle } from "@/state/chronicle";
import { rhythmProgress } from "@/state/rhythm";
import { useSecond, useToday } from "@/state/time";
import { DaySquares } from "./day-squares";
import { isDoubleTap } from "./double-tap";
import { LongSessionNotice } from "./long-session";
import { NoteInput } from "./note-input";
import { RhythmButton } from "./rhythm-dialog";
import { RhythmBar, RhythmNotice, rhythmStatus } from "./rhythm-display";
import { StartTimeDialog } from "./start-time-dialog";
import { BigDuration, Countdown, Stopwatch } from "./stopwatch";
import { ASK_AFTER_SECONDS, SwitchNotice, type SwitchQuestion } from "./switch-notice";
import { timerState } from "./timer-state";
import { useRhythm } from "./use-rhythm";

/** Right below the buttons on a phone, and below both columns on a larger screen. */
const NOTICE = "max-md:order-1 md:order-last md:col-span-2";

/** What today adds up to, with the session that is still running. */
function useTotals(today: Day, now: number) {
  const { rows, running, settings } = useChronicle();
  const byDay = totalsByDay(rows);
  const live = running ? (secondsByDay(running, settings.time_zone, now).get(today) ?? 0) : 0;
  return {
    today: (byDay.get(today)?.seconds ?? 0) + live,
    yesterday: byDay.get(addDays(today, -1))?.seconds ?? 0,
  };
}

/**
 * The large panel on top of the page. While the timer runs, it shows the stopwatch.
 * Without a timer, it shows what everybody wants to know: how much it was today.
 */
export function TimerField() {
  const { running, finished, settings, draft, changeRunning } = useChronicle();
  const now = useSecond(running !== null);
  const today = useToday(settings.time_zone);
  const totals = useTotals(today, now);
  const shown = running ?? finished?.after ?? null;
  const rhythm = useRhythm(now);
  const [question, setQuestion] = useState<SwitchQuestion | null>(null);
  const asked = running && question?.sessionId === running.id ? question : null;

  const chooseCategory = (categoryId: string | null) => {
    const matters =
      running &&
      categoryId !== running.categoryId &&
      productiveSeconds(running, now) >= ASK_AFTER_SECONDS;
    if (matters) {
      setQuestion({ sessionId: running.id, categoryId, at: clock.second() });
      return;
    }
    setQuestion(null);
    draft.setCategoryId(categoryId);
    changeRunning({ categoryId });
  };
  const details = running && rhythm && { ...rhythm, session: running, now };

  return (
    <section
      aria-label="Timer"
      data-field={timerState(running, finished)}
      className="-mx-5 grid gap-x-14 gap-y-7 rounded-b-field bg-field px-5 pt-3 pb-7 text-field-ink transition-colors duration-500 md:mx-0 md:grid-cols-[minmax(0,1fr)_minmax(0,24.5rem)] md:gap-y-8 md:rounded-field md:px-10 md:pt-8 md:pb-9"
    >
      <div className="min-w-0">
        <p className="min-h-5.5 text-field-soft">
          {(details && rhythmStatus(details, settings.time_zone)) ?? (
            <StatusLine session={shown} now={now} today={today} />
          )}
        </p>
        <div className="relative mt-4 mb-6">
          {rhythm && rhythm.phase.kind !== "done" ? (
            <Countdown left={rhythm.phase.left} />
          ) : shown ? (
            <Stopwatch seconds={productiveSeconds(shown, now)} />
          ) : (
            <BigDuration seconds={totals.today} label="Productive time today" />
          )}
          {rhythm && (
            <div className="absolute inset-x-0 -bottom-3.5">
              <RhythmBar {...rhythm} />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <CategorySelect
            look="field"
            value={(asked ?? running ?? draft).categoryId}
            onChange={chooseCategory}
            className="sm:max-w-64"
          />
          <NoteInput
            key={running?.id ?? "next"}
            value={running ? running.note : draft.note}
            onChange={(note) => (running ? changeRunning({ note }) : draft.setNote(note))}
            // The note of a running session goes to the server, so not after every letter.
            delay={running ? 1000 : 0}
            className="sm:flex-1"
          />
        </div>
        <Buttons />
      </div>
      {running && asked && (
        <SwitchNotice
          question={asked}
          session={running}
          onDone={() => setQuestion(null)}
          className={NOTICE}
        />
      )}
      {running && <LongSessionNotice session={running} now={now} className={NOTICE} />}
      {details && <RhythmNotice {...details} className={NOTICE} />}
      <TodayPanel today={today} now={now} totals={totals} className="max-md:order-2" />
    </section>
  );
}

type StatusProps = { session: Session | null; now: number; today: Day };

/** One quiet line that says what the timer is doing. */
function StatusLine({ session, now, today }: StatusProps) {
  const { settings } = useChronicle();
  const zone = settings.time_zone;
  if (!session || session.startedAt === null) return `Today, ${formatDay(today, "long")}`;
  if (session.endedAt !== null) return `Finished at ${formatTime(session.endedAt, zone)}`;

  const pause = openPause(session);
  if (pause) {
    const seconds = (now - pause.startedAt) / 1000;
    if (seconds < 30 * 60) return `On a break for ${formatClock(seconds).replace(/^00:/, "")}`;
    // Finishing ends the session where the break began. Say so when that is long ago.
    const since = formatTime(pause.startedAt, zone);
    return (
      <>
        On a break since {since}, for {formatDuration(seconds)}
        <span className="max-md:hidden">
          . If you finish now, the session ends at {since}, when the break began.
        </span>
      </>
    );
  }

  const day = dayAt(session.startedAt, zone);
  const when =
    day === today ? "" : day === addDays(today, -1) ? "yesterday, " : `${formatDay(day)}, `;
  const breaks = breakSeconds(session, now);
  const text = `Running since ${when}${formatTime(session.startedAt, zone)}`;
  return breaks >= 60 ? `${text} with ${formatDuration(breaks)} of breaks` : text;
}

const ICON = "size-4 fill-current";

function Buttons() {
  const { running, finished, startNext, pause, resume, finish, undoFinish } = useChronicle();
  const main = useRef<HTMLButtonElement>(null);
  const state = running ? timerState(running) : "idle";
  const action = {
    idle: { label: "Start", icon: <Play aria-hidden className={ICON} />, onClick: startNext },
    running: { label: "Pause", icon: <Pause aria-hidden className={ICON} />, onClick: pause },
    paused: { label: "Resume", icon: <Play aria-hidden className={ICON} />, onClick: resume },
  }[state];

  return (
    <>
      <div className="mt-5 flex gap-2.5">
        {/* Always the same button, so the keyboard stays on it when its meaning changes. */}
        <TimerButton ref={main} main icon={action.icon} shortcut="Space" onClick={action.onClick}>
          {action.label}
        </TimerButton>
        {running && (
          <TimerButton
            icon={<Square aria-hidden className="size-3.5 fill-current" />}
            shortcut="F"
            onClick={() => {
              finish();
              main.current?.focus();
            }}
          >
            Finish
          </TimerButton>
        )}
        {running && <MoreMenu session={running} />}
        {!running && !finished && <RhythmButton />}
        {!running && finished && (
          <TimerButton icon={<Undo2 aria-hidden className="size-4.5" />} onClick={undoFinish}>
            Undo
          </TimerButton>
        )}
      </div>
      <p role="status" className="sr-only">
        {state === "running" && "The timer is running"}
        {state === "paused" && "On a break"}
        {state === "idle" &&
          finished &&
          `Finished with ${formatDuration(productiveSeconds(finished.after, 0))}`}
      </p>
    </>
  );
}

type TimerButtonProps = {
  ref?: Ref<HTMLButtonElement>;
  main?: boolean;
  icon: ReactNode;
  shortcut?: string;
  onClick: () => void;
  children: ReactNode;
};

function TimerButton({ ref, main, icon, shortcut, onClick, children }: TimerButtonProps) {
  const { settings } = useChronicle();
  const key = settings.shortcuts_enabled ? shortcut : undefined;
  return (
    <button
      ref={ref}
      type="button"
      onClick={(event) => {
        if (isDoubleTap(event)) return;
        // On an iPhone, a tap on a button leaves the cursor in the note. Take over the last
        // letters before the session ends.
        if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
        onClick();
      }}
      onKeyDown={(event) => {
        // Holding Enter would press the button again and again.
        if (event.repeat) event.preventDefault();
      }}
      title={key && `Shortcut: ${key}`}
      aria-keyshortcuts={key}
      className={cn(
        "flex h-13 flex-1 items-center justify-center gap-2.5 rounded-xl px-4 text-lg font-semibold transition-[background-color,opacity] select-none sm:px-6 md:flex-none",
        main
          ? "bg-field-ink text-field hover:opacity-90 in-data-[field=idle]:bg-accent in-data-[field=idle]:text-on-accent in-data-[field=idle]:hover:bg-accent-strong in-data-[field=idle]:hover:opacity-100"
          : "bg-field-control hover:bg-field-control-strong",
      )}
    >
      <span className="optical">{icon}</span>
      {children}
    </button>
  );
}

function MoreMenu({ session }: { session: Session }) {
  const { remove } = useChronicle();
  const progress = rhythmProgress.use();
  const [changingStart, setChangingStart] = useState(false);
  return (
    <>
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            aria-label="More"
            className="flex size-13 shrink-0 items-center justify-center rounded-xl text-field-soft transition-colors hover:bg-field-control hover:text-field-ink data-popup-open:bg-field-control"
          >
            <MoreHorizontal aria-hidden className="size-5" />
          </button>
        }
      >
        <MenuItem icon={Clock3} onClick={() => setChangingStart(true)}>
          Change start time
        </MenuItem>
        {progress?.sessionId === session.id && (
          <MenuItem icon={Repeat} onClick={() => rhythmProgress.write(null)}>
            Just count from now on
          </MenuItem>
        )}
        <MenuItem icon={Trash2} danger onClick={() => remove(session)}>
          Delete session
        </MenuItem>
      </Menu>
      {changingStart && (
        <StartTimeDialog session={session} onClosed={() => setChangingStart(false)} />
      )}
    </>
  );
}

type TodayProps = {
  today: Day;
  now: number;
  totals: { today: number; yesterday: number };
  className?: string;
};

/** The day itself: its squares, and the number that is not shown on the other side. */
function TodayPanel({ today, now, totals, className }: TodayProps) {
  const { running, finished, settings } = useChronicle();
  const sessions = useDaySessions(today)?.map((entry) => entry.session);
  const goal = settings.daily_goal_minutes === null ? null : settings.daily_goal_minutes * 60;
  const idle = !running && !finished;

  let label = "Today";
  let value = formatDuration(totals.today);
  if (idle && goal !== null) {
    label = "Goal for today";
    value = `${Math.floor((totals.today / goal) * 100)}%`;
  } else if (idle) {
    label = "Yesterday";
    value = formatDuration(totals.yesterday);
  }

  const withoutClock = (sessions ?? [])
    .filter((session) => session.startedAt === null)
    .reduce((sum, session) => sum + (session.fixedSeconds ?? 0), 0);

  return (
    <div className={cn("flex min-w-0 flex-col justify-between gap-5", className)}>
      <div>
        <p className="text-field-soft">{label}</p>
        <p className="text-3xl font-semibold tracking-tight">{value}</p>
        {goal === null ? (
          // Empty until the list has arrived. "No sessions" would be a scare for nothing.
          <p className="min-h-[1lh] text-field-soft">
            {sessions &&
              (sessions.length === 0
                ? "Nothing finished yet today"
                : `${countOf(sessions.length, "finished session")} today`)}
          </p>
        ) : (
          <GoalLine total={totals.today} goal={goal} />
        )}
      </div>
      <div>
        <DaySquares
          day={today}
          sessions={running ? [...(sessions ?? []), running] : (sessions ?? [])}
          timeZone={settings.time_zone}
          now={now}
          live={running !== null && !isPaused(running)}
          fresh={running ? undefined : finished?.after}
        />
        {withoutClock > 0 && (
          <p className="mt-2 text-xs text-field-soft">
            {formatDuration(withoutClock)} added without a clock time
          </p>
        )}
      </div>
    </div>
  );
}

function GoalLine({ total, goal }: { total: number; goal: number }) {
  const left = goal - total;
  return (
    <>
      <p className="text-field-soft">
        {left > 0
          ? `${formatLeft(left)} left to your goal of ${formatDuration(goal)}`
          : `Goal of ${formatDuration(goal)} reached`}
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-level-0">
        <div
          className="h-full rounded-full bg-level-3 transition-[width] duration-500"
          style={{ width: `${Math.min(100, (total / goal) * 100)}%` }}
        />
      </div>
    </>
  );
}
