import { describe, expect, it } from "vitest";
import {
  finishTimer,
  isActive,
  isPaused,
  measuredSeconds,
  pauseTimer,
  resumeTimer,
  startTimer,
  type Session,
} from "../sessions/session";
import { rowsOf, totalsByDay, withChanges, type LedgerRow } from "../stats/ledger";
import { runningSession } from "./running";
import {
  changesSince,
  SaveError,
  SessionStore,
  type SaveAnswer,
  type Snapshot,
} from "./session-store";

/*
 * Plays random days with a laptop, a second tab, and a phone. Messages arrive
 * late, connections drop, and answers get lost. At the same time, the test keeps
 * its own simple notes of what really happened. In the end, and after every step,
 * all screens and the server have to agree with those notes.
 */

const ZONE = "Asia/Jakarta";
const START = Date.parse("2026-12-20T02:00:00Z");
const MINUTE = 60_000;

function randomFrom(seed: number) {
  let state = (seed * 2_654_435_761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x1_0000_0000;
  };
}

type Overview = Snapshot & { rows: LedgerRow[]; running: Session | null };

/** Follows the same rules as save_session() and get_overview() in the database. */
class Server {
  readonly sessions = new Map<string, Session>();
  private clock = 1_000;

  private tick = () => (this.clock += 1);

  save(session: Session): SaveAnswer {
    const known = this.sessions.get(session.id);
    if (known && known.version !== session.version) {
      return { outcome: "conflict", session: structuredClone(known), serverNow: this.tick() };
    }
    const other = [...this.sessions.values()].find((s) => s.id !== session.id && isActive(s));
    if (isActive(session) && other) {
      return {
        outcome: "already_running",
        session: structuredClone(other),
        serverNow: this.tick(),
      };
    }
    const next = { ...structuredClone(session), version: (known?.version ?? 0) + 1 };
    this.sessions.set(session.id, next);
    return { outcome: "saved", session: structuredClone(next), serverNow: this.tick() };
  }

  overview(): Overview {
    const all = [...this.sessions.values()];
    return {
      serverNow: this.tick(),
      versions: Object.fromEntries(all.map((session) => [session.id, session.version])),
      running: structuredClone(all.find(isActive) ?? null),
      rows: all
        .filter((session) => !isActive(session))
        .flatMap((session) => rowsOf(session, ZONE, 0)),
    };
  }
}

/** Everything that is still on its way. The order in which it arrives is random. */
class World {
  readonly server = new Server();
  now = START;
  private tasks: { name: string; run: () => void }[] = [];

  constructor(readonly random: () => number) {}

  later(name: string, run: () => void) {
    this.tasks.push({ name, run });
  }

  async step(): Promise<boolean> {
    if (this.tasks.length === 0) return false;
    // Other tabs hear about the storage within milliseconds, long before any network answer.
    const nearest = this.tasks.findIndex((task) => task.name === "storage");
    const index = nearest >= 0 ? nearest : Math.floor(this.random() * this.tasks.length);
    this.tasks.splice(index, 1)[0].run();
    for (let turn = 0; turn < 12; turn += 1) await Promise.resolve();
    return true;
  }

  async settle() {
    for (let steps = 0; await this.step(); steps += 1) {
      if (steps > 3000) throw new Error("It never gets quiet");
    }
  }

  async deliverStorageEvents() {
    while (this.tasks.some((task) => task.name === "storage")) await this.step();
  }
}

class Browser {
  readonly tabs: Tab[] = [];
  readonly items = new Map<string, string>();
  connection: "fine" | "down" | "answers get lost" = "fine";

  constructor(readonly world: World) {}

