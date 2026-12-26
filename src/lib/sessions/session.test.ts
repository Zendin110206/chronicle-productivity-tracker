import { describe, expect, it } from "vitest";
import {
  breakSeconds,
  finishTimer,
  isActive,
  isPaused,
  measuredSeconds,
  mergeSessions,
  pauseTimer,
  productiveSeconds,
  resumeTimer,
  sameContent,
  secondsByDay,
  startTimer,
  withTimes,
  type Session,
} from "./session";

const JAKARTA = "Asia/Jakarta";
const HOUR = 3600;

/** A clock time on 26 December 2026 in Jakarta. Hours after 24 are the next day. */
const at = (hours: number, minutes = 0, seconds = 0) =>
  Date.parse("2026-12-25T17:00:00Z") + (hours * HOUR + minutes * 60 + seconds) * 1000;

const running = (from: number) => startTimer({ id: "a", at: from });

describe("the timer", () => {
  it("does not count the break", () => {
    // The example from the plan: 08:00 to 11:30 with 30 minutes of rest is 3 hours.
    let session = running(at(8));
    session = pauseTimer(session, at(10), "p1");
    session = resumeTimer(session, at(10, 30));
    session = finishTimer(session, at(11, 30));
    expect(measuredSeconds(session, at(20))).toBe(3 * HOUR);
    expect(breakSeconds(session, at(20))).toBe(HOUR / 2);
    expect(isActive(session)).toBe(false);
  });

  it("keeps counting from the times, however long nobody looked at it", () => {
    const session = running(at(8));
    expect(measuredSeconds(session, at(8, 0, 1))).toBe(1);
    expect(measuredSeconds(session, at(15))).toBe(7 * HOUR);
  });

  it("stands still during a break", () => {
    const session = pauseTimer(running(at(8)), at(9), "p1");
    expect(isPaused(session)).toBe(true);
    expect(measuredSeconds(session, at(9))).toBe(HOUR);
    expect(measuredSeconds(session, at(23))).toBe(HOUR);
    expect(breakSeconds(session, at(10))).toBe(HOUR);
  });

  it("ignores a second press of the same button", () => {
    const paused = pauseTimer(running(at(8)), at(9), "p1");
    expect(pauseTimer(paused, at(9, 5), "p2")).toBe(paused);
    const resumed = resumeTimer(paused, at(10));
    expect(resumeTimer(resumed, at(11))).toBe(resumed);
    const finished = finishTimer(resumed, at(12));
    expect(finishTimer(finished, at(13))).toBe(finished);
    expect(pauseTimer(finished, at(13), "p3")).toBe(finished);
  });

  it("ends a paused session at the moment of the pause", () => {
    const paused = pauseTimer(running(at(8)), at(10), "p1");
    const finished = finishTimer(paused, at(19));
    expect(finished.endedAt).toBe(at(10));
    expect(finished.pauses).toEqual([]);
    expect(measuredSeconds(finished, at(20))).toBe(2 * HOUR);
  });

  it("survives a clock that jumps backwards", () => {
    const paused = pauseTimer(running(at(8)), at(7), "p1");
    expect(paused.pauses[0].startedAt).toBe(at(8));
    const resumed = resumeTimer(paused, at(6));
    expect(resumed.pauses).toEqual([]);
    expect(finishTimer(resumed, at(5)).endedAt).toBe(at(8));
    expect(measuredSeconds(resumed, at(7))).toBe(0);
  });

  it("can end earlier when somebody forgot to stop it", () => {
    let session = running(at(8));
    session = resumeTimer(pauseTimer(session, at(9), "p1"), at(9, 15));
    session = resumeTimer(pauseTimer(session, at(12), "p2"), at(13));
    const finished = finishTimer(session, at(11));
    expect(finished.endedAt).toBe(at(11));
    expect(finished.pauses).toHaveLength(1);
    expect(measuredSeconds(finished, at(20))).toBe(2.75 * HOUR);
  });
});

