import { isActive, type Session } from "../sessions/session";
import { isIncluded, type Entry, type Snapshot } from "./session-store";

/**
 * The running session: the version on this device if it is newer than the figures
 * from the server, or else the one from the server.
 */
export function runningSession(
  overview: (Snapshot & { running: Session | null }) | undefined,
  entries: readonly Entry[],
): Session | null {
  const newer = entries.filter((entry) => entry.dirty || !overview || !isIncluded(entry, overview));
  const here = newer.find((entry) => isActive(entry.local));
  if (here) return here.local;
  const there = overview?.running ?? null;
  // This device already ended it, and the figures are from before that.
  return there && newer.some((entry) => entry.local.id === there.id) ? null : there;
}
