"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { Plus, Search, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { LoadingSquares } from "@/components/squares";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { DateRangeSelect } from "@/components/ui/date-range-select";
import { inputClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SessionDialog } from "@/features/sessions/session-dialog";
import { FirstSession } from "@/features/shell/first-session";
import { CategoryFilterSelect } from "@/features/today/year-activity";
import { getHistory, NO_FILTER, type HistoryFilter, type SessionKind } from "@/lib/api";
import { categoryName } from "@/lib/categories";
import { matchesFilter, withHistoryChanges } from "@/lib/sessions/history";
import { changesSince } from "@/lib/sync/session-store";
import { isDay, type Day } from "@/lib/time/days";
import { formatDay } from "@/lib/time/format";
import { historyKey, useChronicle } from "@/state/chronicle";
import { useDebounced } from "@/state/debounce";
import { useToday } from "@/state/time";
import { HistoryDay } from "./history-day";

const KINDS: { value: SessionKind | "all"; label: string }[] = [
  { value: "all", label: "All sessions" },
  { value: "tracked", label: "Only tracked" },
  { value: "manual", label: "Only manual" },
  { value: "adjusted", label: "Only adjusted" },
];

const isEverything = ({ from, to, category, kind, search }: HistoryFilter) =>
  from === null && to === null && category.type === "all" && kind === null && search === "";

function useHistory(filter: HistoryFilter) {
  const { account, categories, settings, entries } = useChronicle();
  const query = useInfiniteQuery({
    // The newest days stay on the device, for the next visit without a connection.
    queryKey: [...historyKey(account.id), isEverything(filter) ? "newest" : "found", filter],
    queryFn: ({ pageParam }) => getHistory(filter, pageParam),
    initialPageParam: null as Day | null,
    getNextPageParam: (page) => (page.more ? page.days.at(-1)?.day : undefined),
    placeholderData: keepPreviousData,
    staleTime: 20_000,
  });
  const pages = query.data?.pages;

  const days = useMemo(() => {
    if (!pages) return undefined;
    const loaded = pages.flatMap((page) => page.days);
    const oldest = pages.at(-1)?.more ? loaded.at(-1)?.day : undefined;
    // The pages arrived one after another. A change that only one of them misses goes on top
    // of all, because it replaces what the others know already.
    const changes = new Map(
      pages
        .flatMap((page) => changesSince(entries, page))
        .map((change) => [change.after.id, change]),
    );
    return withHistoryChanges(loaded, [...changes.values()], {
      timeZone: settings.time_zone,
      now: Math.min(...pages.map((page) => page.serverNow)),
      accepts: (session, day) =>
        (oldest === undefined || day >= oldest) &&
        matchesFilter(session, day, filter, categoryName(categories, session.categoryId)),
    });
  }, [pages, entries, filter, categories, settings.time_zone]);

  return { ...query, days };
}

export function HistoryPage() {
  const { settings } = useChronicle();
  const today = useToday(settings.time_zone);
  const router = useRouter();
  const day = useSearchParams().get("day");
  const only = day && isDay(day) ? day : null;
  const [chosen, setChosen] = useState<HistoryFilter>(NO_FILTER);
  const [adding, setAdding] = useState(false);
  const search = useDebounced(chosen.search);

  const filter = useMemo<HistoryFilter>(
    () => ({ ...chosen, search, ...(only ? { from: only, to: only } : {}) }),
    [chosen, search, only],
  );
  const {
    days,
    error,
    isPlaceholderData,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useHistory(filter);
  const set = (change: Partial<HistoryFilter>) =>
    setChosen((current) => ({ ...current, ...change }));
  const isFiltered = !isEverything(filter);
  const isOneDay = only !== null && isEverything({ ...filter, from: null, to: null });

  const clear = () => {
    setChosen(NO_FILTER);
    if (only) router.replace("/history", { scroll: false });
  };

  return (
    <div className="py-7 md:py-9">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <Button variant="primary" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          Add time
        </Button>
      </div>

      <div role="search" className="mt-5 mb-7 grid grid-cols-2 gap-2 md:flex md:flex-wrap">
        <div className="relative col-span-2 md:w-70">
          <Search
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-faint"
          />
          <input
            type="search"
            aria-label="Search in notes and categories"
            placeholder="Search notes and categories"
            value={chosen.search}
            onChange={(event) => set({ search: event.currentTarget.value })}
            className={cn(
              inputClass,
              "h-9 ps-9.5 pe-9 text-sm pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden",
            )}
          />
          {chosen.search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => set({ search: "" })}
              className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-faint hover:text-ink pointer-coarse:w-11"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
        <CategoryFilterSelect
          value={chosen.category}
          onChange={(category) => set({ category })}
          className="w-full md:w-auto md:max-w-60"
        />
        <Select
          label="Kind of session"
          size="sm"
          value={chosen.kind ?? "all"}
          onChange={(kind) => set({ kind: kind === "all" ? null : kind })}
          options={KINDS}
          className="w-full md:w-auto"
        />
        <DateRangeSelect
          className="max-md:col-span-2"
          value={filter.from && filter.to ? { from: filter.from, to: filter.to } : null}
          onChange={(range) => {
            set({ from: range?.from ?? null, to: range?.to ?? null });
            if (only) router.replace("/history", { scroll: false });
          }}
          today={today}
          weekStartsOn={settings.week_starts_on}
          placeholder="Any day"
        />
        {isFiltered && (
          <Button variant="quiet" size="sm" onClick={clear} className="max-md:col-span-2">
            Clear filters
          </Button>
        )}
      </div>

      {days === undefined ? (
        error ? (
          <Message title="The history could not be loaded" action="Try again" onAction={refetch}>
            {error.message}
          </Message>
        ) : (
          <div className="border-t border-line py-6">
            <LoadingSquares label="Loading your sessions" rows={3} />
          </div>
        )
      ) : days.length === 0 ? (
        isOneDay ? (
          <Message
            title={`Nothing on ${formatDay(only, "long")}`}
            action="Add time"
            onAction={() => setAdding(true)}
            other="Show all days"
            onOther={clear}
          >
            If you forgot to track it, add the time here.
          </Message>
        ) : isFiltered ? (
          <Message title="No sessions match these filters" action="Clear filters" onAction={clear}>
            Try other days, or another word.
          </Message>
        ) : (
          <FirstSession title="Your history starts with your first session">
            Finish one with the timer, or add time that you already spent.
          </FirstSession>
        )
      ) : (
        <div className={cn("transition-opacity", isPlaceholderData && "opacity-50")}>
          {days.map((entry) => (
            <HistoryDay key={entry.day} day={entry} today={today} />
          ))}
          {hasNextPage && (
            <div className="flex justify-center border-t border-line pt-6">
              <Button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                {isFetchingNextPage ? "Loading" : "Show earlier days"}
              </Button>
            </div>
          )}
        </div>
      )}
      {adding && <SessionDialog day={only ?? today} onClosed={() => setAdding(false)} />}
    </div>
  );
}

type MessageProps = {
  title: string;
  children: ReactNode;
  action: string;
  onAction: () => unknown;
  other?: string;
  onOther?: () => void;
};

/** In place of a list: what happened, and what can be done about it. */
function Message({ title, children, action, onAction, other, onOther }: MessageProps) {
  return (
    <div className="border-t border-line py-10">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mt-1 text-soft">{children}</p>
      <div className="mt-5 flex gap-2">
        <Button onClick={() => void onAction()}>{action}</Button>
        {other && (
          <Button variant="quiet" onClick={onOther}>
            {other}
          </Button>
        )}
      </div>
    </div>
  );
}
