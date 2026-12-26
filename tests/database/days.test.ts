import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { secondsByDay, type Pause, type Session } from "@/lib/sessions/session";
import { toRow } from "@/lib/sessions/wire";
import { TestDatabase } from "./database";

/** A small random generator with a fixed seed, so that a failure can be repeated. */
function randomFrom(seed: number) {
  let state = seed;
  return (min: number, max: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return min + (state % (max - min + 1));
  };
}

function randomSession(random: ReturnType<typeof randomFrom>, around: number): Session {
  const startedAt = around + random(-40, 40) * 3_600_000 + random(0, 3599) * 1000;
  const length = random(0, 9) === 0 ? random(0, 5) : random(60, 40 * 3600);
  const pauses: Pause[] = [];
  let cursor = random(1, 7200);
  while (cursor < length && pauses.length < 4) {
    const end = Math.min(length, cursor + random(1, 5 * 3600));
    pauses.push({
      id: randomUUID(),
      startedAt: startedAt + cursor * 1000,
      endedAt: startedAt + end * 1000,
    });
    cursor = end + random(1, 4 * 3600);
  }
  return {
    id: randomUUID(),
    source: "timer",
    categoryId: null,
    note: "",
    startedAt,
    endedAt: startedAt + length * 1000,
    entryDate: null,
    fixedSeconds: random(0, 2) === 0 ? random(1, 86_400) : null,
    pauses,
    adjusted: false,
    deletedAt: null,
    version: 0,
  };
}

let database: TestDatabase;
let user: string;

beforeAll(async () => {
  database = await TestDatabase.create();
  user = await database.signUp("owner@example.com");
});

afterAll(() => database.close());

// Jakarta has no daylight saving time. The others change their clocks around the given date.
const places = [
  ["Asia/Jakarta", "2026-03-01T12:00:00Z"],
  ["Europe/Berlin", "2026-03-29T01:00:00Z"],
  ["Europe/Berlin", "2025-10-26T01:00:00Z"],
  ["America/New_York", "2026-03-08T07:00:00Z"],
  ["Africa/Cairo", "2025-04-24T22:00:00Z"],
  ["America/Havana", "2024-11-03T05:00:00Z"],
  ["Asia/Kathmandu", "2026-03-01T12:00:00Z"],
] as const;

describe("splitting sessions into days", () => {
  it.each(places)("gives the same seconds here and in the database: %s, %s", async (zone, date) => {
    const random = randomFrom(Date.parse(date) / 1000);
    const sessions = Array.from({ length: 60 }, () => randomSession(random, Date.parse(date)));

    const stored = await database.as(user, async ({ query, rpc }) => {
      await query("delete from sessions");
      await query("update user_settings set time_zone = $1", [zone]);
      for (const session of sessions) await rpc("save_session", { p_session: toRow(session) });
      return (
        await query<{ session_id: string; day: string; seconds: number; session_seconds: number }>(
          "select session_id, day::text, seconds, session_seconds from session_days order by day",
        )
      ).rows;
    });

    for (const session of sessions) {
      const rows = stored.filter((row) => row.session_id === session.id);
      const here = [...secondsByDay(session, zone, Date.now())].filter(
        ([, seconds], index) => index === 0 || seconds > 0,
      );
      expect(rows.map((row) => [row.day, row.seconds])).toEqual(here);
      const total = here.reduce((sum, [, seconds]) => sum + seconds, 0);
      expect(rows[0].session_seconds).toBe(total);
    }
  });
});
