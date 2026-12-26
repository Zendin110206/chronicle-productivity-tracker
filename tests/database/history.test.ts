import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDatabase } from "./database";

type History = {
  more: boolean;
  days: {
    day: string;
    seconds: number;
    entries: { seconds: number; session: { note: string } }[];
  }[];
};

let database: TestDatabase;
let user: string;
let japanese: string;

beforeAll(async () => {
  database = await TestDatabase.create();
  user = await database.signUp("owner@example.com");
  await database.as(user, async ({ query, rpc }) => {
    japanese = (
      await query<{ id: string }>("select id from categories where name = 'Japanese Language'")
    ).rows[0].id;

    const add = (fields: Record<string, unknown>) =>
      rpc("save_session", {
        p_session: { id: randomUUID(), source: "timer", version: 0, ...fields },
      });

    await add({
      note: "Irodori に",
      category_id: japanese,
      started_at: "2026-12-24T01:00Z",
      ended_at: "2026-12-24T02:00Z",
    });
    // 23:00 to 01:00 in Jakarta.
    await add({ note: "late", started_at: "2026-12-24T16:00Z", ended_at: "2026-12-24T18:00Z" });
    await add({
      note: "100% done",
      started_at: "2026-12-22T01:00Z",
      ended_at: "2026-12-22T01:30Z",
      adjusted: true,
      fixed_seconds: 3600,
    });
    await add({ note: "typed", source: "manual", entry_date: "2026-12-22", fixed_seconds: 600 });
    await add({ note: "running now", started_at: new Date(Date.now() - 60_000).toISOString() });
  });
});

afterAll(() => database.close());

const history = (args: Record<string, unknown> = {}) =>
  database.as(user, ({ rpc }) => rpc<History>("get_history", args));

const notes = (result: History) =>
  result.days.map(({ day, entries }) => [day, ...entries.map((entry) => entry.session.note)]);

describe("the history", () => {
  it("lists days from new to old, with a late session on both days", async () => {
    const result = await history();
    expect(notes(result)).toEqual([
      ["2026-12-25", "late"],
      ["2026-12-24", "late", "Irodori に"],
      ["2026-12-22", "100% done", "typed"],
    ]);
    expect(result.days.map((day) => day.seconds)).toEqual([3600, 7200, 4200]);
    expect(result.more).toBe(false);
  });

  it("loads a few days at a time", async () => {
    const first = await history({ p_days: 2 });
    expect(first.more).toBe(true);
    expect(notes(first).map(([day]) => day)).toEqual(["2026-12-25", "2026-12-24"]);
    const next = await history({ p_days: 2, p_before: "2026-12-24" });
    expect(next.more).toBe(false);
    expect(notes(next).map(([day]) => day)).toEqual(["2026-12-22"]);
  });

  it("filters by date, category, and kind", async () => {
    expect(notes(await history({ p_from: "2026-12-23", p_to: "2026-12-24" }))).toHaveLength(1);
    expect(notes(await history({ p_category: japanese }))).toEqual([["2026-12-24", "Irodori に"]]);
    expect(notes(await history({ p_without_category: true, p_kind: "tracked" }))).toEqual([
      ["2026-12-25", "late"],
      ["2026-12-24", "late"],
    ]);
    expect(notes(await history({ p_kind: "adjusted" }))).toEqual([["2026-12-22", "100% done"]]);
    expect(notes(await history({ p_kind: "manual" }))).toEqual([["2026-12-22", "typed"]]);
  });

  it("searches notes and category names literally", async () => {
    expect(notes(await history({ p_search: "に" }))).toEqual([["2026-12-24", "Irodori に"]]);
    expect(notes(await history({ p_search: " japanese " }))).toHaveLength(1);
    expect(notes(await history({ p_search: "0%" }))).toHaveLength(1);
    expect(notes(await history({ p_search: "%" }))).toHaveLength(1);
    expect(notes(await history({ p_search: "nothing like this" }))).toEqual([]);
  });

  it("moves sessions to other days when the time zone changes", async () => {
    await database.as(user, async ({ query, rpc }) => {
      await query("update user_settings set time_zone = 'Asia/Tokyo'");
      const result = await rpc<History>("get_history");
      // Midnight in Tokyo is two hours earlier, so the late session is entirely on the 25th.
      expect(notes(result)[0]).toEqual(["2026-12-25", "late"]);
      expect(result.days[0].seconds).toBe(7200);
      await query("update user_settings set time_zone = 'Asia/Jakarta'");
    });
  });
});

describe("the overview", () => {
  it("adds up days and categories, without the running timer", async () => {
    const overview = await database.as(user, ({ rpc }) =>
      rpc<{ days: unknown[][]; running: { note: string } }>("get_overview"),
    );
    expect(overview.running.note).toBe("running now");
    const rows = overview.days.map(([day, category, ...numbers]) => [
      day,
      category === japanese,
      ...numbers,
    ]);
    expect(rows).toHaveLength(4);
    expect(rows).toEqual(
      expect.arrayContaining([
        ["2026-12-22", false, 4200, 2, 3600],
        ["2026-12-24", true, 3600, 1, 3600],
        ["2026-12-24", false, 3600, 1, 7200],
        ["2026-12-25", false, 3600, 0, 0],
      ]),
    );
  });
});

describe("smaller questions", () => {
  it("finds sessions that share time with a range", async () => {
    const find = (from: string, to: string) =>
      database.as(user, ({ rpc }) =>
        rpc<{ note: string }[]>("find_overlaps", { p_id: null, p_from: from, p_to: to }),
      );
    expect(await find("2026-12-24T01:30:00Z", "2026-12-24T17:00:00Z")).toMatchObject([
      { note: "Irodori に" },
      { note: "late" },
    ]);
    // Touching is not overlapping.
    expect(await find("2026-12-24T02:00:00Z", "2026-12-24T16:00:00Z")).toEqual([]);
  });

  it("hands out a backup in pages, without the running session", async () => {
    const page = (after: string | null) =>
      database.as(user, ({ rpc }) =>
        rpc<{ id: string }[]>("get_backup_page", { p_after: after, p_limit: 3 }),
      );
    const first = await page(null);
    const second = await page(first[2].id);
    expect([first.length, second.length]).toEqual([3, 1]);
    expect(new Set([...first, ...second].map((session) => session.id)).size).toBe(4);
  });
});
