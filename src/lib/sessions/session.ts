import { addDays, type Day } from "../time/days";
import { dayAt, startOfDay } from "../time/zone";

/** A break inside a session. It is still going on while `endedAt` is null. */
export type Pause = {
  id: string;
  startedAt: number;
  endedAt: number | null;
};

/**
 * One stretch of productive time. There are two kinds:
 *
 * - with times: `startedAt` is set, and `endedAt` is null while the timer runs;
 * - without times: only `entryDate` and `fixedSeconds` are set. Somebody typed
 *   "2 hours on Friday", and we do not invent a start time for that.
 *
 * All instants are milliseconds, always on a whole second.
 */
export type Session = {
  id: string;
  source: "timer" | "manual";
  categoryId: string | null;
  note: string;
  startedAt: number | null;
  endedAt: number | null;
  entryDate: Day | null;
  /** A duration typed by hand. It replaces the one that follows from the times. */
  fixedSeconds: number | null;
  pauses: Pause[];
  /** True once the time of a finished session was corrected. */
  adjusted: boolean;
  deletedAt: number | null;
  /** Counts the saves on the server. 0 means that the server has not seen it. */
  version: number;
};

export type Interval = [from: number, to: number];

/** The database keeps no session that is longer than this. */
export const LONGEST_SESSION_MS = 31 * 24 * 3_600_000;

export function isActive(session: Session): boolean {
  return session.startedAt !== null && session.endedAt === null && session.deletedAt === null;
}

export function openPause(session: Session): Pause | undefined {
  return session.pauses.find((pause) => pause.endedAt === null);
}

export function isPaused(session: Session): boolean {
  return isActive(session) && openPause(session) !== undefined;
}

export function startTimer(input: {
  id: string;
  at: number;
  categoryId?: string | null;
  note?: string;
}): Session {
  return {
    id: input.id,
    source: "timer",
    categoryId: input.categoryId ?? null,
    note: input.note ?? "",
    startedAt: input.at,
    endedAt: null,
    entryDate: null,
    fixedSeconds: null,
    pauses: [],
    adjusted: false,
    deletedAt: null,
    version: 0,
  };
}

/** The last thing that happened. Nothing new may be written before it. */
export function lastEventAt(session: Session): number {
  return Math.max(
    session.startedAt ?? 0,
    ...session.pauses.map((pause) => pause.endedAt ?? pause.startedAt),
  );
}

export function pauseTimer(session: Session, at: number, pauseId: string): Session {
  if (!isActive(session) || openPause(session)) return session;
  const startedAt = Math.max(at, lastEventAt(session));
  return { ...session, pauses: [...session.pauses, { id: pauseId, startedAt, endedAt: null }] };
}

export function resumeTimer(session: Session, at: number): Session {
  const open = openPause(session);
  if (!isActive(session) || !open) return session;
  const endedAt = Math.max(at, open.startedAt);
  const others = session.pauses.filter((pause) => pause !== open);
  // A break before any work was not inside of the session. It begins with the work.
  if (open.startedAt === session.startedAt) return { ...session, startedAt: endedAt, pauses: [] };
  return {
    ...session,
    pauses: endedAt > open.startedAt ? [...others, { ...open, endedAt }] : others,
  };
}

/** True while somebody is on a break and has not done anything in this session yet. */
export function hasNotBegun(session: Session): boolean {
  return isActive(session) && openPause(session)?.startedAt === session.startedAt;
}

/**
 * Ends the session. When it is paused, it ends at the moment of the pause:
 * what came after was not a break between two stretches of work, it was over.
 */
export function finishTimer(session: Session, at: number): Session {
  if (!isActive(session) || session.startedAt === null) return session;
  const open = openPause(session);
  const endedAt = Math.max(session.startedAt, open ? Math.min(at, open.startedAt) : at);
  return trimEnd({
    ...session,
    endedAt,
    pauses: clipPauses(session.pauses, session.startedAt, endedAt),
  });
}

/** Moves the start and the end. Breaks outside of the new times are cut off. */
export function withTimes(session: Session, startedAt: number, endedAt: number): Session {
  return { ...session, startedAt, endedAt, pauses: clipPauses(session.pauses, startedAt, endedAt) };
}

