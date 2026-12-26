import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import { categorySchema, type Category, type CategoryColor } from "./categories";
import type { Session } from "./sessions/session";
import { sessionSchema, toRow } from "./sessions/wire";
import { settingsSchema, type Settings } from "./settings";
import type { CategoryFilter, LedgerRow } from "./stats/ledger";
import { supabase } from "./supabase/client";
import { SaveError, type SaveAnswer } from "./sync/session-store";
import { ServerClock } from "./time/clock";
import type { Day } from "./time/days";

export const clock = new ServerClock(typeof window === "undefined" ? null : window.localStorage);

export type ApiErrorKind =
  /** No connection, or no answer in time. Trying again later makes sense. */
  | "offline"
  /** The database is there, but its owner has to do something before it works again. */
  | "unavailable"
  /** The database understood the request and said no. */
  | "refused";

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
  ) {
    super(message);
  }
}

const UNAVAILABLE: Record<number, string> = {
  // Supabase puts free projects to sleep after a week without visitors.
  540: "The database is asleep. Wake it up in the Supabase dashboard.",
  // The free limits belong to the organization, so another project can use them up.
  402: "The database has reached its free limit. Look at the project in the Supabase dashboard.",
  405: "The database does not accept changes right now. Look at the project in the Supabase dashboard.",
};

export function toApiError(
  error: Pick<PostgrestError, "message"> & { code?: string },
  status: number,
): ApiError {
  if (UNAVAILABLE[status]) return new ApiError("unavailable", UNAVAILABLE[status]);
  if (error.code === "PGRST202" || error.code === "PGRST205") {
    return new ApiError("unavailable", "The database is not set up yet. Run the migrations first.");
  }
  // Only an answer about the change itself is a refusal. Everything else counts as a
  // connection problem and is tried again: a server error, too many requests, an
  // expired sign-in, or the login page of a hotel that answers instead of the database.
  const isAnswer = [400, 403, 409].includes(status) && Boolean(error.code);
  if (!isAnswer || error.message.includes("another account")) {
    return new ApiError("offline", "Chronicle cannot reach the database right now.");
  }
  return new ApiError("refused", explain(error.message));
}

/** The database talks about its own rules. This is what they mean. */
function explain(message: string): string {
  if (message.includes("sessions_length")) {
    return "A session can be 31 days at most. Use “I stopped earlier” to set the real end.";
  }
  if (message.includes("categories_name_key")) {
    return "There is already a category with this name. Look for it under the archived ones as well.";
  }
  if (message.includes('relation "sessions"')) {
    return "The database did not accept this session. Open it, check its times, and save it again.";
  }
  return message.includes("violates") ? "The database did not accept this change." : message;
}

async function call<Schema extends z.ZodType>(
  name: string,
  args: Record<string, unknown>,
  schema: Schema,
): Promise<z.output<Schema>> {
  const sentAt = Date.now();
  const { data, error, status } = await supabase().rpc(name, args);
  if (error) throw toApiError(error, status);
  const serverNow = Date.parse((data as { server_now?: string } | null)?.server_now ?? "");
  if (!Number.isNaN(serverNow)) clock.observe(serverNow, sentAt, Date.now());
  return schema.parse(data);
}

async function run(
  request: PromiseLike<{ error: PostgrestError | null; status: number }>,
): Promise<void> {
  const { error, status } = await request;
  if (error) throw toApiError(error, status);
}

const serverNow = z.string().transform((value) => Date.parse(value));
/** Tells the session store which of its changes are already part of these figures. */
const versions = z.record(z.string(), z.number());

const overviewSchema = z
  .object({
    server_now: serverNow,
    versions,
    settings: settingsSchema,
    categories: z.array(categorySchema),
    running: sessionSchema.nullable(),
    days: z.array(z.tuple([z.string(), z.string().nullable(), z.number(), z.number(), z.number()])),
  })
  .transform(({ server_now, days, ...rest }) => ({
    ...rest,
    serverNow: server_now,
    rows: days.map(([day, categoryId, seconds, sessions, longest]): LedgerRow => ({
      day,
      categoryId,
      seconds,
      sessions,
      longest,
    })),
  }));

export type Overview = z.output<typeof overviewSchema>;

export const getOverview = () => call("get_overview", {}, overviewSchema);

