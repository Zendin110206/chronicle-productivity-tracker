import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  finishTimer,
  isActive,
  measuredSeconds,
  pauseTimer,
  startTimer,
  type Session,
} from "@/lib/sessions/session";
import { sessionSchema, toRow, type SessionRow } from "@/lib/sessions/wire";
import { totalsByDay, withChanges } from "@/lib/stats/ledger";
import {
  changesSince,
  SaveError,
  SessionStore,
  type Notice,
  type SaveAnswer,
  type Snapshot,
} from "@/lib/sync/session-store";
import { dayAt } from "@/lib/time/zone";
import { TestDatabase } from "./database";

const HOUR = 3_600_000;
const now = Math.floor(Date.now() / 1000) * 1000;

class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear = () => this.items.clear();
  getItem = (key: string) => this.items.get(key) ?? null;
  key = (index: number) => [...this.items.keys()][index] ?? null;
  removeItem = (key: string) => void this.items.delete(key);
  setItem = (key: string, value: string) => void this.items.set(key, value);
}

let database: TestDatabase;
let user: string;

/** A laptop or a phone with its own storage and its own connection. */
class Device {
  readonly storage = new MemoryStorage();
  readonly notices: Notice[] = [];
  connection: "fine" | "down" | "answers get lost" = "fine";
  store = this.open();

  open(): SessionStore {
    return new SessionStore({
      account: user,
      storage: this.storage,
      now: () => now,
      retryAfter: [3_600_000],
      onNotice: (notice) => this.notices.push(notice),
      save: async (session) => {
        if (this.connection === "down") throw new SaveError("offline", "No connection");
        const answer = await saveToDatabase(session);
        if (this.connection === "answers get lost") throw new SaveError("offline", "Timeout");
        return answer;
      },
    });
  }

  /** Closes the browser and opens it again. */
  async restart() {
    await this.store.flush().catch(() => undefined);
    this.store.stop();
    this.store = this.open();
  }

  session(id: string) {
    return this.store.getState().entries.find((entry) => entry.local.id === id)?.local;
  }
}

async function saveToDatabase(session: Session): Promise<SaveAnswer> {
  try {
    const answer = await database.as(user, ({ rpc }) =>
      rpc<{ outcome: SaveAnswer["outcome"]; session: SessionRow; server_now: string }>(
        "save_session",
        {
          p_session: toRow(session),
        },
      ),
    );
    return {
      outcome: answer.outcome,
      session: sessionSchema.parse(answer.session),
      serverNow: Date.parse(answer.server_now),
    };
  } catch (error) {
    throw new SaveError("refused", (error as Error).message);
  }
}

async function stored(): Promise<Session[]> {
  const { rows } = await database.admin.query<{ session: SessionRow }>(
    "select private.session_json(s) as session from sessions s order by started_at",
  );
  return rows.map((row) => sessionSchema.parse(row.session));
}

beforeAll(async () => {
  database = await TestDatabase.create();
  user = await database.signUp("owner@example.com");
});

beforeEach(() => database.admin.exec("delete from sessions"));

afterAll(() => database.close());