  storageFor(owner: () => Tab): Storage {
    const { items } = this;
    const tell = () => {
      for (const tab of this.tabs) {
        if (tab !== owner()) this.world.later("storage", () => tab.store.reload());
      }
    };
    return {
      get length() {
        return items.size;
      },
      clear: () => items.clear(),
      getItem: (key) => items.get(key) ?? null,
      key: (index) => [...items.keys()][index] ?? null,
      removeItem: (key) => {
        if (items.delete(key)) tell();
      },
      setItem: (key, value) => {
        items.set(key, value);
        tell();
      },
    };
  }
}

/** Does what ChronicleProvider does, but without React. */
class Tab {
  readonly store: SessionStore;
  private overview: Overview | undefined;
  private requests = 0;

  constructor(readonly browser: Browser) {
    const { world } = browser;
    this.store = new SessionStore({
      account: "somebody",
      storage: browser.storageFor(() => this),
      now: () => world.now,
      retryAfter: [3_600_000],
      onSaved: () => this.refresh(),
      save: (session) =>
        new Promise((resolve, reject) => {
          const fail = () => reject(new SaveError("offline", "No connection"));
          if (browser.connection === "down") return world.later("failure", fail);
          const sent = structuredClone(session);
          world.later("request", () => {
            const answer = world.server.save(sent);
            const lost = browser.connection === "answers get lost";
            world.later("answer", () => (lost ? fail() : resolve(answer)));
          });
        }),
    });
    browser.tabs.push(this);
  }

  /** Somebody looks at this window. */
  focus() {
    void this.store.flush();
    this.refresh();
  }

  private refresh() {
    if (this.browser.connection === "down") return;
    const request = (this.requests += 1);
    const { world } = this.browser;
    world.later("request", () => {
      const overview = world.server.overview();
      world.later("answer", () => {
        if (request !== this.requests) return;
        this.overview = overview;
        this.store.forgetSaved(overview.serverNow);
      });
    });
  }

  running(): Session | null {
    return runningSession(this.overview, this.store.getState().entries);
  }

  total(now: number): number {
    if (!this.overview) return 0;
    const { rows, serverNow } = this.overview;
    const changes = changesSince(this.store.getState().entries, this.overview);
    const finished = [...totalsByDay(withChanges(rows, changes, ZONE, serverNow)).values()];
    const running = this.running();
    return (
      finished.reduce((sum, day) => sum + day.seconds, 0) +
      (running ? measuredSeconds(running, now) : 0)
    );
  }
}

type Play = { tabs: number; phone: boolean; offline: number; lost: number; hurry: number };

