import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  daysInMonth,
  eachDay,
  isDay,
  startOfWeek,
  weekdayOf,
} from "./days";
import {
  countOf,
  formatChange,
  formatClock,
  formatDay,
  formatDuration,
  formatLeft,
  formatPastDay,
  formatTime,
  parseTime,
  spokenDuration,
} from "./format";
import { dayAt, instantOf, isTimeZone, minutesOfDay, startOfDay } from "./zone";

const at = (iso: string) => Date.parse(iso);

describe("calendar days", () => {
  it("moves over month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-26", "2027-01-02")).toBe(7);
    expect(eachDay("2026-12-30", "2027-01-02")).toHaveLength(4);
    expect(eachDay("2027-01-02", "2026-12-30")).toEqual([]);
  });

  it("keeps the day of the month when it can", () => {
    expect(addMonths("2026-12-26", 1)).toBe("2027-01-26");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2028-02-29", -12)).toBe("2027-02-28");
    expect(daysInMonth("2028-02-10")).toBe(29);
  });

  it("starts the week on the chosen day", () => {
    expect(weekdayOf("2026-12-26")).toBe(6);
    expect(startOfWeek("2026-12-26", 1)).toBe("2026-12-21");
    expect(startOfWeek("2026-12-27", 1)).toBe("2026-12-21");
    expect(startOfWeek("2026-12-27", 0)).toBe("2026-12-27");
    expect(startOfWeek("2026-12-26", 6)).toBe("2026-12-26");
  });

  it("recognises real dates only", () => {
    expect(isDay("2026-12-26")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("26-12-2026")).toBe(false);
  });
});

describe("time zones", () => {
  it("puts an instant on the right day in Jakarta", () => {
    expect(dayAt(at("2026-12-26T16:59:59Z"), "Asia/Jakarta")).toBe("2026-12-26");
    expect(dayAt(at("2026-12-26T17:00:00Z"), "Asia/Jakarta")).toBe("2026-12-27");
    expect(startOfDay("2026-12-27", "Asia/Jakarta")).toBe(at("2026-12-26T17:00:00Z"));
    expect(minutesOfDay(at("2026-12-26T01:30:00Z"), "Asia/Jakarta")).toBe(510);
    expect(instantOf("2026-12-26", 510, "Asia/Jakarta")).toBe(at("2026-12-26T01:30:00Z"));
  });

  it("handles days of 23 and 25 hours", () => {
    const hours = (day: string, zone: string) =>
      (startOfDay(addDays(day, 1), zone) - startOfDay(day, zone)) / 3_600_000;
    expect(hours("2026-03-29", "Europe/Berlin")).toBe(23);
    expect(hours("2026-10-25", "Europe/Berlin")).toBe(25);
    expect(hours("2026-12-26", "Europe/Berlin")).toBe(24);
  });

  it("reads skipped and repeated clock times like PostgreSQL does", () => {
    // 02:30 does not exist on 8 March 2026 in New York, and 01:30 happens twice on 1 November.
    expect(instantOf("2026-03-08", 150, "America/New_York")).toBe(at("2026-03-08T07:30:00Z"));
    expect(instantOf("2026-11-01", 90, "America/New_York")).toBe(at("2026-11-01T06:30:00Z"));
  });

  it("gives every instant to exactly one day, also when midnight comes twice", () => {
    // Havana turns the clock back from 01:00 to 00:00 on 3 November 2024.
    const zone = "America/Havana";
    const midnight = startOfDay("2024-11-03", zone);
    expect(dayAt(midnight, zone)).toBe("2024-11-03");
    expect(dayAt(midnight - 1000, zone)).toBe("2024-11-02");
    expect(dayAt(midnight - 1_800_000, zone)).toBe("2024-11-02");
  });

  it("knows which zones exist", () => {
    expect(isTimeZone("Asia/Tokyo")).toBe(true);
    expect(isTimeZone("Asia/Pasuruan")).toBe(false);
  });
});

describe("formatting", () => {
  it("writes durations without rounding up", () => {
    expect(formatClock(12_258)).toBe("03:24:18");
    expect(formatClock(360_000)).toBe("100:00:00");
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(59)).toBe("59s");
    expect(formatDuration(3_599)).toBe("59m");
    expect(formatDuration(7_200)).toBe("2h");
    expect(formatDuration(12_258)).toBe("3h 24m");
    expect(formatDuration(4_000_000)).toBe("1,111h 6m");
    expect(spokenDuration(3_660)).toBe("1 hour 1 minute");
    expect(spokenDuration(0)).toBe("no time");
  });

  it("rounds up what is still missing", () => {
    expect(formatLeft(5_396)).toBe("1h 30m");
    expect(formatLeft(3_600)).toBe("1h");
    expect(formatLeft(1)).toBe("1m");
  });

  it("knows one from many", () => {
    expect(countOf(1, "session")).toBe("1 session");
    expect(countOf(0, "day")).toBe("0 days");
    expect(countOf(1_204, "hour")).toBe("1,204 hours");
  });

  it("writes days and times", () => {
    expect(formatTime(at("2026-12-26T01:05:00Z"), "Asia/Jakarta")).toBe("08:05");
    expect(formatDay("2026-12-26")).toBe("Sat, 26 Dec");
    expect(formatDay("2026-12-26", "long")).toBe("Saturday, 26 December");
    expect(formatPastDay("2026-11-10", "2026-12-26")).toBe("Tue, 10 Nov");
    expect(formatPastDay("2025-11-10", "2026-12-26")).toBe("10 Nov 2025");
    expect(formatChange(0.233)).toBe("+23%");
    expect(formatChange(-0.051)).toBe("−5%");
    expect(formatChange(0)).toBe("0%");
  });

  it("reads clock times the way people type them", () => {
    const cases: [string, number | null][] = [
      ["8", 480],
      ["08:30", 510],
      ["8.30", 510],
      ["830", 510],
      ["0830", 510],
      ["23:59", 1439],
      ["8:30 pm", 1230],
      ["12am", 0],
      ["12 pm", 720],
      ["24:00", null],
      ["8:75", null],
      ["13 pm", null],
      ["soon", null],
      ["", null],
    ];
    for (const [text, minutes] of cases) expect(parseTime(text), text).toBe(minutes);
  });
});
