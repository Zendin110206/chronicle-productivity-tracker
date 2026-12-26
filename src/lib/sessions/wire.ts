import { z } from "zod";
import type { Session } from "./session";

const instant = z.string().transform((value, context) => {
  const milliseconds = Date.parse(value);
  if (!Number.isNaN(milliseconds)) return milliseconds;
  context.issues.push({ code: "custom", message: "Not a date and time", input: value });
  return z.NEVER;
});

/** A session the way the database writes it: snake case and ISO timestamps. */
export const sessionSchema = z
  .object({
    id: z.guid(),
    source: z.enum(["timer", "manual"]),
    category_id: z.guid().nullable(),
    note: z.string(),
    started_at: instant.nullable(),
    ended_at: instant.nullable(),
    entry_date: z.iso.date().nullable(),
    fixed_seconds: z.number().int().nullable(),
    adjusted: z.boolean(),
    deleted_at: instant.nullable(),
    version: z.number().int(),
    pauses: z.array(z.object({ id: z.guid(), started_at: instant, ended_at: instant.nullable() })),
  })
  .transform((row): Session => ({
    id: row.id,
    source: row.source,
    categoryId: row.category_id,
    note: row.note,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    entryDate: row.entry_date,
    fixedSeconds: row.fixed_seconds,
    adjusted: row.adjusted,
    deletedAt: row.deleted_at,
    version: row.version,
    pauses: row.pauses.map((pause) => ({
      id: pause.id,
      startedAt: pause.started_at,
      endedAt: pause.ended_at,
    })),
  }));

export type SessionRow = z.input<typeof sessionSchema>;

const iso = (value: number | null) => (value === null ? null : new Date(value).toISOString());

export function toRow(session: Session): SessionRow {
  return {
    id: session.id,
    source: session.source,
    category_id: session.categoryId,
    note: session.note,
    started_at: iso(session.startedAt),
    ended_at: iso(session.endedAt),
    entry_date: session.entryDate,
    fixed_seconds: session.fixedSeconds,
    adjusted: session.adjusted,
    deleted_at: iso(session.deletedAt),
    version: session.version,
    pauses: session.pauses.map((pause) => ({
      id: pause.id,
      started_at: new Date(pause.startedAt).toISOString(),
      ended_at: iso(pause.endedAt),
    })),
  };
}
