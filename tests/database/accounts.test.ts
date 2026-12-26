import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TestDatabase } from "./database";

let database: TestDatabase;

beforeEach(async () => {
  database = await TestDatabase.create();
});

afterEach(() => database.close());

describe("a new account", () => {
  it("starts with settings and six categories", async () => {
    const owner = await database.signUp("owner@example.com", {
      display_name: "  Zaenal ",
      time_zone: "Asia/Tokyo",
    });
    await database.as(owner, async ({ rpc }) => {
      const overview = await rpc<{
        settings: Record<string, unknown>;
        categories: { name: string }[];
        running: null;
        days: [];
      }>("get_overview");
      expect(overview.settings).toMatchObject({
        display_name: "Zaenal",
        time_zone: "Asia/Tokyo",
        week_starts_on: 1,
        streak_minimum_minutes: 15,
        heatmap_thresholds: [60, 120, 240],
      });
      expect(overview.categories.map((category) => category.name)).toEqual([
        "General Productivity",
        "Japanese Language",
        "University & Academic",
        "Capstone & Projects",
        "Career Development",
        "Personal Learning",
      ]);
      expect(overview.running).toBeNull();
      expect(overview.days).toEqual([]);
    });
  });

  it("falls back to Jakarta when the browser sends a strange time zone", async () => {
    const owner = await database.signUp("owner@example.com", { time_zone: "Mars/Olympus" });
    const { rows } = await database.as(owner, ({ query }) =>
      query("select time_zone from user_settings"),
    );
    expect(rows).toEqual([{ time_zone: "Asia/Jakarta" }]);
    await expect(
      database.as(owner, ({ query }) =>
        query("update user_settings set time_zone = 'Mars/Olympus'"),
      ),
    ).rejects.toThrow(/not recognized/);
  });
});

describe("sign-ups", () => {
  const isOpen = (user: string | null) =>
    database.as(user, ({ rpc }) => rpc<boolean>("signups_open"));

  it("close by themselves after the first account", async () => {
    expect(await isOpen(null)).toBe(true);
    await database.signUp("owner@example.com");
    expect(await isOpen(null)).toBe(false);
    await expect(database.signUp("stranger@example.com")).rejects.toThrow("Sign-ups are closed");
  });

  it("can be opened by the owner and by nobody else", async () => {
    const owner = await database.signUp("owner@example.com");
    await database.as(owner, ({ rpc }) => rpc("set_signups_open", { p_open: true }));
    const friend = await database.signUp("friend@example.com");

    expect(await database.as(owner, ({ rpc }) => rpc("is_owner"))).toBe(true);
    expect(await database.as(friend, ({ rpc }) => rpc("is_owner"))).toBe(false);
    await expect(
      database.as(friend, ({ rpc }) => rpc("set_signups_open", { p_open: false })),
    ).rejects.toThrow("Only the owner");

    await database.as(owner, ({ rpc }) => rpc("set_signups_open", { p_open: false }));
    await expect(database.signUp("third@example.com")).rejects.toThrow("Sign-ups are closed");
  });

  it("open again when the only account is gone", async () => {
    const owner = await database.signUp("owner@example.com");
    await database.admin.query("delete from auth.users where id = $1", [owner]);
    expect(await isOpen(null)).toBe(true);
    await database.signUp("owner@example.com");
    const { rows } = await database.admin.query("select user_id from user_settings");
    expect(rows).toHaveLength(1);
  });
});
