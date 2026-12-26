"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { LoadingSquares } from "@/components/squares";
import { Button } from "@/components/ui/button";
import { SessionDialog } from "@/features/sessions/session-dialog";
import { SessionRow } from "@/features/sessions/session-row";
import { useDaySessions } from "@/features/sessions/use-day-sessions";
import { useChronicle } from "@/state/chronicle";
import { useToday } from "@/state/time";

export function TodaySessions() {
  const { settings, running } = useChronicle();
  const today = useToday(settings.time_zone);
  const entries = useDaySessions(today);
  const [adding, setAdding] = useState(false);

  return (
    <section aria-labelledby="today-sessions" className="border-t border-line py-7">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="today-sessions" className="text-lg font-semibold">
          Finished today
        </h2>
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          Add time
        </Button>
      </div>
      {entries === undefined ? (
        <LoadingSquares label="Loading the sessions of today" />
      ) : entries.length === 0 ? (
        <p className="py-4 text-soft">
          {running
            ? "The running session appears here when you finish it."
            : "Nothing yet. Press Start, or add time that you already spent."}
        </p>
      ) : (
        <ul>
          {entries.map((entry) => (
            <SessionRow key={entry.session.id} entry={entry} day={today} />
          ))}
        </ul>
      )}
      {adding && <SessionDialog day={today} onClosed={() => setAdding(false)} />}
    </section>
  );
}
