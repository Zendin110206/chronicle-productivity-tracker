"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { toast } from "@/components/ui/toast";
import {
  ApiError,
  clock,
  getOverview,
  saveSession,
  updateSettings,
  type Overview,
} from "@/lib/api";
import { prepareBell } from "@/lib/bell";
import { categoryName, type Category } from "@/lib/categories";
import { carryOver, startRhythm } from "@/lib/sessions/rhythm";
import {
  finishTimer,
  hasNotBegun,
  isActive,
  isPaused,
  LONGEST_SESSION_MS,
  pauseTimer,
  productiveSeconds,
  resumeTimer,
  sameTimes,
  startTimer,
  type Session,
} from "@/lib/sessions/session";
import { switchTimer } from "@/lib/sessions/split";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { withChanges, type LedgerRow } from "@/lib/stats/ledger";
import { supabase } from "@/lib/supabase/client";
import { runningSession } from "@/lib/sync/running";
import {
  changesSince,
  SessionStore,
  type Entry,
  type Notice,
  type SyncStatus,
} from "@/lib/sync/session-store";
import { formatDuration } from "@/lib/time/format";
import type { Account } from "./account";
import { onceQuiet } from "./debounce";
import { useDraft, type Draft } from "./draft";
import { rhythmChoice, rhythmProgress } from "./rhythm";
import { setTheme } from "./theme";

/** A session that was just finished, and what it was a moment before. */
export type Finished = { before: Session; after: Session };

type Chronicle = {
  account: Account;
  /** False until the first figures arrived, either from the last visit or from the server. */
  ready: boolean;
  /** Why the figures cannot be refreshed right now. */
  problem: ApiError | null;
  settings: Settings;
  categories: Category[];
  /** The session of the timer, also during a break. */
  running: Session | null;
  /** Finished time per day and category, with everything that still waits to be sent. */
  rows: LedgerRow[];
  sync: SyncStatus;
  /** Sessions that were changed on this device. */
  entries: readonly Entry[];
  store: SessionStore;
  draft: Draft;
  start: (input: { categoryId: string | null; note: string }) => void;
  /** Starts with the category and the note that are on the screen. */
  startNext: () => void;
  /** Begins a break, now or a moment ago, and says which one it is. */
  pause: (at?: number) => string | null;
  resume: (at?: number) => void;
  /** Ends the running session, now or at an earlier moment. */
  finish: (at?: number) => void;
  /** Only for some seconds after Finish was pressed on Today. */
  finished: Finished | null;
  undoFinish: () => void;
  /** True while Chronicle asks when the work really ended. */
  asksForEnd: boolean;
  askForEnd: (asking: boolean) => void;
  changeRunning: (change: Partial<Pick<Session, "categoryId" | "note" | "startedAt">>) => void;
  /** Ends the running session and goes on in another category, without a gap. */
  switchCategory: (categoryId: string | null, at: number) => void;
  /** Saves a new or edited session. `before` is the version that was edited. */
  save: (next: Session, before: Session | null) => void;
  remove: (session: Session) => void;
  refresh: () => Promise<void>;
};

const Context = createContext<Chronicle | null>(null);

export function useChronicle(): Chronicle {
  const value = useContext(Context);
  if (!value) throw new Error("useChronicle() only works inside of ChronicleProvider.");
  return value;
}

/**
 * Changes to settings and categories are sent one after the other. Otherwise a new
 * name could arrive before the category itself, and would be lost.
 */
export const inOrder = { networkMode: "always", scope: { id: "account" } } as const;

export const overviewKey = (account: string) => ["overview", account] as const;
export const historyKey = (account: string) => ["history", account] as const;

/** How long a finished session stays on the panel, with the chance to undo it. */
const FINISHED_MS = 9_000;

const refreshAll = (client: QueryClient, account: string) =>
  Promise.all([
    client.invalidateQueries({ queryKey: overviewKey(account) }),
    client.invalidateQueries({ queryKey: historyKey(account) }),
  ]).then(() => undefined);

/**
 * Loads the figures again after the last of several changes. Earlier, the answer would
 * hide the ones that are still waiting to be sent.
 */
export const refreshWhenDone = (client: QueryClient, account: string) => {
  if (client.isMutating() === 1) void refreshAll(client, account);
};

const lengthOf = (session: Session) => formatDuration(productiveSeconds(session, clock.now()));

