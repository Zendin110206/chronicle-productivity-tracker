import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TestDatabase } from "./database";

const TABLES = ["user_settings", "categories", "sessions", "session_pauses", "session_days"];

const FUNCTIONS = [
  "get_overview()",
  "get_history()",
  "save_session('{}')",
  "find_overlaps(null, now(), now())",
  "get_deleted_sessions()",
  "get_backup_page()",
  "sort_categories('{}')",
  "restore_backup('[]', '[]')",
  "is_owner()",
  "set_signups_open(true)",
];

// Older Supabase projects give everybody rights on new tables, and newer ones give
// none. The app has to work and stay closed in both.
describe.each([
  ["with generous defaults", true],
  ["with strict defaults", false],
])("privacy, %s", (_, generousDefaults) => {
  let database: TestDatabase;
  let owner: string;
  let other: string;
  const session = randomUUID();

  beforeAll(async () => {
    database = await TestDatabase.create({ generousDefaults });
    owner = await database.signUp("owner@example.com");
    await database.openSignups();
    other = await database.signUp("other@example.com");
    await database.as(owner, ({ rpc }) =>
      rpc("save_session", {
        p_session: {
          id: session,
          source: "timer",
          note: "private",
          started_at: "2026-12-20T01:00:00Z",
          ended_at: "2026-12-20T03:00:00Z",
          version: 0,
          pauses: [
            {
              id: randomUUID(),
              started_at: "2026-12-20T02:00:00Z",
              ended_at: "2026-12-20T02:10:00Z",
            },
          ],
        },
      }),
    );
  });

  afterAll(() => database.close());

  it("shows the owner their own data", async () => {
    await database.as(owner, async ({ query }) => {
      for (const table of TABLES) {
        const { rows } = await query(`select * from ${table}`);
        expect(rows.length, table).toBeGreaterThan(0);
      }
    });
  });

  it("shows nothing of it to another account", async () => {
    await database.as(other, async ({ query, rpc }) => {
      for (const table of TABLES) {
        const { rows } = await query(`select * from ${table} where user_id = $1`, [owner]);
        expect(rows, table).toEqual([]);
      }
      expect(await rpc("get_overview")).toMatchObject({ days: [], running: null });
      expect(await rpc("get_history")).toMatchObject({ days: [], more: false });
      expect(await rpc("get_backup_page")).toEqual([]);
      expect(await rpc("get_deleted_sessions")).toEqual([]);
      expect(
        await rpc("find_overlaps", {
          p_id: null,
          p_from: "2026-12-01T00:00:00Z",
          p_to: "2026-12-30T00:00:00Z",
        }),
      ).toEqual([]);
    });
  });

  it("does not let another account change anything", async () => {
    await database.as(other, async ({ query }) => {
      for (const statement of [
        "update sessions set note = 'mine' where user_id = $1",
        "delete from sessions where user_id = $1",
        "delete from session_pauses where user_id = $1",
        "update categories set name = 'mine' where user_id = $1",
        "update user_settings set display_name = 'mine' where user_id = $1",
      ]) {
        expect((await query(statement, [owner])).affectedRows, statement).toBe(0);
      }
    });
    await expect(
      database.as(other, ({ query }) =>
        query("insert into categories (user_id, name, color) values ($1, 'mine', 'red')", [owner]),
      ),
    ).rejects.toThrow("row-level security");
    await expect(
      database.as(other, ({ query }) => query("update sessions set user_id = $1", [owner])),
    ).resolves.toMatchObject({ affectedRows: 0 });
  });

  it("keeps two sessions with the same id apart", async () => {
    await database.as(other, ({ rpc }) =>
      rpc("save_session", {
        p_session: { id: session, source: "manual", entry_date: "2026-12-01", fixed_seconds: 60 },
      }),
    );
    const { rows } = await database.admin.query("select note from sessions where user_id = $1", [
      owner,
    ]);
    expect(rows).toEqual([{ note: "private" }]);
  });

  it("lets only the owner hear about changes", async () => {
    const heard = (user: string | null, topic: string) =>
      database.as(user, async ({ query }) => {
        await query("select set_config('realtime.topic', $1, true)", [topic]);
        return (
          await query("select event, payload from realtime.messages where topic = $1", [topic])
        ).rows;
      });
    const topic = `chronicle:${owner}`;
    expect(await heard(owner, topic)).toContainEqual({ event: "changed", payload: {} });
    expect(await heard(other, topic)).toEqual([]);
    await expect(heard(null, topic)).rejects.toThrow("permission denied");
  });

  it("gives visitors no access at all", async () => {
    for (const table of TABLES) {
      await expect(
        database.as(null, ({ query }) => query(`select * from ${table}`)),
        table,
      ).rejects.toThrow("permission denied");
    }
    for (const call of FUNCTIONS) {
      await expect(
        database.as(null, ({ query }) => query(`select ${call}`)),
        call,
      ).rejects.toThrow("permission denied");
    }
  });

  it("hides the helpers of the database", async () => {
    for (const user of [owner, null]) {
      await expect(
        database.as(user, ({ query }) => query("select * from private.instance")),
      ).rejects.toThrow("permission denied");
    }
  });
});
