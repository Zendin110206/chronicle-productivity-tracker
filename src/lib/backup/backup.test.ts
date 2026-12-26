import { describe, expect, it } from "vitest";
import type { Category } from "../categories";
import {
  finishTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  type Session,
} from "../sessions/session";
import { DEFAULT_SETTINGS } from "../settings";
import { createBackup, parseBackup, summarizeBackup } from "./backup";
import { toCsv } from "./csv";

const zone = "Asia/Jakarta";
const at = (text: string) => Date.parse(`2026-12-${text}+07:00`);
const id = (digit: number) => `${String(digit).repeat(8)}-0000-4000-8000-000000000000`;

const categories: Category[] = [
  { id: id(9), name: 'Japanese, "N4"', color: "red", archived: false },
];

const timed: Session = {
  ...finishTimer(
    resumeTimer(
      pauseTimer(startTimer({ id: id(1), at: at("25T23:00:00") }), at("26T00:30:00"), id(7)),
      at("26T00:45:00"),
    ),
    at("26T01:00:00"),
  ),
  categoryId: id(9),
  note: "助詞の「に」",
};
const typed: Session = {
  ...startTimer({ id: id(2), at: 0 }),
  source: "manual",
  startedAt: null,
  entryDate: "2026-12-20",
  fixedSeconds: 5400,
  note: "=1+1",
};
const running = startTimer({ id: id(3), at: at("26T08:00:00") });

const backup = () =>
  createBackup({
    settings: DEFAULT_SETTINGS,
    categories,
    sessions: [timed, typed, running],
    now: at("26T09:00:00"),
  });

describe("a backup file", () => {
  it("comes back exactly as it was written", () => {
    const written = backup();
    expect(parseBackup(JSON.stringify(written))).toEqual(written);
    expect(written.sessions).toHaveLength(2);
    expect(summarizeBackup(written, zone)).toEqual({
      sessions: 2,
      categories: 1,
      seconds: 6300 + 5400,
      from: "2026-12-20",
      to: "2026-12-25",
    });
  });

  it("says what is wrong with other files", () => {
    const broken = backup();
    broken.sessions[0].ended_at = null;
    const cases: [string, RegExp][] = [
      ["Date,Start,End", /not a backup file/],
      ["{}", /does not come from Chronicle/],
      [JSON.stringify({ ...backup(), version: 2 }), /newer version/],
      [JSON.stringify(broken), /damaged at sessions.0/],
      ["null", /does not come from Chronicle/],
    ];
    for (const [text, message] of cases) expect(() => parseBackup(text), text).toThrow(message);
  });
});

describe("the CSV file", () => {
  const lines = toCsv([timed, typed, running], categories, zone).split("\r\n");

  it("starts with the mark that Excel needs for Japanese letters", () => {
    expect(lines[0]).toBe(
      "\uFEFFDate,Start,End date,End,Category,Productive time,Hours,Break,Kind,Note",
    );
  });

  it("has one line per finished session, oldest first", () => {
    expect(lines.slice(1)).toEqual([
      "2026-12-20,,,,No category,01:30:00,1.50,,Manual,'=1+1",
      '2026-12-25,23:00,2026-12-26,01:00,"Japanese, ""N4""",01:45:00,1.75,00:15:00,Tracked,助詞の「に」',
      "",
    ]);
  });
});
