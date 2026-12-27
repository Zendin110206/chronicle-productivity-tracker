import { describe, expect, it } from "vitest";
import { carryOver, phaseOf, startRhythm, takeBreak } from "./rhythm";
import {
  finishTimer,
  isPaused,
  measuredSeconds,
  pauseTimer,
  productiveSeconds,
  resumeTimer,
  startTimer,
  type Session,
} from "./session";
import { splitSession, switchTimer } from "./split";

const start = Date.parse("2026-12-26T01:00:00Z");
const at = (minutes: number) => start + minutes * 60_000;
const second = { id: "b", categoryId: "career" };
const begun = startTimer({ id: "a", at: start, categoryId: "japanese", note: "Irodori" });

/** An hour of work with ten minutes of break after the first forty. */
const hour = finishTimer(resumeTimer(pauseTimer(begun, at(40), "p"), at(50)), at(70));

describe("changing the category in the middle", () => {
  it("keeps what was done and goes on without a gap", () => {
    const { ended, next } = switchTimer(begun, at(40), second);
    expect(ended).toMatchObject({ categoryId: "japanese", endedAt: at(40) });
    expect(next).toMatchObject({ categoryId: "career", startedAt: at(40), endedAt: null });
  });

  it("does not count the break in which somebody changed it", () => {
    const { ended, next } = switchTimer(pauseTimer(begun, at(40), "p"), at(45), second);
    expect(ended.endedAt).toBe(at(40));
    expect(isPaused(next)).toBe(true);
    const later = resumeTimer(next, at(50));
    expect(later).toMatchObject({ startedAt: at(50), pauses: [] });
    expect(measuredSeconds(later, at(60))).toBe(600);
  });

  it("goes on with the same plan of work and breaks", () => {
    const paused = pauseTimer(begun, at(30), "p");
    const { ended, next } = switchTimer(paused, at(33), second);
    const plan = takeBreak(startRhythm("a", { focus: 30, rest: 10, total: 120 }), "p");
    const progress = carryOver(plan, ended, "b");
    expect(phaseOf(next, progress, at(34))).toMatchObject({ kind: "rest", left: 360 });
    const back = resumeTimer(next, at(40));
    expect(phaseOf(back, progress, at(45))).toEqual({ kind: "focus", left: 25 * 60 });
  });
});

describe("splitting a finished session", () => {
  const total = (parts: Session[]) =>
    parts.reduce((sum, part) => sum + productiveSeconds(part, 0), 0);

  it("gives each part its own time, and loses nothing", () => {
    const [first, rest] = splitSession(hour, 25 * 60, second);
    expect(first).toMatchObject({ id: "a", note: "Irodori", endedAt: at(25), pauses: [] });
    expect(rest).toMatchObject({ id: "b", categoryId: "career", note: "", startedAt: at(25) });
    expect(rest).toMatchObject({ endedAt: at(70), version: 0, source: "timer" });
    expect(rest.pauses).toHaveLength(1);
    expect(total([first, rest])).toBe(3600);
  });

  it("cuts at the break when that is where the first part ends", () => {
    const [first, rest] = splitSession(hour, 40 * 60, second);
    expect(first.endedAt).toBe(at(40));
    expect(rest).toMatchObject({ startedAt: at(50), pauses: [] });
    expect(total([first, rest])).toBe(3600);
  });

  it("also works for time without a clock, and for corrected time", () => {
    const typed: Session = {
      ...hour,
      source: "manual",
      startedAt: null,
      endedAt: null,
      entryDate: "2026-12-26",
      fixedSeconds: 7200,
      pauses: [],
    };
    expect(splitSession(typed, 1800, second).map((part) => part.fixedSeconds)).toEqual([
      1800, 5400,
    ]);
    const corrected: Session = { ...hour, fixedSeconds: 7200, adjusted: true };
    const [first, rest] = splitSession(corrected, 3600, second);
    expect([first.fixedSeconds, rest.fixedSeconds]).toEqual([3600, 3600]);
    expect(first.endedAt).toBe(at(30));
  });
});
