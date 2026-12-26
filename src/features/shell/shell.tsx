"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Button, buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { SessionDialog } from "@/features/sessions/session-dialog";
import { StoppedEarlier } from "@/features/timer/stopped-earlier";
import { timerState } from "@/features/timer/timer-state";
import { useRhythmBell } from "@/features/timer/use-rhythm";
import { rememberActivity } from "@/state/activity";
import { useChronicle } from "@/state/chronicle";
import { useMediaQuery } from "@/state/media";
import { AccountMenu } from "./account-menu";
import { Splash } from "./app-gate";
import { DockedTimer } from "./docked-timer";
import { isCurrent, PAGES } from "./navigation";
import { PageTitle, useThemeColor } from "./page-title";
import { SyncStatus, useSyncStatus } from "./sync-status";
import { useShortcuts } from "./use-shortcuts";
import "@/state/install";

/** The frame around every page: a bar on top, and tabs at the bottom of a phone. */
export function Shell({ children }: { children: ReactNode }) {
  const { ready, problem, running, finished, asksForEnd, askForEnd } = useChronicle();
  const pathname = usePathname();
  const header = useRef<HTMLElement>(null);
  const [adding, setAdding] = useState(false);
  const { loud } = useSyncStatus();
  const onToday = pathname === "/";
  const onPhone = useMediaQuery("(width < 64rem)");
  const state = timerState(running, onToday ? finished : null);
  // On a phone, the bar is the upper part of the field with the stopwatch.
  const joined = onToday && onPhone ? state : undefined;

  useShortcuts({ onAdd: () => setAdding(true) });
  useRhythmBell();
  useThemeColor(header, `${state} ${ready}`);

  useEffect(() => {
    rememberActivity();
    window.addEventListener("pointerdown", rememberActivity);
    window.addEventListener("keydown", rememberActivity);
    return () => {
      window.removeEventListener("pointerdown", rememberActivity);
      window.removeEventListener("keydown", rememberActivity);
    };
  }, []);

  if (!ready) return problem ? <NothingHereYet /> : <Splash />;
  return (
    <div className="scroll-page min-h-dvh pb-[calc(4.5rem+var(--dock,0rem)+env(safe-area-inset-bottom))] md:pb-10">
      <PageTitle />
      <header
        ref={header}
        data-field={joined}
        className={cn(
          "pt-[env(safe-area-inset-top)] transition-colors duration-500 md:sticky md:top-0 md:z-30 md:line-when-scrolled md:bg-page",
          onToday && "max-md:bg-field max-md:text-field-ink",
        )}
      >
        <div className="mx-auto flex h-15 max-w-280 items-center gap-7 px-5 md:h-17 md:px-8">
          <Link href="/" aria-label="Chronicle, today" className="flex rounded-md">
            <Logo short={loud} />
          </Link>
          <nav aria-label="Pages" className="hidden gap-1 md:flex">
            {PAGES.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={isCurrent(href, pathname) ? "page" : undefined}
                className="rounded-control px-3 py-1.5 font-medium text-soft transition-colors hover:text-ink aria-[current=page]:bg-fill aria-[current=page]:text-ink"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex min-w-0 items-center gap-2 md:gap-3">
            {!onToday && <DockedTimer className="hidden max-w-72 md:flex" />}
            <SyncStatus />
            <AccountMenu className="-me-2" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-280 px-5 md:px-8">
        <div
          data-field={joined}
          className={cn(
            "transition-colors duration-500",
            onToday && "max-md:-mx-5 max-md:bg-field max-md:px-5",
          )}
        >
          <Notices />
        </div>
        {children}
      </main>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] md:hidden">
        {!onToday && running && (
          <div data-dock className="border-b border-line p-2">
            <DockedTimer className="h-13" />
          </div>
        )}
        <nav aria-label="Pages" className="mx-auto grid max-w-xl grid-cols-4">
          {PAGES.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent(href, pathname) ? "page" : undefined}
              className="flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-faint aria-[current=page]:font-semibold aria-[current=page]:text-ink"
            >
              <Icon aria-hidden className="size-5.5" strokeWidth={1.9} />
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {adding && <SessionDialog onClosed={() => setAdding(false)} />}
      {asksForEnd && <StoppedEarlier onClosed={() => askForEnd(false)} />}
    </div>
  );
}

/** Shown on a device that has never seen the figures and cannot get them now. */
function NothingHereYet() {
  const { problem, store, refresh } = useChronicle();
  const waiting = store.unsent.length;
  return (
    <main className="mx-auto max-w-lg px-5 py-20">
      <Logo />
      <h1 className="mt-10 text-2xl font-semibold">Your time is not here yet</h1>
      <p className="mt-3 text-soft">
        {problem?.message} Nothing is lost.{" "}
        {waiting === 0
          ? "This device has no copy of your time yet."
          : `${waiting === 1 ? "One change is" : `${waiting} changes are`} still only on this device and will be sent later.`}
      </p>
      <Button variant="primary" className="mt-6" onClick={() => void refresh()}>
        Try again
      </Button>
    </main>
  );
}

const noticeClass = "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-control px-4 py-3";

/** Things that stay visible until somebody has done something about them. */
function Notices() {
  const { entries, store, problem } = useChronicle();
  const refused = entries.filter((entry) => entry.problem !== null);
  const asleep = problem?.kind === "unavailable";
  if (refused.length === 0 && !asleep) return null;
  return (
    <ul className="flex flex-col gap-2 py-3">
      {asleep && (
        <li className={cn(noticeClass, "bg-notice-soft text-notice-ink")}>
          <p className="min-w-0 flex-1 basis-64">
            <span className="font-semibold">{problem.message}</span> You can go on with the timer.
            Everything new stays on this device until then.
          </p>
          <a
            href="https://supabase.com/dashboard/projects"
            target="_blank"
            rel="noreferrer"
            className={buttonClass({ size: "sm" })}
          >
            Open Supabase
          </a>
        </li>
      )}
      {refused.map((entry) => (
        <li key={entry.local.id} className={cn(noticeClass, "bg-danger-soft text-ink")}>
          <p className="min-w-0 flex-1 basis-64">
            <span className="font-semibold">A change to a session was not saved.</span>{" "}
            {entry.problem}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => store.retry(entry.local.id)}>
              Try again
            </Button>
            <Button size="sm" variant="quiet" onClick={() => store.discard(entry.local.id)}>
              Discard this change
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
