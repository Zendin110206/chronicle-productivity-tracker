"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getHistory, NO_FILTER, type HistoryEntry } from "@/lib/api";
import { withHistoryChanges } from "@/lib/sessions/history";
import { changesSince } from "@/lib/sync/session-store";
import type { Day } from "@/lib/time/days";
import { historyKey, useChronicle } from "@/state/chronicle";

/** The finished sessions of one day, newest first. Undefined until they are loaded. */
export function useDaySessions(day: Day): HistoryEntry[] | undefined {
  const { account, settings, entries } = useChronicle();
  const { data } = useQuery({
    queryKey: [...historyKey(account.id), "day", day],
    queryFn: () => getHistory({ ...NO_FILTER, from: day, to: day }, null, 1),
    staleTime: 20_000,
  });
  return useMemo(() => {
    if (!data) return undefined;
    const days = withHistoryChanges(data.days, changesSince(entries, data), {
      timeZone: settings.time_zone,
      now: data.serverNow,
      accepts: (_, other) => other === day,
    });
    return days.find((other) => other.day === day)?.entries ?? [];
  }, [data, entries, day, settings.time_zone]);
}