describe("one device", () => {
  it("sends every change in order", async () => {
    const laptop = new Device();
    const session = startTimer({ id: randomUUID(), at: now - 3 * HOUR });
    laptop.store.change(session);
    laptop.store.change(pauseTimer(session, now - 2 * HOUR, randomUUID()));
    await laptop.store.flush();
    expect(laptop.store.getState().status).toBe("idle");
    expect(laptop.store.unsent).toEqual([]);
    expect((await stored())[0].pauses).toHaveLength(1);
  });

  it("keeps a whole session that was recorded without a connection", async () => {
    const laptop = new Device();
    laptop.connection = "down";
    const session = startTimer({ id: randomUUID(), at: now - 3 * HOUR });
    laptop.store.change(session);
    laptop.store.change(finishTimer(session, now - HOUR));
    await laptop.store.flush();
    expect(laptop.store.getState().status).toBe("offline");
    expect(await stored()).toEqual([]);

    await laptop.restart();
    expect(measuredSeconds(laptop.session(session.id)!, now)).toBe(2 * 3600);

    laptop.connection = "fine";
    await laptop.store.flush();
    expect(laptop.store.getState().status).toBe("idle");
    expect(await stored()).toHaveLength(1);
  });

  it("does not double a session when only the answer was lost", async () => {
    const laptop = new Device();
    laptop.connection = "answers get lost";
    const session = startTimer({ id: randomUUID(), at: now - 2 * HOUR });
    laptop.store.change(session);
    await laptop.store.flush();
    expect(laptop.store.unsent).toHaveLength(1);
    expect(await stored()).toHaveLength(1);

    laptop.connection = "fine";
    laptop.store.change(finishTimer(session, now - HOUR));
    await laptop.store.flush();
    const sessions = await stored();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].endedAt).toBe(now - HOUR);
  });

  it("finishes the old timer before it starts the next one", async () => {
    const laptop = new Device();
    laptop.connection = "down";
    const first = startTimer({ id: randomUUID(), at: now - 4 * HOUR });
    laptop.store.change(first);
    laptop.connection = "fine";
    await laptop.store.flush();
    laptop.connection = "down";
    laptop.store.change(startTimer({ id: randomUUID(), at: now - HOUR }));
    laptop.store.change(finishTimer(first, now - 2 * HOUR));
    await laptop.store.flush();
    laptop.connection = "fine";
    await laptop.store.flush();
    expect(laptop.notices).toEqual([]);
    expect((await stored()).map(isActive)).toEqual([false, true]);
  });

  it("says so when the server refuses a change, and goes on with the rest", async () => {
    const laptop = new Device();
    const bad = finishTimer(startTimer({ id: randomUUID(), at: now - HOUR }), now + 5 * HOUR);
    laptop.connection = "down";
    laptop.store.change(bad);
    laptop.store.change(finishTimer(startTimer({ id: randomUUID(), at: now - 2 * HOUR }), now));
    laptop.connection = "fine";
    await laptop.store.flush();
    await laptop.store.flush();
    expect(laptop.store.getState().status).toBe("refused");
    expect(laptop.notices).toMatchObject([{ type: "refused", session: { id: bad.id } }]);
    expect(await stored()).toHaveLength(1);
    laptop.store.discard(bad.id);
    expect(laptop.store.getState()).toMatchObject({ status: "idle" });
  });
});

describe("a laptop and a phone", () => {
  it("lets the phone finish what the laptop started", async () => {
    const laptop = new Device();
    const phone = new Device();
    const session = startTimer({ id: randomUUID(), at: now - 2 * HOUR });
    laptop.store.change(session);
    await laptop.store.flush();

    const seen = (await stored())[0];
    phone.store.change(finishTimer(seen, now - HOUR), seen);
    await phone.store.flush();
    expect(await stored()).toMatchObject([{ endedAt: now - HOUR, version: 2 }]);
  });

  it("joins a pause without connection with an end on the other device", async () => {
    const laptop = new Device();
    const phone = new Device();
    const session = startTimer({ id: randomUUID(), at: now - 5 * HOUR });
    laptop.store.change(session);
    await laptop.store.flush();

    laptop.connection = "down";
    laptop.store.change(pauseTimer(laptop.session(session.id)!, now - 4 * HOUR, randomUUID()));
    await laptop.store.flush();

    const seen = (await stored())[0];
    phone.store.change(finishTimer(seen, now - HOUR), seen);
    await phone.store.flush();

    laptop.connection = "fine";
    await laptop.store.flush();
    expect(await stored()).toMatchObject([{ endedAt: now - 4 * HOUR, pauses: [] }]);
  });

  it("keeps the time from here when another timer was running already", async () => {
    const laptop = new Device();
    const phone = new Device();
    phone.store.change(startTimer({ id: randomUUID(), at: now - 3 * HOUR }));
    await phone.store.flush();

    laptop.store.change(startTimer({ id: randomUUID(), at: now - HOUR }));
    await laptop.store.flush();
    expect(laptop.notices).toMatchObject([
      { type: "already_running", running: { startedAt: now - 3 * HOUR }, saved: { endedAt: now } },
    ]);
    expect((await stored()).map(isActive)).toEqual([true, false]);
  });

  it("does not count the time after the other timer began", async () => {
    const laptop = new Device();
    const phone = new Device();
    laptop.connection = "down";
    laptop.store.change(startTimer({ id: randomUUID(), at: now - 4 * HOUR }));
    await laptop.store.flush();
    phone.store.change(startTimer({ id: randomUUID(), at: now - 3 * HOUR }));
    await phone.store.flush();
    laptop.connection = "fine";
    await laptop.store.flush();
    expect(laptop.notices).toMatchObject([{ saved: { endedAt: now - 3 * HOUR } }]);
  });

  it("keeps the first end when a laptop wakes up with an old timer", async () => {
    const laptop = new Device();
    const phone = new Device();
    const session = startTimer({ id: randomUUID(), at: now - 6 * HOUR });
    laptop.store.change(session);
    await laptop.store.flush();
    laptop.connection = "down";
    const seen = (await stored())[0];
    phone.store.change(finishTimer(seen, now - 4 * HOUR), seen);
    await phone.store.flush();

    laptop.store.change(finishTimer(laptop.session(session.id)!, now));
    await laptop.store.flush();
    laptop.connection = "fine";
    await laptop.store.flush();
    expect(await stored()).toMatchObject([{ endedAt: now - 4 * HOUR }]);
    expect(laptop.notices).toMatchObject([{ type: "merged" }]);
  });

  it("does not delete what the other device has finished", async () => {
    const laptop = new Device();
    const phone = new Device();
    const session = startTimer({ id: randomUUID(), at: now - 3 * HOUR });
    laptop.store.change(session);
    await laptop.store.flush();
    laptop.connection = "down";
    const seen = (await stored())[0];
    phone.store.change(finishTimer(seen, now), seen);
    await phone.store.flush();
    const old = laptop.session(session.id)!;
    laptop.store.change({ ...finishTimer(old, now), deletedAt: now });
    await laptop.store.flush();
    laptop.connection = "fine";
    await laptop.store.flush();
    expect(await stored()).toMatchObject([{ deletedAt: null, endedAt: now }]);
  });

  it("stops completely after signing out", async () => {
    const laptop = new Device();
    laptop.connection = "down";
    laptop.store.change(startTimer({ id: randomUUID(), at: now - HOUR }));
    await laptop.store.flush();
    laptop.store.stop();
    laptop.connection = "fine";
    await laptop.store.flush();
    expect(await stored()).toEqual([]);
    expect(laptop.store.unsent).toHaveLength(1);
    laptop.store.start();
    await laptop.store.flush();
    expect(await stored()).toHaveLength(1);
  });

  it("does not leave a tiny session behind after Start was pressed twice", async () => {
    const laptop = new Device();
    const phone = new Device();
    phone.store.change(startTimer({ id: randomUUID(), at: now - 2000 }));
    await phone.store.flush();
    laptop.store.change(startTimer({ id: randomUUID(), at: now - 1000 }));
    await laptop.store.flush();
    expect(laptop.notices).toMatchObject([{ type: "already_running", saved: null }]);
    expect(await stored()).toHaveLength(1);
  });
});

