"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyWeek } from "@/components/squares";
import { buttonClass } from "@/components/ui/button";
import { addDays, startOfWeek, weekdayOf } from "@/lib/time/days";
import { weekdayName } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { useToday } from "@/state/time";

/** What History and Analytics show before there is anything to show. */
export function FirstSession({ title, children }: { title: string; children: ReactNode }) {
  const { settings, running } = useChronicle();
  const today = useToday(settings.time_zone);
  const first = startOfWeek(today, settings.week_starts_on);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(first, index);
    return { name: weekdayName(weekdayOf(day), "short"), today: day === today };
  });
  return (
    <div className="border-t border-line py-10">
      <EmptyWeek days={days} />
      <p className="mt-7 text-lg font-semibold">{title}</p>
      <p className="mt-1 max-w-md text-soft">{children}</p>
      <Link href="/" className={buttonClass({ variant: "primary", className: "mt-5" })}>
        {running ? "Go to the timer" : "Start the timer"}
      </Link>
    </div>
  );
}
