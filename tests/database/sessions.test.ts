import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  finishTimer,
  measuredSeconds,
  pauseTimer,
  resumeTimer,
  sameContent,
  startTimer,
  type Session,
} from "@/lib/sessions/session";
import { sessionSchema, toRow, type SessionRow } from "@/lib/sessions/wire";
import { TestDatabase } from "./database";

type Answer = { outcome: "saved" | "conflict" | "already_running"; session: SessionRow };

const HOUR = 3_600_000;
const today = Math.floor(Date.now() / 1000) * 1000;

let database: TestDatabase;
let user: string;

beforeAll(async () => {
  database = await TestDatabase.create();
  user = await database.signUp("owner@example.com");
});

beforeEach(() => database.admin.exec("delete from sessions"));

afterAll(() => database.close());

async function save(session: Session) {
  const answer = await database.as(user, ({ rpc }) =>
    rpc<Answer>("save_session", { p_session: toRow(session) }),
  );
  return { outcome: answer.outcome, session: sessionSchema.parse(answer.session) };
}

const count = async () => {
  const { rows } = await database.admin.query<{ n: number }>(
    "select count(*)::int as n from sessions",
  );
  return rows[0].n;
};

const start = (hoursAgo: number, id = randomUUID()) =>
  startTimer({ id, at: today - hoursAgo * HOUR, note: "Irodori に" });

const typed = (fields: Partial<Session> = {}): Session => ({
  ...start(0),
  source: "manual",
  startedAt: null,
  entryDate: "2026-12-20",
  fixedSeconds: 7200,
  ...fields,
});

describe("the timer", () => {
  it("goes from start to finish and keeps every pause", async () => {
    const first = await save(start(5));
    expect(first.outcome).toBe("saved");
    let session = first.session;
    expect(session).toMatchObject({ version: 1, note: "Irodori に", endedAt: null });

    session = (await save(pauseTimer(session, today - 3 * HOUR, randomUUID()))).session;
    expect(session.pauses).toHaveLength(1);
    session = (await save(resumeTimer(session, today - 2.5 * HOUR))).session;
    session = (await save(finishTimer(session, today - HOUR))).session;

    expect(session.version).toBe(4);
    expect(measuredSeconds(session, today)).toBe(3.5 * 3600);
    expect(await count()).toBe(1);
  });

  it("does not create a second session when a request is repeated", async () => {
    const session = start(1);
    await save(session);
    const again = await save(session);
    expect(again.outcome).toBe("conflict");
    expect(sameContent(again.session, session)).toBe(true);
    expect(await count()).toBe(1);
  });

  it("allows one running timer only", async () => {
    const first = (await save(start(2))).session;
    const second = await save(start(1));
    expect(second.outcome).toBe("already_running");
    expect(second.session.id).toBe(first.id);
    expect(await count()).toBe(1);

    await save(finishTimer(first, today));
    expect((await save(start(0))).outcome).toBe("saved");
  });

  it("refuses a second running timer even without the function", async () => {
    await save(start(2));
    await expect(
      database.as(user, ({ query }) =>
        query("insert into sessions (id, source, started_at) values ($1, 'timer', now())", [
          randomUUID(),
        ]),
      ),
    ).rejects.toThrow("sessions_one_running");
  });

  it("does not overwrite a newer version from another device", async () => {
    const first = (await save(start(3))).session;
    const phone = await save(finishTimer(first, today - HOUR));
    const laptop = await save(pauseTimer(first, today, randomUUID()));
    expect(laptop.outcome).toBe("conflict");
    expect(laptop.session).toEqual(phone.session);
  });

  it("ends an open pause together with the session", async () => {
    const paused = pauseTimer(start(3), today - 2 * HOUR, randomUUID());
    const { session } = await save({ ...paused, endedAt: today - HOUR });
    expect(session.pauses[0].endedAt).toBe(today - HOUR);
  });
});

