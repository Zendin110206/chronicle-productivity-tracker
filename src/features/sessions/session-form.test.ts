import { describe, expect, it } from "vitest";
import {
  finishTimer,
  pauseTimer,
  productiveSeconds,
  resumeTimer,
  startTimer,
} from "@/lib/sessions/session";
import { emptyForm, errorsOf, formOf, sessionOf, timesOf } from "./session-form";

const timeZone = "Asia/Jakarta";
const at = (text: string) => Date.parse(`2026-12-${text}+07:00`);
const context = { timeZone, now: at("26T20:00:00") };

const tracked = finishTimer(
  resumeTimer(
    pauseTimer(startTimer({ id: "a", at: at("26T08:12:34") }), at("26T09:00:10"), "p"),
    at("26T09:10:10"),
  ),
  at("26T10:45:59"),
);

describe("a new session", () => {
  it("only knows a length, without a made-up start", () => {
    const form = { ...emptyForm("2026-12-25", null), duration: 150, note: "  FTM  " };
    expect(errorsOf(form, null, context)).toEqual({});
    expect(sessionOf(form, null, "new", context)).toMatchObject({
      id: "new",
      source: "manual",
      startedAt: null,
      entryDate: "2026-12-25",
      fixedSeconds: 9000,
      note: "FTM",
    });
  });

  it("goes over midnight when the end is earlier than the start", () => {
    const form = { ...emptyForm("2026-12-25", null), mode: "times" as const, start: 1410, end: 60 };
    expect(timesOf(form, null, timeZone)).toEqual({
      from: at("25T23:30:00"),
      to: at("26T01:00:00"),
    });
    expect(productiveSeconds(sessionOf(form, null, "new", context), context.now)).toBe(5400);
  });

  it("explains what is missing", () => {
    const form = emptyForm("2026-12-25", null);
    expect(errorsOf(form, null, context)).toHaveProperty("duration");
    expect(errorsOf({ ...form, duration: 1500 }, null, context).duration).toMatch(/24 hours/);
    expect(errorsOf({ ...form, day: "2026-12-27", duration: 5 }, null, context)).toHaveProperty(
      "day",
    );
    expect(errorsOf({ ...form, mode: "times" }, null, context)).toMatchObject({
      start: expect.any(String),
      end: expect.any(String),
    });
    const later = { ...form, mode: "times" as const, day: "2026-12-26", start: 1140, end: 1260 };
    expect(errorsOf(later, null, context).end).toMatch(/not come yet/);
    const nothing = { ...form, mode: "times" as const, start: 510, end: 510 };
    expect(errorsOf(nothing, null, context).end).toMatch(/the same/);
  });
});

describe("an edited session", () => {
  it("keeps every second when only the note changes", () => {
    const form = { ...formOf(tracked, context), note: "Irodori 5" };
    expect(errorsOf(form, tracked, context)).toEqual({});
    expect(sessionOf(form, tracked, "a", context)).toEqual({ ...tracked, note: "Irodori 5" });
  });

  it("marks a tracked session as adjusted when its time changes", () => {
    const form = { ...formOf(tracked, context), end: 630 };
    const session = sessionOf(form, tracked, "a", context);
    expect(session).toMatchObject({ adjusted: true, endedAt: at("26T10:30:00"), source: "timer" });
    expect(session.startedAt).toBe(tracked.startedAt);
    expect(session.pauses).toHaveLength(1);
  });

  it("can say three hours although the clock measured less", () => {
    const form = { ...formOf(tracked, context), corrected: true, duration: 180 };
    const session = sessionOf(form, tracked, "a", context);
    expect(session).toMatchObject({
      adjusted: true,
      fixedSeconds: 10_800,
      startedAt: tracked.startedAt,
      endedAt: tracked.endedAt,
    });
    // Taking the correction back brings the measured time back.
    const undone = sessionOf(
      { ...formOf(session, context), corrected: false },
      session,
      "a",
      context,
    );
    expect(productiveSeconds(undone, context.now)).toBe(productiveSeconds(tracked, context.now));
  });

  it("keeps the clock times when only the length is corrected", () => {
    const form = { ...formOf(tracked, context), mode: "duration" as const, duration: 180 };
    expect(sessionOf(form, tracked, "a", context)).toEqual({
      ...tracked,
      fixedSeconds: 10_800,
      adjusted: true,
    });
    const untouched = { ...formOf(tracked, context), mode: "duration" as const };
    expect(sessionOf(untouched, tracked, "a", context)).toEqual(tracked);
  });

  it("moves the breaks along when only the day changes", () => {
    for (const mode of ["times", "duration"] as const) {
      const form = { ...formOf(tracked, context), mode, day: "2026-12-24" };
      expect(errorsOf(form, tracked, context)).toEqual({});
      const session = sessionOf(form, tracked, "a", context);
      expect(session.startedAt).toBe(at("24T08:12:34"));
      expect(session).toMatchObject({ endedAt: at("24T10:45:59"), adjusted: true });
      expect(productiveSeconds(session, 0)).toBe(productiveSeconds(tracked, 0));
    }
  });

  it("does not turn a session within one minute into a whole day", () => {
    const short = finishTimer(startTimer({ id: "c", at: at("26T08:12:05") }), at("26T08:12:50"));
    const form = { ...formOf(short, context), day: "2026-12-25" };
    expect(errorsOf(form, short, context)).toEqual({});
    expect(productiveSeconds(sessionOf(form, short, "c", context), 0)).toBe(45);
  });

  it("puts a typed end before the start on the next day, also for an old session", () => {
    const form = { ...formOf(tracked, context), day: "2026-12-25", start: 1380 };
    expect(sessionOf(form, tracked, "a", context)).toMatchObject({
      startedAt: at("25T23:00:00"),
      endedAt: at("26T10:45:00"),
    });
  });

  it("turns a typed session with times into a plain length when that is wanted", () => {
    const typed = sessionOf(
      { ...emptyForm("2026-12-25", null), mode: "times", start: 480, end: 600 },
      null,
      "d",
      context,
    );
    const form = { ...formOf(typed, context), mode: "duration" as const };
    expect(sessionOf(form, typed, "d", context)).toMatchObject({
      startedAt: null,
      entryDate: "2026-12-25",
      fixedSeconds: 7200,
      adjusted: false,
    });
  });

  it("leaves a session of more than a day alone until its times change", () => {
    const forgotten = finishTimer(
      startTimer({ id: "b", at: at("24T22:00:00") }),
      at("26T07:30:00"),
    );
    const form = formOf(forgotten, context);
    expect(sessionOf(form, forgotten, "b", context).endedAt).toBe(forgotten.endedAt);
    expect(sessionOf({ ...form, end: 1425 }, forgotten, "b", context).endedAt).toBe(
      at("24T23:45:00"),
    );
  });
});
