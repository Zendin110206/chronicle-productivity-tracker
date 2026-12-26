import {
  finishTimer,
  isActive,
  mergeSessions,
  productiveSeconds,
  sameContent,
  sameTimes,
  type Session,
} from "../sessions/session";
import type { LedgerChange } from "../stats/ledger";

/** What the server says after a save. See save_session() in the migrations. */
export type SaveAnswer = {
  outcome: "saved" | "conflict" | "already_running";
  session: Session;
  serverNow: number;
};

export class SaveError extends Error {
  constructor(
    /** `offline` is worth another try later, `refused` will never work as it is. */
    readonly kind: "offline" | "refused",
    message: string,
  ) {
    super(message);
  }
}

/** A session that was changed on this device. */
export type Entry = {
  /** What this device shows. */
  local: Session;
  /** The newest version that came from the server. Null when it has none. */
  base: Session | null;
  /** The time of the server when `base` was read or saved. */
  baseAt: number;
  /** Older versions from the server. Figures on the screen may still contain one of them. */
  earlier: Session[];
  /** What it was before the first change on this device. Null when it began here. */
  origin: Session | null;
  /** True while something still has to be sent. */
  dirty: boolean;
  /**
   * What was sent without getting an answer. The server may have stored any of
   * these, and then a "conflict" is only our own earlier save.
   */
  attempts: Session[];
  /** When somebody last changed it here, by the clock of the server. */
  changedAt: number;
  /** Why the server refused it. */
  problem: string | null;
};

export type SyncStatus = "idle" | "saving" | "offline" | "refused";

export type Notice =
  | { type: "refused"; session: Session; message: string }
  /** Another device changed the same session, and its times are different now. */
  | { type: "merged"; session: Session }
  /** Another device already runs a timer. `saved` is what became of the one from here. */
  | { type: "already_running"; running: Session; saved: Session | null };

export type StoreState = { entries: readonly Entry[]; status: SyncStatus };

/** Which sessions some figures from the server contain, and in which version. */
export type Snapshot = {
  serverNow: number;
  /** The version of every session that was saved in the last fifteen minutes. */
  versions: Record<string, number>;
};

type Options = {
  account: string;
  storage: Storage;
  save: (session: Session) => Promise<SaveAnswer>;
  now: () => number;
  onSaved?: () => void;
  onNotice?: (notice: Notice) => void;
  /** Waiting times between two tries, in milliseconds. */
  retryAfter?: number[];
};

const SHORTEST_KEPT_SECONDS = 60;

/** Has to be the same as in recent_versions() in the database. */
const RECENT_MS = 15 * 60_000;

/**
 * Saved changes stay here for a while. Another tab, or the list of sessions, may
 * still show figures from before the save, and has to be able to correct them.
 */
const KEEP_SAVED_MS = 10 * 60_000;

/** True when the figures already contain the newest version that the server has. */
export function isIncluded(entry: Entry, snapshot: Snapshot): boolean {
  if (!entry.base) return false;
  const version = snapshot.versions[entry.local.id];
  if (version === undefined) return snapshot.serverNow - entry.baseAt >= RECENT_MS;
  return version >= entry.base.version;
}

/** The version of the session that the figures contain, or null when they do not know it. */
function versionIn(entry: Entry, snapshot: Snapshot): Session | null {
  const version = snapshot.versions[entry.local.id];
  const known = entry.base?.version ?? 0;
  if (version !== undefined && version > known) {
    // The figures were faster than the answer to our save. So they contain what is
    // being sent right now, or, after some lost answers, one of the earlier tries.
    return entry.attempts[version - known - 1] ?? entry.attempts.at(-1) ?? entry.base;
  }
  if (isIncluded(entry, snapshot)) return entry.base;
  return entry.earlier.find((older) => older.version === version) ?? entry.origin;
}

/** What this device knows and the given figures do not contain yet. */
export function changesSince(entries: readonly Entry[], snapshot: Snapshot): LedgerChange[] {
  return entries
    .filter((entry) => entry.dirty || !isIncluded(entry, snapshot))
    .map((entry) => ({ before: versionIn(entry, snapshot), after: entry.local }));
}

/** The tab that made a change has the first try. After this time, another one helps out. */
const HELP_OUT_AFTER_MS = 5_000;