const historySchema = z
  .object({
    server_now: serverNow,
    versions,
    more: z.boolean(),
    days: z.array(
      z.object({
        day: z.string(),
        seconds: z.number(),
        entries: z.array(z.object({ seconds: z.number(), session: sessionSchema })),
      }),
    ),
  })
  .transform(({ server_now, ...rest }) => ({ ...rest, serverNow: server_now }));

export type HistoryPage = z.output<typeof historySchema>;
export type HistoryDay = HistoryPage["days"][number];
export type HistoryEntry = HistoryDay["entries"][number];

/** How a session got its time: by the timer, by hand, or by the timer and corrected. */
export type SessionKind = "tracked" | "manual" | "adjusted";

export type HistoryFilter = {
  from: Day | null;
  to: Day | null;
  category: CategoryFilter;
  kind: SessionKind | null;
  search: string;
};

export const NO_FILTER: HistoryFilter = {
  from: null,
  to: null,
  category: { type: "all" },
  kind: null,
  search: "",
};

export const getHistory = (filter: HistoryFilter, before: Day | null, days = 14) =>
  call(
    "get_history",
    {
      p_before: before,
      p_from: filter.from,
      p_to: filter.to,
      p_category: filter.category.type === "one" ? filter.category.id : null,
      p_without_category: filter.category.type === "none",
      p_kind: filter.kind,
      p_search: filter.search || null,
      p_days: days,
    },
    historySchema,
  );

const saveSchema = z.object({
  outcome: z.enum(["saved", "conflict", "already_running"]),
  session: sessionSchema,
  server_now: serverNow,
});

/** Sends one session. The session store decides what to do with the answer. */
export async function saveSession(account: string, session: Session): Promise<SaveAnswer> {
  try {
    const row = { ...toRow(session), user_id: account };
    const answer = await call("save_session", { p_session: row }, saveSchema);
    return { outcome: answer.outcome, session: answer.session, serverNow: answer.server_now };
  } catch (error) {
    const refused = error instanceof ApiError && error.kind === "refused";
    throw new SaveError(
      refused ? "refused" : "offline",
      error instanceof Error ? error.message : "Unknown problem",
    );
  }
}

/** Sessions that share time with the given range, also the one that is running. */
export const findOverlaps = (id: string, from: number, to: number) =>
  call(
    "find_overlaps",
    { p_id: id, p_from: new Date(from).toISOString(), p_to: new Date(to).toISOString() },
    z.array(sessionSchema),
  );

/** Sessions that were deleted in the last 30 days and can still be brought back. */
export const getDeletedSessions = () => call("get_deleted_sessions", {}, z.array(sessionSchema));

const BACKUP_PAGE = 500;

/** All finished sessions, for a backup. */
export async function getAllSessions(): Promise<Session[]> {
  const sessions: Session[] = [];
  for (;;) {
    const page = await call(
      "get_backup_page",
      { p_after: sessions.at(-1)?.id ?? null, p_limit: BACKUP_PAGE },
      z.array(sessionSchema),
    );
    sessions.push(...page);
    if (page.length < BACKUP_PAGE) return sessions;
  }
}

const restoreSchema = z.object({
  categories: z.number(),
  sessions: z.number(),
  skipped: z.number(),
});

export type RestoreResult = z.output<typeof restoreSchema>;

export const restoreBackup = (categories: unknown[], sessions: unknown[]) =>
  call("restore_backup", { p_categories: categories, p_sessions: sessions }, restoreSchema);

export const updateSettings = (account: string, change: Partial<Settings>) =>
  run(supabase().from("user_settings").update(change).eq("user_id", account));

export const addCategory = (category: {
  id: string;
  name: string;
  color: CategoryColor;
  position: number;
}) => run(supabase().from("categories").insert(category));

export const updateCategory = (
  id: string,
  change: Partial<Pick<Category, "name" | "color" | "archived">>,
) => {
  const { archived, ...rest } = change;
  return run(
    supabase()
      .from("categories")
      .update({
        ...rest,
        ...(archived === undefined
          ? {}
          : { archived_at: archived ? new Date(clock.now()).toISOString() : null }),
      })
      .eq("id", id),
  );
};

export const deleteCategory = (id: string) =>
  run(supabase().from("categories").delete().eq("id", id));

export const sortCategories = (ids: string[]) =>
  run(supabase().rpc("sort_categories", { p_ids: ids }));

export const areSignupsOpen = () => call("signups_open", {}, z.boolean());
export const isOwner = () => call("is_owner", {}, z.boolean());
export const setSignupsOpen = (open: boolean) =>
  call("set_signups_open", { p_open: open }, z.boolean());