async function play(seed: number, options: Play): Promise<string[]> {
  const random = randomFrom(seed);
  const world = new World(random);
  const laptop = new Browser(world);
  const phone = new Browser(world);
  const tabs = Array.from({ length: options.tabs }, () => new Tab(laptop));
  if (options.phone) tabs.push(new Tab(phone));

  let truth: Session[] = [];
  const story: string[] = [];
  const problems: string[] = [];
  const real = () => truth.find(isActive) ?? null;
  const write = (session: Session) => {
    truth = [...truth.filter((other) => other.id !== session.id), session];
  };
  const check = (tab: Tab, when: string) => {
    const seen = Math.round(tab.total(world.now) / 60);
    const right = Math.round(
      truth
        .filter((session) => session.deletedAt === null)
        .reduce((sum, session) => sum + measuredSeconds(session, world.now), 0) / 60,
    );
    if (seen !== right) problems.push(`shows ${seen}m instead of ${right}m ${when}`);
  };
  const lookAtAll = async () => {
    for (let round = 0; round < 2; round += 1) {
      for (const tab of tabs) tab.focus();
      await world.settle();
    }
  };

  await lookAtAll();
  let tab = tabs[0];
  let undo = null as { tab: Tab; back: Session; from: Session } | null;
  let ids = 0;

  for (let move = 0; move < 9 && problems.length === 0; move += 1) {
    world.now += (1 + Math.floor(random() * 90)) * MINUTE;
    await world.deliverStorageEvents();
    if (random() >= options.hurry && random() < 0.5) {
      // Changes to another window, after everything has arrived there.
      laptop.connection = "fine";
      await lookAtAll();
      tab = tabs[Math.floor(random() * tabs.length)];
      if (tab.browser === laptop && random() < options.offline) laptop.connection = "down";
      else if (random() < options.lost) laptop.connection = "answers get lost";
    }

    const { now } = world;
    const session = tab.running();
    const actual = real();
    const dice = random();
    let action: string;
    if (undo?.tab === tab && dice < 0.35 && (!actual || actual.id === undo.back.id)) {
      action = "undo";
      tab.store.change(undo.back, undo.from);
      write(undo.back);
      undo = null;
    } else if (!session || !actual) {
      action = "start";
      if (session || actual) problems.push("disagrees about whether a timer is running");
      const next = startTimer({ id: `session-${(ids += 1)}`, at: now });
      tab.store.change(next);
      write(next);
      undo = null;
    } else if (dice < 0.55) {
      const paused = isPaused(session);
      action = paused ? "resume" : "pause";
      const pause = `pause-${(ids += 1)}`;
      const apply = (one: Session) =>
        paused ? resumeTimer(one, now) : pauseTimer(one, now, pause);
      tab.store.change(apply(session), session);
      write(apply(actual));
      undo = null;
    } else {
      action = dice < 0.85 ? "finish" : "discard";
      const deletedAt = action === "discard" ? now : null;
      const ended = { ...finishTimer(session, now), deletedAt };
      tab.store.change(ended, session);
      write({ ...finishTimer(actual, now), deletedAt });
      undo = { tab, back: session, from: ended };
    }
    story.push(`${(now - START) / MINUTE}m ${action} (${tab.browser.connection})`);
    check(tab, `right after ${action}`);
    const patience = random() < options.hurry ? Math.floor(random() * 6) : Infinity;
    for (let steps = 0; steps < patience && (await world.step()); steps += 1) {
      check(tab, `while things arrive after ${action}`);
    }
  }

  laptop.connection = "fine";
  await lookAtAll();
  for (const window of tabs) {
    check(window, "in the end");
    if (window.store.unsent.length > 0) problems.push("something was never sent");
  }
  const kept = (sessions: Iterable<Session>) =>
    [...sessions]
      .filter((session) => session.deletedAt === null)
      .map((session) => [
        session.id,
        session.startedAt,
        isActive(session),
        isPaused(session),
        measuredSeconds(session, world.now),
      ])
      .sort();
  if (JSON.stringify(kept(world.server.sessions.values())) !== JSON.stringify(kept(truth))) {
    problems.push("the server has something else than what happened");
  }
  return problems.length > 0 ? [`seed ${seed}: ${problems[0]}. ${story.join(", ")}`] : [];
}

const PLAYS = 60;

describe("random days", () => {
  it.each<[string, Play]>([
    ["one tab", { tabs: 1, phone: false, offline: 0, lost: 0, hurry: 0.5 }],
    ["one tab, bad connection", { tabs: 1, phone: false, offline: 0.4, lost: 0.4, hurry: 0.3 }],
    ["laptop and phone", { tabs: 1, phone: true, offline: 0, lost: 0, hurry: 0 }],
    [
      "laptop and phone, offline at times",
      { tabs: 1, phone: true, offline: 0.4, lost: 0, hurry: 0 },
    ],
    [
      "laptop and phone, answers get lost",
      { tabs: 1, phone: true, offline: 0, lost: 0.5, hurry: 0 },
    ],
    ["two tabs", { tabs: 2, phone: false, offline: 0, lost: 0, hurry: 0.4 }],
    [
      "two tabs and a phone, bad connection",
      { tabs: 2, phone: true, offline: 0.3, lost: 0.2, hurry: 0 },
    ],
  ])("%s", async (_, options) => {
    const problems: string[] = [];
    for (let seed = 1; seed <= PLAYS; seed += 1) problems.push(...(await play(seed, options)));
    expect(problems).toEqual([]);
  });
});