/**
 * Keeps every change to a session on this device until the server has it.
 *
 * A change is written to local storage first and shown at once. Then it is sent.
 * Without a connection it waits, also after the browser was closed, so a bad
 * connection can delay a session but never lose it.
 *
 * All tabs of a browser share the storage. So the storage is read again before
 * every decision, and what is in memory is only a copy for the screen.
 */
export class SessionStore {
  private state: StoreState = { entries: [], status: "idle" };
  private readonly listeners = new Set<() => void>();
  private readonly prefix: string;
  private readonly retryAfter: number[];
  /** Keeps the parsed entries, so that unchanged ones stay the same objects. */
  private parsed = new Map<string, { text: string; entry: Entry }>();
  private sending: Promise<void> | null = null;
  private stopped = false;
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: Options) {
    this.prefix = `chronicle:${options.account}:session:`;
    this.retryAfter = options.retryAfter ?? [2_000, 5_000, 15_000, 30_000, 60_000];
    this.state = { entries: this.read(), status: "idle" };
  }

  getState = (): StoreState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get unsent(): Entry[] {
    return this.state.entries.filter((entry) => entry.dirty);
  }

  /** Starts sending. Before that, and after stop(), nothing leaves this device. */
  start(): void {
    this.stopped = false;
    this.reload();
    void this.flush();
  }

  /**
   * Ends all work, for example after signing out. What is still unsent stays in
   * the storage. It must never be sent with the rights of the next account.
   */
  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  /**
   * Records a change. `from` is the version that was shown before it. When that
   * one came from the server and is newer than what is stored here, it becomes
   * the version to compare with.
   */
  change(next: Session, from: Session | null = null): void {
    this.refresh();
    const known = this.find(next.id);
    const entry =
      known && (known.dirty || (from?.version ?? 0) <= known.local.version) ? known : undefined;
    const version = entry ? entry.local.version : (from?.version ?? 0);
    this.put({
      ...(entry ?? { base: from, baseAt: 0, earlier: [], origin: from, attempts: [] }),
      local: { ...next, version },
      dirty: true,
      problem: null,
      changedAt: this.options.now(),
    });
    void this.flush();
  }

  /** Gives up on a change that the server refused. */
  discard(id: string): void {
    this.remove(id);
    this.settle();
  }

  /** Sends a refused change once more. */
  retry(id: string): void {
    this.patch(id, { problem: null });
    void this.flush();
  }

  /** Forgets what was saved a while ago. New figures from the server contain it for sure. */
  forgetSaved(serverNow: number): void {
    this.refresh();
    for (const entry of this.state.entries) {
      if (!entry.dirty && entry.baseAt < serverNow - KEEP_SAVED_MS) this.remove(entry.local.id);
    }
  }

  /** Another tab has written to the storage. */
  reload = (): void => {
    this.refresh();
    const waiting = this.unsent.some((entry) => entry.problem === null);
    if (waiting && !this.sending && !this.stopped && this.state.status !== "offline") {
      clearTimeout(this.timer);
      this.timer = setTimeout(this.flush, HELP_OUT_AFTER_MS);
    }
  };

  /** Sends everything that is waiting. Calling it again while it works is fine. */
  flush = (): Promise<void> => {
    clearTimeout(this.timer);
    if (this.stopped) return Promise.resolve();
    this.sending ??= this.send().finally(() => {
      this.sending = null;
    });
    return this.sending;
  };

  private async send(): Promise<void> {
    for (;;) {
      this.refresh();
      const entry = this.next();
      if (!entry) break;
      if (this.state.status !== "saving") this.update({ status: "saving" });
      const sent = entry.local;
      if (!entry.attempts.some((attempt) => sameContent(attempt, sent))) {
        this.patch(sent.id, { attempts: [...entry.attempts, sent] });
      }
      try {
        const answer = await this.options.save(sent);
        // The answer is stored in any case. It says what the server has.
        this.receive(sent, answer);
        this.retries = 0;
        if (this.stopped) return;
      } catch (error) {
        if (this.stopped) return;
        if (error instanceof SaveError && error.kind === "refused") {
          this.patch(sent.id, { problem: error.message, attempts: [] });
          this.options.onNotice?.({ type: "refused", session: sent, message: error.message });
          continue;
        }
        this.update({ status: "offline" });
        const wait = this.retryAfter[Math.min(this.retries, this.retryAfter.length - 1)];
        this.retries += 1;
        this.timer = setTimeout(this.flush, wait);
        return;
      }
    }
    this.settle();
  }

  private settle(): void {
    const refused = this.state.entries.some((entry) => entry.problem !== null);
    const status = refused ? "refused" : "idle";
    if (this.state.status !== status) this.update({ status });
  }

  /** Finished sessions go first. A new timer can only start when the old one has ended. */
  private next(): Entry | undefined {
    const waiting = this.unsent.filter((entry) => entry.problem === null);
    return waiting.find((entry) => !isActive(entry.local)) ?? waiting[0];
  }

  private receive(sent: Session, answer: SaveAnswer): void {
    this.refresh();
    const entry = this.find(sent.id);
    if (!entry) return;

    if (answer.outcome === "already_running") {
      this.giveWay(entry, answer.session);
      return;
    }

    const stored = answer.session;
    const isNew = entry.base?.version !== stored.version;
    const known = {
      base: stored,
      baseAt: answer.serverNow,
      earlier: entry.base && isNew ? [entry.base, ...entry.earlier].slice(0, 10) : entry.earlier,
      attempts: [],
    };
    const isOurs =
      answer.outcome === "saved" || entry.attempts.some((attempt) => sameContent(attempt, stored));

    if (isOurs) {
      // Nobody else touched it, so this device is right, also about later changes.
      const seen = answer.outcome === "saved" ? sent : stored;
      const unchanged = sameContent(entry.local, seen);
      const local = unchanged ? stored : { ...entry.local, version: stored.version };
      this.put({ ...entry, ...known, local, dirty: !unchanged });
    } else {
      // Without a base, the server can only have it from the first thing we sent.
      const base = entry.base ?? entry.attempts[0] ?? null;
      const local = mergeSessions(base, entry.local, stored, entry.changedAt);
      this.put({ ...entry, ...known, local, dirty: !sameContent(local, stored) });
      if (!sameTimes(local, entry.local)) {
        this.options.onNotice?.({ type: "merged", session: local });
      }
    }
    this.options.onSaved?.();
  }

  /**
   * Another device runs a timer already, and an account can only have one. What was
   * measured here is kept as a finished session, until the other timer began.
   */
  private giveWay(entry: Entry, running: Session): void {
    const otherIsLater = (running.startedAt ?? 0) > (entry.local.startedAt ?? 0);
    const end = otherIsLater ? running.startedAt! : this.options.now();
    const finished = finishTimer(entry.local, end);
    const worthKeeping = productiveSeconds(finished, end) >= SHORTEST_KEPT_SECONDS;
    if (worthKeeping) this.put({ ...entry, local: finished, attempts: [] });
    else this.remove(entry.local.id);
    this.options.onNotice?.({
      type: "already_running",
      running,
      saved: worthKeeping ? finished : null,
    });
    this.options.onSaved?.();
  }

  private find(id: string): Entry | undefined {
    return this.state.entries.find((entry) => entry.local.id === id);
  }

  private patch(id: string, change: Partial<Entry>): void {
    const entry = this.find(id);
    if (entry) this.put({ ...entry, ...change });
  }

  private put(entry: Entry): void {
    this.options.storage.setItem(this.prefix + entry.local.id, JSON.stringify(entry));
    this.refresh();
  }

  private remove(id: string): void {
    this.options.storage.removeItem(this.prefix + id);
    this.refresh();
  }

  private update(change: Partial<StoreState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  /** Takes over what is in the storage. Does nothing when it is what we know already. */
  private refresh(): void {
    const entries = this.read();
    const known = this.state.entries;
    const same =
      entries.length === known.length && entries.every((entry, index) => entry === known[index]);
    if (!same) this.update({ entries });
  }

  private read(): Entry[] {
    const { storage } = this.options;
    const parsed: typeof this.parsed = new Map();
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      const text = key?.startsWith(this.prefix) ? storage.getItem(key) : null;
      if (!key || text === null) continue;
      const known = this.parsed.get(key);
      try {
        parsed.set(key, known?.text === text ? known : { text, entry: JSON.parse(text) as Entry });
      } catch {
        // A half-written entry cannot be used, and it must not stop the others.
      }
    }
    this.parsed = parsed;
    // The order of the keys in a storage is up to the browser. Ours has to be stable.
    return [...parsed].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, { entry }]) => entry);
  }
}
