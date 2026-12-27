import { measuredSeconds, openPause, type Session } from "./session";

/** Work and breaks in turns. All lengths are in minutes. */
export type Rhythm = {
  focus: number;
  rest: number;
  /** How much work is planned. Null means that it goes on until somebody stops. */
  total: number | null;
};

/**
 * How far a session has come with its rhythm. It only lives on the device that
 * started the session. The session itself just gets normal breaks.
 */
export type Progress = {
  sessionId: string;
  rhythm: Rhythm;
  /** Blocks of work that are over, with or without a break after them. */
  blocks: number;
  /** The break that the rhythm started. A break that somebody takes in between is their own. */
  breakId: string | null;
  /** True once the bell has rung at the end of that break. */
  called: boolean;
  /** Seconds of work in earlier sessions of the same plan, after a change of the category. */
  before?: number;
};

export type Phase =
  /** Time to work. `left` drops below zero while a break is overdue. */
  | { kind: "focus"; left: number }
  /** Time for a break. `left` drops below zero when it is over. */
  | { kind: "rest"; left: number; endsAt: number }
  /** Everything that was planned is done. */
  | { kind: "done" };

/** How many blocks of work there are, or null when there is no end. The last one may be shorter. */
export function blocksOf({ focus, total }: Rhythm): number | null {
  return total === null ? null : Math.ceil(total / focus);
}

/** The work, in seconds, after which a block ends. The first block is number 1. */
function endOfBlock({ focus, total }: Rhythm, block: number): number {
  return Math.min(block * focus, total ?? Infinity) * 60;
}

export function startRhythm(sessionId: string, rhythm: Rhythm): Progress {
  return { sessionId, rhythm, blocks: 0, breakId: null, called: false };
}

const workedSoFar = (session: Session, progress: Progress, now: number) =>
  (progress.before ?? 0) + measuredSeconds(session, now);

/** The plan goes on in the next session, for example with another subject. */
export function carryOver(progress: Progress, ended: Session, nextId: string): Progress {
  return { ...progress, sessionId: nextId, before: workedSoFar(ended, progress, 0) };
}

/** What the session should be doing right now, with the time that is left in seconds. */
export function phaseOf(session: Session, progress: Progress, now: number): Phase {
  const { rhythm, blocks, breakId } = progress;
  if (blocks >= (blocksOf(rhythm) ?? Infinity)) return { kind: "done" };
  const pause = openPause(session);
  if (pause && pause.id === breakId) {
    const endsAt = pause.startedAt + rhythm.rest * 60_000;
    return { kind: "rest", left: (endsAt - now) / 1000, endsAt };
  }
  const left = endOfBlock(rhythm, blocks + 1) - workedSoFar(session, progress, now);
  return { kind: "focus", left };
}

/** The block is over, and a break begins. */
export function takeBreak(progress: Progress, breakId: string): Progress {
  return { ...progress, blocks: progress.blocks + 1, breakId, called: false };
}

/** Somebody worked on through one or more breaks. The next one comes after the next block. */
export function skipBreaks(progress: Progress, session: Session, now: number): Progress {
  const { focus, total } = progress.rhythm;
  const worked = workedSoFar(session, progress, now) / 60;
  const isDone = total !== null && worked >= total;
  const blocks = isDone ? blocksOf(progress.rhythm)! : Math.floor(worked / focus);
  return { ...progress, blocks: Math.max(progress.blocks, blocks), breakId: null, called: false };
}

/** From the first minute of work to the last one, with the breaks in between. */
export function wholeLength(rhythm: Rhythm): number | null {
  const blocks = blocksOf(rhythm);
  return blocks === null ? null : rhythm.total! + (blocks - 1) * rhythm.rest;
}
