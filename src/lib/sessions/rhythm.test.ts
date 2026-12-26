import { describe, expect, it } from "vitest";
import { blocksOf, phaseOf, skipBreaks, startRhythm, takeBreak, wholeLength } from "./rhythm";
import { finishTimer, measuredSeconds, pauseTimer, resumeTimer, startTimer } from "./session";

const MINUTE = 60_000;
const start = Date.parse("2026-12-26T01:00:00Z");
const at = (minutes: number) => start + minutes * MINUTE;
const rhythm = { focus: 30, rest: 10, total: 120 };

describe("a rhythm of work and breaks", () => {
  it("fits two hours of work into four blocks", () => {
    expect(blocksOf(rhythm)).toBe(4);
    expect(wholeLength(rhythm)).toBe(150);
    // The last block is only as long as it has to be.
    expect(blocksOf({ focus: 50, rest: 10, total: 120 })).toBe(3);
    expect(wholeLength({ focus: 50, rest: 10, total: 120 })).toBe(140);
    expect(wholeLength({ focus: 50, rest: 10, total: null })).toBeNull();
  });

  it("goes from work to break and back, until everything is done", () => {
    let session = startTimer({ id: "a", at: start });
    let progress = startRhythm("a", rhythm);
    let now = 0;
    for (let block = 1; block <= 4; block += 1) {
      expect(phaseOf(session, progress, at(now + 12))).toEqual({ kind: "focus", left: 18 * 60 });
      now += 30;
      session = pauseTimer(session, at(now), `break-${block}`);
      progress = takeBreak(progress, `break-${block}`);
      if (block === 4) break;
      expect(phaseOf(session, progress, at(now + 4))).toMatchObject({ kind: "rest", left: 360 });
      expect(phaseOf(session, progress, at(now + 11))).toMatchObject({ kind: "rest", left: -60 });
      now += 10;
      session = resumeTimer(session, at(now));
    }
    expect(phaseOf(session, progress, at(now + 5))).toEqual({ kind: "done" });
    expect(measuredSeconds(finishTimer(session, at(now + 5)), at(now + 5))).toBe(120 * 60);
  });

  it("waits during a break that somebody takes in between", () => {
    const progress = startRhythm("a", rhythm);
    let session = pauseTimer(startTimer({ id: "a", at: start }), at(20), "phone call");
    expect(phaseOf(session, progress, at(28))).toEqual({ kind: "focus", left: 600 });
    session = resumeTimer(session, at(28));
    expect(phaseOf(session, progress, at(30))).toEqual({ kind: "focus", left: 480 });
  });

  it("knows how late a break is, and lets people work on", () => {
    const session = startTimer({ id: "a", at: start });
    const progress = startRhythm("a", rhythm);
    expect(phaseOf(session, progress, at(36))).toEqual({ kind: "focus", left: -360 });
    const later = skipBreaks(progress, session, at(65));
    expect(later.blocks).toBe(2);
    expect(phaseOf(session, later, at(65))).toEqual({ kind: "focus", left: 25 * 60 });
    expect(phaseOf(session, skipBreaks(progress, session, at(121)), at(121)).kind).toBe("done");
  });
});