/** Tells about things that another device did in the meantime. */
function announce(notice: Notice, change: SessionStore["change"]): void {
  if (notice.type === "refused") {
    toast("This change could not be saved", { type: "error", description: notice.message });
    return;
  }

  if (notice.type === "merged") {
    const { session } = notice;
    if (session.deletedAt !== null) {
      toast("This session was deleted on another device", {
        action: {
          label: "Bring it back",
          onClick: () => change({ ...session, deletedAt: null }, session),
        },
      });
    } else if (isActive(session)) {
      toast("The timer was also used on another device", {
        description: "Chronicle joined both changes, and the timer goes on.",
      });
    } else {
      toast("This session was also changed on another device", {
        description: `Chronicle joined both changes. It counts ${lengthOf(session)} now.`,
      });
    }
    return;
  }

  const { running, saved } = notice;
  if (saved === null) {
    toast("A timer is already running", { description: "Chronicle shows that one now." });
    return;
  }
  const overlap = saved.endedAt! > running.startedAt!;
  toast("Another device already runs a timer", {
    description: overlap
      ? `That one goes on. The ${lengthOf(saved)} measured here is saved as well, so this time counts twice now.`
      : `That one goes on. The ${lengthOf(saved)} measured here is saved as its own session.`,
    action: overlap
      ? {
          label: "Delete it",
          onClick: () => change({ ...saved, deletedAt: clock.second() }, saved),
        }
      : undefined,
  });
}

