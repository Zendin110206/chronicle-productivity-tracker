import { z } from "zod";
import { CATEGORY_COLORS, type Category } from "../categories";
import { productiveSeconds, type Session } from "../sessions/session";
import { settingsSchema, type Settings } from "../settings";
import type { Day } from "../time/days";
import { dayAt } from "../time/zone";

export const BACKUP_FORMAT = "chronicle-backup";
export const BACKUP_VERSION = 1;

const instant = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Not a date and time");

const sessionSchema = z
  .object({
    id: z.guid(),
    source: z.enum(["timer", "manual"]),
    category_id: z.guid().nullable(),
    note: z.string().max(2000),
    started_at: instant.nullable(),
    ended_at: instant.nullable(),
    entry_date: z.iso.date().nullable(),
    fixed_seconds: z.number().int().min(1).max(86_400).nullable(),
    adjusted: z.boolean(),
    pauses: z.array(z.object({ started_at: instant, ended_at: instant })),
  })
  .refine(
    (session) =>
      session.entry_date === null
        ? session.started_at !== null &&
          session.ended_at !== null &&
          Date.parse(session.ended_at) >= Date.parse(session.started_at)
        : session.started_at === null && session.fixed_seconds !== null,
    "A session needs a start and an end, or a day and a duration",
  );

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exported_at: instant,
  settings: settingsSchema.partial(),
  categories: z.array(
    z.object({
      id: z.guid(),
      name: z.string().trim().min(1).max(40),
      color: z.enum(CATEGORY_COLORS).catch("green"),
      archived: z.boolean(),
    }),
  ),
  sessions: z.array(sessionSchema),
});

export type Backup = z.output<typeof backupSchema>;

const iso = (value: number) => new Date(value).toISOString();

/** Everything in one object. A running timer is left out, because it has no end yet. */
export function createBackup(input: {
  settings: Settings;
  categories: Category[];
  sessions: Session[];
  now: number;
}): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exported_at: iso(input.now),
    settings: input.settings,
    categories: input.categories.map(({ id, name, color, archived }) => ({
      id,
      name,
      color,
      archived,
    })),
    sessions: input.sessions
      .filter((session) => session.endedAt !== null || session.entryDate !== null)
      .map((session) => ({
        id: session.id,
        source: session.source,
        category_id: session.categoryId,
        note: session.note,
        started_at: session.startedAt === null ? null : iso(session.startedAt),
        ended_at: session.endedAt === null ? null : iso(session.endedAt),
        entry_date: session.entryDate,
        fixed_seconds: session.fixedSeconds,
        adjusted: session.adjusted,
        pauses: session.pauses.flatMap((pause) =>
          pause.endedAt === null
            ? []
            : [{ started_at: iso(pause.startedAt), ended_at: iso(pause.endedAt) }],
        ),
      })),
  };
}

/** Reads a backup file. Throws an error with a sentence that explains what is wrong with it. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      "This is not a backup file. A backup ends with .json and comes from Chronicle.",
    );
  }
  if ((data as { format?: unknown } | null)?.format !== BACKUP_FORMAT) {
    throw new Error("This file does not come from Chronicle.");
  }
  if ((data as { version?: unknown }).version !== BACKUP_VERSION) {
    throw new Error(
      "This backup was made by a newer version of Chronicle. Update your copy first.",
    );
  }
  const result = backupSchema.safeParse(data);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  throw new Error(
    `The backup is damaged at ${issue.path.join(".") || "the top"}: ${issue.message}.`,
  );
}

export type BackupSummary = {
  sessions: number;
  categories: number;
  seconds: number;
  from: Day | null;
  to: Day | null;
};

/** What is in a backup, to look at before anything is restored. */
export function summarizeBackup(backup: Backup, timeZone: string): BackupSummary {
  const days = backup.sessions
    .map((session) => session.entry_date ?? dayAt(Date.parse(session.started_at!), timeZone))
    .sort();
  const seconds = backup.sessions.reduce(
    (sum, session) => sum + productiveSeconds(toSession(session), 0),
    0,
  );
  return {
    sessions: backup.sessions.length,
    categories: backup.categories.length,
    seconds,
    from: days[0] ?? null,
    to: days.at(-1) ?? null,
  };
}

function toSession(row: Backup["sessions"][number]): Session {
  return {
    id: row.id,
    source: row.source,
    categoryId: row.category_id,
    note: row.note,
    startedAt: row.started_at === null ? null : Date.parse(row.started_at),
    endedAt: row.ended_at === null ? null : Date.parse(row.ended_at),
    entryDate: row.entry_date,
    fixedSeconds: row.fixed_seconds,
    adjusted: row.adjusted,
    deletedAt: null,
    version: 0,
    pauses: row.pauses.map((pause, index) => ({
      id: String(index),
      startedAt: Date.parse(pause.started_at),
      endedAt: Date.parse(pause.ended_at),
    })),
  };
}
