import { clipPauses, productiveSeconds, sameTimes, type Session } from "@/lib/sessions/session";
import { addDays, type Day } from "@/lib/time/days";
import { dayAt, instantOf, minutesOfDay } from "@/lib/time/zone";

export type SessionForm = {
  /** Only a length, or a start and an end. */
  mode: "duration" | "times";
  day: Day;
  /** Minutes since midnight. */
  start: number | null;
  end: number | null;
  /** In minutes. The length itself, or a correction of the measured time. */
  duration: number | null;
  /** True when the duration should replace what follows from the times. */
  corrected: boolean;
  categoryId: string | null;
  note: string;
};

export type FormErrors = Partial<Record<"day" | "start" | "end" | "duration", string>>;

type Context = { timeZone: string; now: number };

const DAY_MINUTES = 24 * 60;

export function emptyForm(day: Day, categoryId: string | null): SessionForm {
  return {
    mode: "duration",
    day,
    start: null,
    end: null,
    duration: null,
    corrected: false,
    categoryId,
    note: "",
  };
}

export function formOf(session: Session, { timeZone, now }: Context): SessionForm {
  const shared = { categoryId: session.categoryId, note: session.note };
  if (session.startedAt === null || session.endedAt === null) {
    return {
      ...emptyForm(session.entryDate ?? dayAt(now, timeZone), null),
      ...shared,
      duration: Math.floor((session.fixedSeconds ?? 0) / 60),
    };
  }
  return {
    ...shared,
    mode: "times",
    day: dayAt(session.startedAt, timeZone),
    start: minutesOfDay(session.startedAt, timeZone),
    end: minutesOfDay(session.endedAt, timeZone),
    duration: Math.floor(productiveSeconds(session, now) / 60),
    corrected: session.fixedSeconds !== null,
  };
}

/**
 * The session on another day. Its breaks move along, or they would stay behind on
 * the old day and suddenly count as work.
 */
function movedTo(day: Day, session: Session, timeZone: string): Session {
  if (session.startedAt === null) return session;
  const clock = minutesOfDay(session.startedAt, timeZone);
  const moved =
    instantOf(day, clock, timeZone) -
    instantOf(dayAt(session.startedAt, timeZone), clock, timeZone);
  if (moved === 0) return session;
  const later = (instant: number | null) => (instant === null ? null : instant + moved);
  return {
    ...session,
    startedAt: session.startedAt + moved,
    endedAt: later(session.endedAt),
    pauses: session.pauses.map((pause) => ({
      ...pause,
      startedAt: pause.startedAt + moved,
      endedAt: later(pause.endedAt),
    })),
  };
}

/**
 * The start and the end that the form means, or null while they are not complete.
 *
 * The form only knows minutes. A time that nobody changed keeps its seconds, or
 * every small edit would shave some off. An end that lies before the start is on
 * the next day.
 */
export function timesOf(
  form: SessionForm,
  before: Session | null,
  timeZone: string,
): { from: number; to: number } | null {
  if (form.start === null || form.end === null) return null;
  const known = before && movedTo(form.day, before, timeZone);
  const same = (instant: number | null | undefined, minutes: number) =>
    instant != null && minutesOfDay(instant, timeZone) === minutes;

  const from = same(known?.startedAt, form.start)
    ? known!.startedAt!
    : instantOf(form.day, form.start, timeZone);
  if (same(known?.endedAt, form.end) && known!.endedAt! >= from) {
    return { from, to: known!.endedAt! };
  }
  const endDay = form.end < form.start ? addDays(form.day, 1) : form.day;
  return { from, to: instantOf(endDay, form.end, timeZone) };
}

export function errorsOf(form: SessionForm, before: Session | null, context: Context): FormErrors {
  const errors: FormErrors = {};
  if (form.day > dayAt(context.now, context.timeZone)) errors.day = "This day has not come yet.";
  if (form.mode === "times") {
    if (form.start === null) errors.start = "Enter a time like 08:30.";
    if (form.end === null) errors.end = "Enter a time like 10:15.";
    const times = timesOf(form, before, context.timeZone);
    if (times && times.to > context.now + 60_000) errors.end = "This time has not come yet.";
    else if (times && times.to === times.from && before?.endedAt !== times.to) {
      errors.end = "Start and end are the same.";
    }
  }
  if (form.mode === "duration" || form.corrected) {
    if (!form.duration) errors.duration = "Enter how long it was.";
    else if (form.duration > DAY_MINUTES) errors.duration = "A session can be 24 hours at most.";
  }
  return errors;
}

/** Turns the form into a session. */
export function sessionOf(
  form: SessionForm,
  before: Session | null,
  id: string,
  context: Context,
): Session {
  const session: Session = {
    id,
    source: "manual",
    adjusted: false,
    deletedAt: null,
    version: 0,
    pauses: [],
    ...before,
    categoryId: form.categoryId,
    note: form.note.trim(),
    startedAt: null,
    endedAt: null,
    entryDate: null,
    fixedSeconds: null,
  };

  if (form.mode === "times") {
    const times = timesOf(form, before, context.timeZone);
    const breaks = before ? movedTo(form.day, before, context.timeZone).pauses : [];
    session.startedAt = times?.from ?? null;
    session.endedAt = times?.to ?? null;
    session.pauses = clipPauses(breaks, session.startedAt ?? 0, session.endedAt);
    if (form.corrected) session.fixedSeconds = secondsOf(form, before, context);
  } else if (before?.source === "timer") {
    // The timer saw when the work began and ended. A corrected length does not change
    // that, so it is kept.
    const moved = movedTo(form.day, before, context.timeZone);
    session.startedAt = moved.startedAt;
    session.endedAt = moved.endedAt;
    session.pauses = moved.pauses;
    session.fixedSeconds = isSameLength(form, before, context)
      ? before.fixedSeconds
      : secondsOf(form, before, context);
  } else {
    session.entryDate = form.day;
    session.fixedSeconds = secondsOf(form, before, context);
    session.pauses = [];
  }

  if (before?.source === "timer" && !sameTimes(before, session)) session.adjusted = true;
  return session;
}

const isSameLength = (form: SessionForm, before: Session, context: Context) =>
  Math.floor(productiveSeconds(before, context.now) / 60) === form.duration;

/** The typed duration. When it is still the old one, it keeps its seconds as well. */
function secondsOf(form: SessionForm, before: Session | null, context: Context): number {
  return before && isSameLength(form, before, context)
    ? productiveSeconds(before, context.now)
    : (form.duration ?? 0) * 60;
}
