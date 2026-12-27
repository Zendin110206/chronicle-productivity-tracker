import {
  clipPauses,
  finishTimer,
  measuredSeconds,
  openPause,
  productiveSeconds,
  startTimer,
  workIntervals,
  type Session,
} from "./session";

/**
 * Ends a session and goes on with the next one at the same moment, for example when
 * somebody changes from one subject to another. During a break, the next session begins
 * with that break, so nothing counts before they are back.
 */
export function switchTimer(
  session: Session,
  at: number,
  next: { id: string; categoryId: string | null },
): { ended: Session; next: Session } {
  const pause = openPause(session);
  const ended = finishTimer(session, at);
  const begun = startTimer({ ...next, at: ended.endedAt ?? at });
  if (!pause) return { ended, next: begun };
  return { ended, next: { ...begun, pauses: [{ ...pause, startedAt: begun.startedAt! }] } };
}

/**
 * Cuts a finished session into two. The first part gets the given number of seconds, and
 * the second one the rest, so the total stays exactly the same. Both of them lie where
 * the work really was.
 */
export function splitSession(
  session: Session,
  seconds: number,
  second: { id: string; categoryId: string | null },
): [Session, Session] {
  const total = productiveSeconds(session, 0);
  const rest: Session = { ...session, ...second, note: "", version: 0 };
  const typed = session.fixedSeconds !== null;
  const lengths = {
    first: typed ? seconds : null,
    second: typed ? total - seconds : null,
  };
  if (session.startedAt === null) {
    return [
      { ...session, fixedSeconds: lengths.first },
      { ...rest, fixedSeconds: lengths.second },
    ];
  }

  // A corrected session has another length than the clock says. Then the cut is in proportion.
  const measured = measuredSeconds(session, 0);
  let left = Math.round((measured * seconds) / total);
  let cut = session.startedAt;
  let goesOn = session.startedAt;
  for (const [from, to] of workIntervals(session, 0)) {
    const length = (to - from) / 1000;
    if (left <= 0) {
      // The first part ended together with a block of work, so the break belongs to nobody.
      goesOn = from;
      break;
    }
    cut = Math.min(to, from + left * 1000);
    goesOn = cut;
    if (left < length) break;
    left -= length;
  }
  return [
    {
      ...session,
      endedAt: cut,
      fixedSeconds: lengths.first,
      pauses: clipPauses(session.pauses, session.startedAt, cut),
    },
    {
      ...rest,
      startedAt: goesOn,
      fixedSeconds: lengths.second,
      pauses: clipPauses(session.pauses, goesOn, session.endedAt),
    },
  ];
}
