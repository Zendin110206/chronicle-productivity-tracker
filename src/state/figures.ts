"use client";

import { useMemo } from "react";
import type { Session } from "@/lib/sessions/session";
import { rowsOf, type LedgerRow } from "@/lib/stats/ledger";
import { useChronicle } from "./chronicle";
import { useSecond } from "./time";

const NONE: LedgerRow[] = [];

function useRunningRows(running: Session | null, timeZone: string, now: number): LedgerRow[] {
  return useMemo(() => (running ? rowsOf(running, timeZone, now) : NONE), [running, timeZone, now]);
}

/** All time so far, with the running session, as of the last full minute. */
export function useLiveRows(): LedgerRow[] {
  const { running, rows, settings } = useChronicle();
  const second = useSecond(running !== null);
  const minute = Math.floor(second / 60_000) * 60_000;
  // The first seconds of a session lie after the last full minute.
  const now = Math.max(minute, running?.startedAt ?? 0);
  const live = useRunningRows(running, settings.time_zone, now);
  return useMemo(() => (live.length > 0 ? [...rows, ...live] : rows), [rows, live]);
}
