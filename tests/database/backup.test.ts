import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TestDatabase } from "./database";

type Result = { categories: number; sessions: number; skipped: number };

const oldJapanese = randomUUID();
const piano = randomUUID();

const categories = [
  { id: oldJapanese, name: "japanese language", color: "red", archived: false },
  { id: piano, name: "Piano", color: "blue", archived: true },
];

const sessions = [
  {
    id: randomUUID(),
    source: "timer",
    category_id: oldJapanese,
    note: "Irodori に",
    started_at: "2026-12-20T01:00:00Z",
    ended_at: "2026-12-20T03:00:00Z",
    entry_date: null,
    fixed_seconds: null,
    adjusted: false,
    pauses: [{ started_at: "2026-12-20T02:00:00Z", ended_at: "2026-12-20T02:30:00Z" }],
  },
  {
    id: randomUUID(),
    source: "manual",
    category_id: piano,
    note: "",
    started_at: null,
    ended_at: null,
    entry_date: "2026-12-21",
    fixed_seconds: 1800,
    adjusted: false,
    pauses: [],
  },
];

let database: TestDatabase;
let user: string;

beforeEach(async () => {
  database = await TestDatabase.create();
  user = await database.signUp("owner@example.com");
});

afterEach(() => database.close());

const restore = (account = user) =>
  database.as(account, ({ rpc }) =>
    rpc<Result>("restore_backup", {
      p_categories: JSON.stringify(categories),
      p_sessions: JSON.stringify(sessions),
    }),
  );

const days = (account = user) =>
  database.as(
    account,
    async ({ query }) =>
      (
        await query<{ day: string; seconds: number; name: string }>(
          `select d.day::text, d.seconds, c.name
           from session_days d left join categories c on c.id = d.category_id
           order by d.day`,
        )
      ).rows,
  );

describe("restoring a backup", () => {
  it("brings back sessions, breaks, and categories", async () => {
    expect(await restore()).toEqual({ categories: 1, sessions: 2, skipped: 0 });
    expect(await days()).toEqual([
      { day: "2026-12-20", seconds: 5400, name: "Japanese Language" },
      { day: "2026-12-21", seconds: 1800, name: "Piano" },
    ]);
  });

  it("gives unused categories the look from the file, and leaves the others alone", async () => {
    const look = () =>
      database.as(user, async ({ query }) => {
        const { rows } = await query<{ name: string; color: string; archived: boolean }>(
          "select name, color, archived_at is not null as archived from categories order by position, name",
        );
        return rows;
      });
    const file = [
      { id: randomUUID(), name: "Career Development", color: "pink", archived: false },
      { id: randomUUID(), name: "Personal Learning", color: "teal", archived: true },
    ];
    const run = () =>
      database.as(user, ({ rpc }) =>
        rpc("restore_backup", {
          p_categories: JSON.stringify(file),
          p_sessions: JSON.stringify([{ ...sessions[1], category_id: file[0].id }]),
        }),
      );
    await run();
    expect((await look()).slice(0, 2)).toEqual([
      { name: "Career Development", color: "pink", archived: false },
      { name: "General Productivity", color: "green", archived: false },
    ]);
    expect(await look()).toContainEqual({
      name: "Personal Learning",
      color: "teal",
      archived: true,
    });

    await database.as(user, ({ query }) =>
      query("update categories set color = 'blue' where name = 'Career Development'"),
    );
    await run();
    expect(await look()).toContainEqual({
      name: "Career Development",
      color: "blue",
      archived: false,
    });
  });

  it("changes nothing the second time", async () => {
    await restore();
    const before = await days();
    expect(await restore()).toEqual({ categories: 0, sessions: 0, skipped: 2 });
    expect(await days()).toEqual(before);
    const { rows } = await database.admin.query("select id from session_pauses");
    expect(rows).toHaveLength(1);
  });

  it("brings back a session that was deleted by mistake", async () => {
    await restore();
    await database.admin.exec("update sessions set deleted_at = now() where source = 'timer'");
    expect(await days()).toHaveLength(1);
    expect(await restore()).toEqual({ categories: 0, sessions: 1, skipped: 1 });
    expect(await days()).toHaveLength(2);
  });

  it("uses a category of the account when the file does not describe it", async () => {
    await database.as(user, async ({ query, rpc }) => {
      const { rows } = await query<{ id: string }>(
        "select id from categories where color = 'teal'",
      );
      await rpc("restore_backup", {
        p_categories: "[]",
        p_sessions: JSON.stringify([
          { ...sessions[1], category_id: rows[0].id },
          { ...sessions[0], category_id: randomUUID() },
        ]),
      });
    });
    expect((await days()).map((day) => day.name)).toEqual([null, "Personal Learning"]);
  });

  it("works for a second account in the same database", async () => {
    await restore();
    await database.openSignups();
    const friend = await database.signUp("friend@example.com");
    expect(await restore(friend)).toEqual({ categories: 1, sessions: 2, skipped: 0 });
    expect(await days(friend)).toEqual(await days());
  });
});

describe("a long history", () => {
  it("stays quick, with and without statistics", async () => {
    const many = Array.from({ length: 1500 }, (_, index) => ({
      ...sessions[0],
      id: randomUUID(),
      category_id: null,
      started_at: new Date(Date.UTC(2024, 0, 1 + index / 2, 2 + (index % 2) * 5)).toISOString(),
      ended_at: new Date(Date.UTC(2024, 0, 1 + index / 2, 4 + (index % 2) * 5)).toISOString(),
      pauses: [],
    }));
    await database.as(user, ({ rpc }) =>
      rpc("restore_backup", { p_categories: "[]", p_sessions: JSON.stringify(many) }),
    );
    const measure = async () => {
      const start = performance.now();
      const history = await database.as(user, ({ rpc }) =>
        rpc<{ days: unknown[] }>("get_history", { p_days: 14 }),
      );
      expect(history.days).toHaveLength(14);
      return performance.now() - start;
    };
    // It took 10 to 45 seconds before the days were computed only once.
    expect(await measure()).toBeLessThan(3000);
    await database.admin.exec("analyze");
    expect(await measure()).toBeLessThan(3000);
  });
});