/** Sorts the breaks, joins the ones that touch, and cuts them to the given range. */
export function clipPauses(pauses: Pause[], from: number, to: number | null): Pause[] {
  const result: Pause[] = [];
  for (const pause of [...pauses].sort((a, b) => a.startedAt - b.startedAt)) {
    const startedAt = Math.max(pause.startedAt, from);
    const endedAt = to === null ? pause.endedAt : Math.min(pause.endedAt ?? to, to);
    if (endedAt !== null && endedAt <= startedAt) continue;
    const previous = result.at(-1);
    if (previous && (previous.endedAt === null || previous.endedAt >= startedAt)) {
      previous.endedAt =
        previous.endedAt === null || endedAt === null ? null : Math.max(previous.endedAt, endedAt);
    } else {
      result.push({ ...pause, startedAt, endedAt });
    }
  }
  return result;
}

/** Drops a break at the very end, so that the session ends with the last work. */
function trimEnd(session: Session): Session {
  const last = session.pauses.at(-1);
  if (session.endedAt === null || !last || last.endedAt !== session.endedAt) return session;
  return { ...session, endedAt: last.startedAt, pauses: session.pauses.slice(0, -1) };
}

/** The stretches of real work, without the breaks. */
export function workIntervals(session: Session, now: number): Interval[] {
  if (session.startedAt === null) return [];
  const end = session.endedAt ?? Math.max(now, session.startedAt);
  const intervals: Interval[] = [];
  let cursor = session.startedAt;
  for (const pause of clipPauses(session.pauses, session.startedAt, end)) {
    if (pause.startedAt > cursor) intervals.push([cursor, pause.startedAt]);
    cursor = pause.endedAt ?? end;
  }
  if (end > cursor) intervals.push([cursor, end]);
  return intervals;
}

/** What the clock measured, before any correction by hand. */
export function measuredSeconds(session: Session, now: number): number {
  return workIntervals(session, now).reduce((sum, [from, to]) => sum + (to - from) / 1000, 0);
}

/** The productive time of a session. A duration typed by hand always wins. */
export function productiveSeconds(session: Session, now: number): number {
  return session.fixedSeconds ?? measuredSeconds(session, now);
}

export function breakSeconds(session: Session, now: number): number {
  if (session.startedAt === null) return 0;
  const end = session.endedAt ?? Math.max(now, session.startedAt);
  return (end - session.startedAt) / 1000 - measuredSeconds(session, now);
}

/**
 * Splits the productive time over the days it happened on. A session from 23:00
 * to 01:00 gives one hour to each day. The database does the same for finished
 * sessions in the `session_days` view, and a test compares the two.
 */
export function secondsByDay(session: Session, timeZone: string, now: number): Map<Day, number> {
  if (session.entryDate !== null) {
    return new Map([[session.entryDate, session.fixedSeconds ?? 0]]);
  }
  const byDay = new Map<Day, number>();
  if (session.startedAt === null) return byDay;

  byDay.set(dayAt(session.startedAt, timeZone), 0);
  for (const [from, to] of workIntervals(session, now)) {
    let cursor = from;
    let day = dayAt(from, timeZone);
    while (cursor < to) {
      const nextDay = addDays(day, 1);
      const end = Math.min(to, startOfDay(nextDay, timeZone));
      byDay.set(day, (byDay.get(day) ?? 0) + (end - cursor) / 1000);
      cursor = end;
      day = nextDay;
    }
  }
  return session.fixedSeconds === null ? byDay : spread(byDay, session.fixedSeconds);
}

/** Shares a corrected duration between the days in proportion to the measured time. */
function spread(byDay: Map<Day, number>, seconds: number): Map<Day, number> {
  const measured = [...byDay.values()].reduce((sum, value) => sum + value, 0);
  const result = new Map<Day, number>();
  let passed = 0;
  let given = 0;
  for (const [day, value] of byDay) {
    passed += value;
    const upToHere = measured === 0 ? seconds : Math.round((seconds * passed) / measured);
    result.set(day, upToHere - given);
    given = upToHere;
  }
  return result;
}