describe("figures while a change is on its way", () => {
  const zone = "Asia/Jakarta";

  async function overview() {
    const answer = await database.as(user, ({ rpc }) =>
      rpc<{
        server_now: string;
        versions: Record<string, number>;
        days: [string, string | null, number, number, number][];
      }>("get_overview"),
    );
    return {
      serverNow: Date.parse(answer.server_now),
      versions: answer.versions,
      rows: answer.days.map(([day, categoryId, seconds, sessions, longest]) => ({
        day,
        categoryId,
        seconds,
        sessions,
        longest,
      })),
    };
  }

  it("never count a session twice and never lose it", async () => {
    const laptop = new Device();
    const changes = (snapshot: Snapshot) => changesSince(laptop.store.getState().entries, snapshot);
    const total = (snapshot: Awaited<ReturnType<typeof overview>>) => {
      const rows = withChanges(snapshot.rows, changes(snapshot), zone, now);
      return [...totalsByDay(rows).values()].reduce((sum, { seconds }) => sum + seconds, 0) / 3600;
    };

    const empty = await overview();
    const session = startTimer({ id: randomUUID(), at: now - 2 * HOUR });
    laptop.store.change(finishTimer(session, now));
    expect(total(empty)).toBe(2);
    await laptop.store.flush();
    expect(total(empty)).toBe(2);

    const saved = await overview();
    expect(total(saved)).toBe(2);
    laptop.store.forgetSaved(saved.serverNow);
    expect(changes(saved)).toEqual([]);
    expect(total(saved)).toBe(2);
    // An older list on the same page still needs the change for a while.
    expect(changes(empty)).toHaveLength(1);
    laptop.store.forgetSaved(saved.serverNow + 11 * 60_000);
    expect(laptop.store.getState().entries).toEqual([]);

    // Now it is corrected twice in a row, while the figures are still the old ones.
    const known = (await stored())[0];
    laptop.store.change({ ...known, fixedSeconds: 3 * 3600, adjusted: true }, known);
    expect(total(saved)).toBe(3);
    await laptop.store.flush();
    expect(total(saved)).toBe(3);
    laptop.store.change({ ...laptop.session(known.id)!, fixedSeconds: 4 * 3600 });
    expect(total(saved)).toBe(4);
    await laptop.store.flush();
    expect(total(saved)).toBe(4);
    expect(total(await overview())).toBe(4);
    expect(dayAt(now, zone)).toMatch(/^\d{4}-/);
  });
});