describe("corrections", () => {
  const finished = finishTimer(
    resumeTimer(pauseTimer(running(at(8)), at(9), "p1"), at(9, 30)),
    at(10),
  );

  it("lets a typed duration win over the measured one", () => {
    const corrected: Session = { ...finished, fixedSeconds: 3 * HOUR };
    expect(measuredSeconds(corrected, at(20))).toBe(1.5 * HOUR);
    expect(productiveSeconds(corrected, at(20))).toBe(3 * HOUR);
  });

  it("cuts breaks that no longer fit", () => {
    expect(withTimes(finished, at(8), at(9, 10)).pauses[0].endedAt).toBe(at(9, 10));
    expect(withTimes(finished, at(9, 15), at(10)).pauses[0].startedAt).toBe(at(9, 15));
    expect(withTimes(finished, at(7), at(8, 30)).pauses).toEqual([]);
  });
});

describe("days", () => {
  it("shares a session after midnight between both days", () => {
    const session = finishTimer(running(at(23)), at(25, 30));
    expect([...secondsByDay(session, JAKARTA, at(30))]).toEqual([
      ["2026-12-26", HOUR],
      ["2026-12-27", 1.5 * HOUR],
    ]);
  });

  it("takes a break over midnight out of the right days", () => {
    const session = finishTimer(
      resumeTimer(pauseTimer(running(at(22)), at(23, 30), "p1"), at(24, 45)),
      at(26),
    );
    expect([...secondsByDay(session, JAKARTA, at(30))]).toEqual([
      ["2026-12-26", 1.5 * HOUR],
      ["2026-12-27", 1.25 * HOUR],
    ]);
  });

  it("counts a running session until now", () => {
    expect([...secondsByDay(running(at(23)), JAKARTA, at(24, 10))]).toEqual([
      ["2026-12-26", HOUR],
      ["2026-12-27", 600],
    ]);
  });

  it("shares a corrected duration in proportion, without losing a second", () => {
    const session: Session = { ...finishTimer(running(at(23)), at(25)), fixedSeconds: 3601 };
    const seconds = [...secondsByDay(session, JAKARTA, at(30)).values()];
    expect(seconds).toEqual([1801, 1800]);
  });

  it("puts time without a clock on the day that was typed", () => {
    const session: Session = {
      ...running(at(8)),
      source: "manual",
      startedAt: null,
      entryDate: "2026-12-20",
      fixedSeconds: 2 * HOUR,
    };
    expect([...secondsByDay(session, JAKARTA, at(30))]).toEqual([["2026-12-20", 2 * HOUR]]);
  });

  it("changes with the time zone", () => {
    const session = finishTimer(running(at(23)), at(25));
    expect([...secondsByDay(session, "Asia/Tokyo", at(30))]).toEqual([["2026-12-27", 2 * HOUR]]);
  });
});

describe("two devices", () => {
  const base: Session = { ...running(at(8)), version: 1 };

  it("keeps a pause from the laptop when the phone finished the session", () => {
    const laptop = pauseTimer(base, at(9), "laptop");
    const phone: Session = { ...finishTimer(base, at(12)), version: 2 };
    const merged = mergeSessions(base, laptop, phone);
    expect(merged.endedAt).toBe(at(9));
    expect(merged.version).toBe(2);
    expect(measuredSeconds(merged, at(20))).toBe(HOUR);
  });

  it("keeps the note of one side and the category of the other", () => {
    const laptop: Session = { ...base, note: "Irodori 5" };
    const phone: Session = { ...base, categoryId: "japanese", version: 2 };
    expect(mergeSessions(base, laptop, phone)).toMatchObject({
      note: "Irodori 5",
      categoryId: "japanese",
      version: 2,
    });
  });

  it("does not bring back a break that one side removed", () => {
    const paused: Session = { ...pauseTimer(base, at(9), "p1"), version: 2 };
    const phone: Session = { ...resumeTimer(paused, at(9, 30)), version: 3 };
    expect(mergeSessions(paused, paused, phone).pauses).toEqual(phone.pauses);
    const removed: Session = { ...paused, pauses: [] };
    expect(mergeSessions(paused, removed, paused).pauses).toEqual([]);
  });

  it("lets this device win when the server copy came from a lost answer", () => {
    const sent: Session = { ...base, version: 1 };
    const local = pauseTimer({ ...base, version: 0 }, at(9), "p1");
    expect(mergeSessions(null, local, sent).pauses).toHaveLength(1);
    expect(sameContent(sent, { ...sent, version: 7 })).toBe(true);
    expect(sameContent(sent, local)).toBe(false);
  });
});