const findPause = (session: Session | null, id: string) =>
  session?.pauses.find((pause) => pause.id === id);

/**
 * Joins two versions of a session which were changed on two devices. `base` is
 * the version both of them started from, when it is known.
 *
 * For the timer, what happened first counts. A laptop that wakes up may still show
 * a timer which the phone has finished hours ago, and pressing Finish there must
 * not add those hours. For everything else, a field that only one side touched
 * keeps that change, and this device wins when both sides did.
 *
 * `changedAt` is the moment of the last change on this device.
 */
export function mergeSessions(
  base: Session | null,
  local: Session,
  remote: Session,
  changedAt?: number,
): Session {
  const pick = <Key extends keyof Session>(key: Key): Session[Key] =>
    base !== null && local[key] === base[key] ? remote[key] : local[key];

  const wasRunning = base !== null && isActive(base);
  const lastBreak = base === null ? undefined : openPause(base);
  /** True when this side went on after the break that was still open in `base`. */
  const wentOn = (side: Session) =>
    lastBreak !== undefined && (findPause(side, lastBreak.id)?.endedAt ?? null) !== null;

  const ids = new Set([...remote.pauses, ...local.pauses].map((pause) => pause.id));
  const pauses = [...ids].flatMap((id): Pause[] => {
    const here = findPause(local, id);
    const there = findPause(remote, id);
    const before = findPause(base, id);
    if (here && there) {
      if (here.endedAt !== null && there.endedAt !== null && before?.endedAt === null) {
        // Both sides ended the same break. The work went on when the first one did.
        return [here.endedAt < there.endedAt ? here : there];
      }
      return [here.endedAt !== null && here.endedAt !== before?.endedAt ? here : there];
    }
    // One side finished during this break, and the other one went on after it.
    if (here && before && wentOn(local) && remote.endedAt !== null) return [here];
    if (there && before && wentOn(remote) && local.endedAt !== null) return [there];
    // It exists on one side only: either it is new there, or the other side removed it.
    return before ? [] : [(here ?? there)!];
  });

  const firstEnd = (): number | null => {
    if (!wasRunning) return pick("endedAt");
    if (local.endedAt === null) {
      // The other device finished during a break, but here the work is still going on.
      return wentOn(local) && !wentOn(remote) ? null : remote.endedAt;
    }
    if (wentOn(local) && !wentOn(remote) && remote.endedAt !== null) return local.endedAt;
    // Finish during a break means the beginning of that break. When the break was
    // already over on the other device, it means the moment of the press.
    const here = wentOn(remote) && !wentOn(local) ? (changedAt ?? local.endedAt) : local.endedAt;
    return remote.endedAt === null ? here : Math.min(here, remote.endedAt);
  };

  // A timer that is thrown away here may have been finished there. Keep that time.
  const finishedThere = wasRunning && remote.endedAt !== null && remote.deletedAt === null;

  const startedAt = pick("startedAt");
  const endedAt = firstEnd();
  return trimEnd({
    ...remote,
    source: pick("source"),
    categoryId: pick("categoryId"),
    note: pick("note"),
    entryDate: pick("entryDate"),
    fixedSeconds: pick("fixedSeconds"),
    deletedAt: finishedThere ? null : pick("deletedAt"),
    adjusted: local.adjusted || remote.adjusted,
    startedAt,
    endedAt,
    pauses: startedAt === null ? [] : clipPauses(pauses, startedAt, endedAt),
  });
}

/** True when the times of two versions are the same. */
export function sameTimes(a: Session, b: Session): boolean {
  const times = (session: Session) =>
    JSON.stringify([
      session.startedAt,
      session.endedAt,
      session.entryDate,
      session.fixedSeconds,
      session.deletedAt === null,
      session.pauses.map((pause) => [pause.startedAt, pause.endedAt]),
    ]);
  return times(a) === times(b);
}

/** True when two versions say the same thing. The version number does not count. */
export function sameContent(a: Session, b: Session): boolean {
  return (
    a.id === b.id &&
    a.source === b.source &&
    a.categoryId === b.categoryId &&
    a.note === b.note &&
    a.adjusted === b.adjusted &&
    sameTimes(a, b)
  );
}