export function ChronicleProvider({
  account,
  children,
}: {
  account: Account;
  children: ReactNode;
}) {
  const client = useQueryClient();
  // Our own save and the signal of the database about it arrive together. Once is enough.
  const [refreshSoon] = useState(() => onceQuiet(() => void refreshAll(client, account.id), 250));
  const [store] = useState(() => {
    const created: SessionStore = new SessionStore({
      account: account.id,
      storage: window.localStorage,
      now: () => clock.second(),
      save: (session) => saveSession(account.id, session),
      onSaved: refreshSoon,
      onNotice: (notice) => announce(notice, (next, from) => created.change(next, from)),
    });
    return created;
  });
  const { entries, status } = useSyncExternalStore(store.subscribe, store.getState, store.getState);

  const query = useQuery({
    queryKey: overviewKey(account.id),
    queryFn: getOverview,
    staleTime: 20_000,
    // Without a signal from the database, another device is noticed after a minute at most.
    refetchInterval: 60_000,
    refetchOnWindowFocus: "always",
  });
  const overview = query.data;

  useEffect(() => {
    if (overview) store.forgetSaved(overview.serverNow);
  }, [overview, store]);

  // The theme belongs to the account, so a new device picks it up as well.
  const theme = overview?.settings.theme;
  useEffect(() => {
    if (theme) setTheme(theme);
  }, [theme]);

  useEffect(() => {
    store.start();
    const flush = () => void store.flush();
    const onVisible = () => {
      if (!document.hidden) flush();
    };
    // Coming back from another program counts as well, even when the page was visible.
    window.addEventListener("focus", refreshSoon);
    window.addEventListener("online", flush);
    window.addEventListener("storage", store.reload);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      // After signing out, nothing may be sent with the rights of the next account.
      store.stop();
      window.removeEventListener("focus", refreshSoon);
      window.removeEventListener("online", flush);
      window.removeEventListener("storage", store.reload);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [store, refreshSoon]);

  // The database sends an empty message when another device changed something.
  useEffect(() => {
    const { realtime } = supabase();
    const channel = supabase()
      .channel(`chronicle:${account.id}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, refreshSoon);
    let left = false;
    // The channel is private, so the server has to know who is asking.
    void realtime.setAuth().then(() => {
      if (!left) channel.subscribe();
    });
    return () => {
      left = true;
      void supabase().removeChannel(channel);
    };
  }, [account.id, refreshSoon]);

  const settings = overview?.settings ?? DEFAULT_SETTINGS;
  const running = runningSession(overview, entries);
  const categories = useMemo(() => overview?.categories ?? [], [overview?.categories]);
  const draft = useDraft(account.id, categories);
  const [asksForEnd, askForEnd] = useState(false);

  const [finished, setFinished] = useState<Finished | null>(null);
  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(() => setFinished(null), FINISHED_MS);
    return () => clearTimeout(timer);
  }, [finished]);

  const rows = useMemo(() => {
    if (!overview) return [];
    const { serverNow, settings: own } = overview;
    return withChanges(overview.rows, changesSince(entries, overview), own.time_zone, serverNow);
  }, [overview, entries]);

  // The buttons ask for the running session at the moment they are pressed. What the
  // last render knew can be older, for example while a note is still being saved.
  const current = useCallback(
    () =>
      runningSession(
        client.getQueryData<Overview>(overviewKey(account.id)),
        store.getState().entries,
      ),
    [client, account.id, store],
  );

  const value = useMemo<Chronicle>(() => {
    /** Goes back to `before`, unless that would start a second timer. */
    const undo = ({ before, after }: Finished) => {
      setFinished(null);
      if (!isActive(before) || !current()) {
        store.change({ ...before, deletedAt: null }, after);
        return;
      }
      if (after.deletedAt !== null) store.change({ ...after, deletedAt: null }, after);
      toast("Another timer is already running", {
        description: `So the earlier session stays finished, with ${lengthOf(after)}.`,
      });
    };

    const start: Chronicle["start"] = ({ categoryId, note }) => {
      if (current()) return;
      setFinished(null);
      const id = crypto.randomUUID();
      const { rhythm } = rhythmChoice.read();
      rhythmProgress.write(rhythm && startRhythm(id, rhythm));
      prepareBell();
      store.change(startTimer({ id, at: clock.second(), categoryId, note: note.trim() }));
    };

    return {
      account,
      ready: overview !== undefined,
      problem: query.error instanceof ApiError ? query.error : null,
      settings,
      categories,
      running,
      rows,
      sync: status,
      entries,
      store,
      draft,
      start,
      startNext: () => {
        start(draft);
        draft.setNote("");
      },
      pause: (at) => {
        const session = current();
        if (!session || isPaused(session)) return null;
        const id = crypto.randomUUID();
        store.change(pauseTimer(session, at ?? clock.second(), id), session);
        return id;
      },
      resume: (at) => {
        const session = current();
        if (!session) return;
        prepareBell();
        store.change(resumeTimer(session, at ?? clock.second()), session);
      },
      finish: (at) => {
        const before = current();
        if (!before) return;
        const after = finishTimer(before, at ?? clock.second());
        if (hasNotBegun(before) && !before.note) {
          // Only a break so far, after a change of the category. Without a note, there is
          // nothing to keep.
          store.change({ ...after, deletedAt: clock.second() }, before);
          return;
        }
        if (after.endedAt! - after.startedAt! > LONGEST_SESSION_MS) {
          askForEnd(true);
          return;
        }
        store.change(after, before);
        if (window.location.pathname === "/") {
          setFinished({ before, after });
        } else {
          toast(`Finished with ${lengthOf(after)}`, {
            action: { label: "Undo", onClick: () => undo({ before, after }) },
          });
        }
      },
      finished,
      undoFinish: () => finished && undo(finished),
      asksForEnd,
      askForEnd,
      changeRunning: (fields) => {
        const session = current();
        if (session) store.change({ ...session, ...fields }, session);
      },
      switchCategory: (categoryId, at) => {
        const before = current();
        if (!before) return;
        const { ended, next } = switchTimer(before, at, { id: crypto.randomUUID(), categoryId });
        const plan = rhythmProgress.read();
        store.change(ended, before);
        store.change(next);
        if (plan?.sessionId === before.id) rhythmProgress.write(carryOver(plan, ended, next.id));
        toast(`${categoryName(categories, before.categoryId)}: ${lengthOf(ended)}`, {
          description: `From now on, it is ${categoryName(categories, categoryId)}.`,
          action: {
            label: "Undo",
            onClick: () => {
              const latest = current();
              if (!latest || latest.id !== next.id || !sameTimes(latest, next)) {
                toast("This cannot be undone anymore", {
                  description: "The next session has changed. You can still edit both of them.",
                });
                return;
              }
              store.change({ ...finishTimer(latest, at), deletedAt: clock.second() }, latest);
              store.change(before, ended);
              if (plan?.sessionId === before.id) rhythmProgress.write(plan);
            },
          },
        });
      },
      save: (next, before) => store.change(next, before),
      remove: (before) => {
        const at = clock.second();
        // A running timer is finished first, or its open break would count as work after Undo.
        const after = { ...finishTimer(before, at), deletedAt: at };
        store.change(after, before);
        toast("Session deleted", {
          action: { label: "Undo", onClick: () => undo({ before, after }) },
        });
      },
      refresh: () => refreshAll(client, account.id),
    };
  }, [
    account,
    overview,
    query.error,
    settings,
    categories,
    running,
    rows,
    status,
    entries,
    store,
    draft,
    finished,
    asksForEnd,
    current,
    client,
  ]);

  return <Context value={value}>{children}</Context>;
}

/** Changes settings at once on the screen, and takes the change back when it cannot be saved. */
export function useUpdateSettings(): UseMutationResult<void, Error, Partial<Settings>> {
  const { account } = useChronicle();
  const client = useQueryClient();
  const queryKey = overviewKey(account.id);
  return useMutation({
    ...inOrder,
    mutationFn: (change: Partial<Settings>) => updateSettings(account.id, change),
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<Overview>(queryKey);
      client.setQueryData<Overview>(
        queryKey,
        (current) => current && { ...current, settings: { ...current.settings, ...change } },
      );
      return { before };
    },
    onError: (error, _change, context) => {
      client.setQueryData(queryKey, context?.before);
      toast("The setting was not saved", { type: "error", description: error.message });
    },
    onSettled: () => refreshWhenDone(client, account.id),
  });
}