describe("rules", () => {
  it("accepts time without a clock, and never makes up a start", async () => {
    const { session } = await save(typed());
    expect(session).toMatchObject({ startedAt: null, endedAt: null, entryDate: "2026-12-20" });
  });

  it("refuses sessions that make no sense", async () => {
    const finished = finishTimer(start(2), today - HOUR);
    const pauses = [
      { id: randomUUID(), startedAt: today - 1.8 * HOUR, endedAt: today - 1.5 * HOUR },
      { id: randomUUID(), startedAt: today - 1.7 * HOUR, endedAt: today - 1.6 * HOUR },
    ];
    const cases: [string, Session, RegExp][] = [
      ["ends before it starts", { ...finished, endedAt: today - 3 * HOUR }, /sessions_order/],
      ["is in the future", { ...finished, endedAt: today + HOUR }, /future/],
      ["is typed for a day in the future", typed({ entryDate: "2199-01-01" }), /future/],
      ["is longer than a day", typed({ fixedSeconds: 86_401 }), /sessions_fixed_seconds/],
      ["has no time at all", typed({ fixedSeconds: null }), /sessions_kind/],
      ["has a day and a clock time", { ...finished, entryDate: "2026-12-20" }, /sessions_kind/],
      ["runs for a month", { ...finished, startedAt: today - 32 * 24 * HOUR }, /sessions_length/],
      ["runs with a typed duration", { ...start(1), fixedSeconds: 60 }, /sessions_running/],
      ["has overlapping pauses", { ...finished, pauses }, /overlap/],
    ];
    for (const [reason, session, message] of cases) {
      await expect(save(session), reason).rejects.toThrow(message);
    }
    expect(await count()).toBe(0);
  });

  it("turns a tracked session into a plain duration", async () => {
    const { session } = await save(finishTimer(start(3), today - HOUR));
    const typedLater: Session = {
      ...session,
      source: "manual",
      startedAt: null,
      endedAt: null,
      entryDate: "2026-12-20",
      fixedSeconds: 10_800,
      pauses: [],
    };
    const answer = await save(typedLater);
    expect(answer.outcome).toBe("saved");
    expect(answer.session).toMatchObject({ source: "manual", fixedSeconds: 10_800, version: 2 });
  });

  it("can throw away a timer that was forgotten for more than a month", async () => {
    const { session } = await save(start(35 * 24));
    await expect(save(finishTimer(session, today))).rejects.toThrow(/sessions_length/);
    await save({ ...finishTimer(session, today), deletedAt: today });
    expect((await save(start(0))).outcome).toBe("saved");
  });

  it("refuses a session that belongs to another account", async () => {
    await expect(
      database.as(user, ({ rpc }) =>
        rpc("save_session", { p_session: { ...toRow(start(1)), user_id: randomUUID() } }),
      ),
    ).rejects.toThrow("another account");
    expect(await count()).toBe(0);
  });

  it("keeps the session when its category is gone", async () => {
    const { session } = await save({ ...start(1), categoryId: randomUUID() });
    expect(session.categoryId).toBeNull();
  });

  it("keeps the history when a category is deleted", async () => {
    const category = randomUUID();
    await database.as(user, ({ query }) =>
      query("insert into categories (id, name, color) values ($1, 'Piano', 'blue')", [category]),
    );
    await save({ ...finishTimer(start(2), today), categoryId: category });
    await database.as(user, ({ query }) =>
      query("delete from categories where id = $1", [category]),
    );
    const { rows } = await database.admin.query("select category_id from sessions");
    expect(rows).toEqual([{ category_id: null }]);
  });

  it("brings a deleted session back within 30 days", async () => {
    const saved = (await save(finishTimer(start(2), today))).session;
    const deleted = (await save({ ...saved, deletedAt: today })).session;
    const days = () =>
      database.as(user, async ({ rpc }) => (await rpc<{ days: unknown[] }>("get_overview")).days);
    expect(await days()).toEqual([]);
    const restored = (await save({ ...deleted, deletedAt: null })).session;
    expect(sameContent(restored, saved)).toBe(true);
    expect(await days()).not.toEqual([]);

    await save({ ...restored, deletedAt: today - 31 * 24 * HOUR });
    expect(await count()).toBe(0);
  });
});
