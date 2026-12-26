"use client";

import { useQuery } from "@tanstack/react-query";
import { clock, findOverlaps } from "@/lib/api";
import { workIntervals, type Session } from "@/lib/sessions/session";
import { formatTime } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";

const MINUTE = 60_000;

/** Says so when the same minutes are already part of another session. */
export function OverlapWarning({ session }: { session: Session }) {
  const { account, categories, settings } = useChronicle();
  const from = session.startedAt ?? 0;
  // A session that is still running reaches until this minute.
  const to = session.endedAt ?? Math.ceil(clock.now() / MINUTE) * MINUTE;
  const { data } = useQuery({
    queryKey: ["overlaps", account.id, session.id, from, to],
    queryFn: () => findOverlaps(session.id, from, to),
    staleTime: 10_000,
    retry: false,
    enabled: to > from,
  });
  const own = workIntervals(session, to);
  const other = data?.find((candidate) =>
    workIntervals(candidate, to).some(([start, end]) =>
      own.some(([ownStart, ownEnd]) => start < ownEnd && end > ownStart),
    ),
  );
  if (!other?.startedAt) return null;

  const name = categories.find((category) => category.id === other.categoryId)?.name;
  const until = other.endedAt === null ? "now" : formatTime(other.endedAt, settings.time_zone);
  return (
    <p
      role="status"
      className="rounded-control bg-notice-soft px-3.5 py-2.5 text-sm text-notice-ink"
    >
      This overlaps with {name ?? "a session without a category"},{" "}
      {formatTime(other.startedAt, settings.time_zone)} to {until}. Both will count.
    </p>
  );
}
