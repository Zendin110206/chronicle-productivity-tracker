"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArchiveRestore, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { clock, getAllSessions, getDeletedSessions, restoreBackup } from "@/lib/api";
import { createBackup, parseBackup, summarizeBackup, type Backup } from "@/lib/backup/backup";
import { toCsv } from "@/lib/backup/csv";
import { categoryName } from "@/lib/categories";
import { productiveSeconds } from "@/lib/sessions/session";
import { daysBetween } from "@/lib/time/days";
import { countOf, formatDay, formatDuration } from "@/lib/time/format";
import { dayAt } from "@/lib/time/zone";
import { historyKey, useChronicle, useUpdateSettings } from "@/state/chronicle";
import { Row, Section } from "./parts";

function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function DataSettings() {
  const { settings, categories } = useChronicle();
  const update = useUpdateSettings();
  const [busy, setBusy] = useState<"backup" | "csv" | null>(null);
  const today = dayAt(clock.now(), settings.time_zone);

  const run = async (what: "backup" | "csv") => {
    setBusy(what);
    try {
      const sessions = await getAllSessions();
      if (what === "csv") {
        const text = toCsv(sessions, categories, settings.time_zone);
        download(`chronicle-${today}.csv`, text, "text/csv;charset=utf-8");
      } else {
        const now = clock.now();
        const backup = createBackup({ settings, categories, sessions, now });
        download(
          `chronicle-backup-${today}.json`,
          JSON.stringify(backup, null, 1),
          "application/json",
        );
        update.mutate({ last_backup_at: new Date(now).toISOString() });
      }
      toast(`${countOf(sessions.length, "session")} exported`);
    } catch (error) {
      toast("The export did not work", {
        type: "error",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      id="data"
      title="Your data"
      description="Download a copy of everything now and then. You can restore it here or in another copy of Chronicle."
    >
      <Row
        label="Full backup"
        hint={lastBackup(settings.last_backup_at, settings.time_zone, today)}
      >
        <Button disabled={busy !== null} onClick={() => void run("backup")}>
          <Download aria-hidden />
          {busy === "backup" ? "Preparing" : "Download backup"}
        </Button>
      </Row>
      <Row label="Table for Excel or Python" hint="A CSV file with one line per session.">
        <Button disabled={busy !== null} onClick={() => void run("csv")}>
          <FileSpreadsheet aria-hidden />
          {busy === "csv" ? "Preparing" : "Download CSV"}
        </Button>
      </Row>
      <RestoreRow />
      <DeletedSessions />
    </Section>
  );
}

function lastBackup(at: string | null, timeZone: string, today: string): string {
  if (!at) return "You have never made one. Once a month is a good habit.";
  const day = dayAt(Date.parse(at), timeZone);
  const age = daysBetween(day, today);
  if (age <= 0) return "The last one is from today.";
  return `The last one is from ${formatDay(day, "date")}, ${countOf(age, "day")} ago.`;
}

function RestoreRow() {
  const input = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);

  const open = async (file: File | undefined) => {
    if (!file) return;
    try {
      setBackup(parseBackup(await file.text()));
    } catch (error) {
      toast("This file cannot be restored", {
        type: "error",
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  return (
    <Row
      label="Restore a backup"
      hint="Adds what is missing. Sessions that are already here are never doubled or changed."
    >
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Backup file"
        tabIndex={-1}
        onChange={(event) => {
          void open(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <Button onClick={() => input.current?.click()}>
        <Upload aria-hidden />
        Choose file
      </Button>
      {backup && <RestoreDialog backup={backup} onClosed={() => setBackup(null)} />}
    </Row>
  );
}

const SESSIONS_PER_REQUEST = 250;

function RestoreDialog({ backup, onClosed }: { backup: Backup; onClosed: () => void }) {
  const { settings, refresh } = useChronicle();
  const update = useUpdateSettings();
  const dialog = useDialog(onClosed);
  const [withSettings, setWithSettings] = useState(false);
  /** From 0 to 1, or null while nothing is being restored. */
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const summary = summarizeBackup(backup, settings.time_zone);
  const busy = progress !== null;

  const restore = async () => {
    if (busy) return;
    setProblem(null);
    let added = 0;
    let skipped = 0;
    try {
      // The first request also brings the categories, even when there are no sessions.
      for (
        let from = 0;
        from === 0 || from < backup.sessions.length;
        from += SESSIONS_PER_REQUEST
      ) {
        setProgress(from / Math.max(1, backup.sessions.length));
        const result = await restoreBackup(
          backup.categories,
          backup.sessions.slice(from, from + SESSIONS_PER_REQUEST),
        );
        added += result.sessions;
        skipped += result.skipped;
      }
      if (withSettings) {
        const { last_backup_at: _, ...rest } = backup.settings;
        await update.mutateAsync(rest);
      }
      dialog.close();
      toast(`${countOf(added, "session")} restored`, {
        description:
          skipped === 0
            ? undefined
            : skipped === 1
              ? "1 was already here and stays as it is."
              : `${skipped.toLocaleString("en-US")} were already here and stay as they are.`,
      });
    } catch (error) {
      setProblem(
        `${error instanceof Error ? error.message : "Something went wrong."} You can simply try again. What is already restored will not be doubled.`,
      );
    } finally {
      setProgress(null);
      await refresh();
    }
  };

  return (
    <Dialog
      state={{ ...dialog, close: () => !busy && dialog.close() }}
      title="Restore this backup?"
      onSubmit={() => void restore()}
      footer={
        <Button type="submit" variant="primary" size="lg" className="flex-1" disabled={busy}>
          {busy ? `Restoring, ${Math.round(progress * 100)}%` : "Restore"}
        </Button>
      }
    >
      <dl className="divide-y divide-line">
        <Fact name="Made on">
          {formatDay(dayAt(Date.parse(backup.exported_at), settings.time_zone), "date")}
        </Fact>
        <Fact name="Sessions">{summary.sessions.toLocaleString("en-US")}</Fact>
        <Fact name="Time">{formatDuration(summary.seconds)}</Fact>
        {summary.from && summary.to && (
          <Fact name="Days">
            {formatDay(summary.from, "date")} to {formatDay(summary.to, "date")}
          </Fact>
        )}
        <Fact name="Categories">{summary.categories}</Fact>
      </dl>
      <label className="mt-4 flex items-center justify-between gap-4 rounded-control bg-fill p-3.5">
        <span>
          <span className="block font-medium">Settings as well</span>
          <span className="block text-sm text-soft">
            Replaces everything on this page: name, theme, goals, time zone, and the rest.
          </span>
        </span>
        <Switch label="Settings as well" checked={withSettings} onChange={setWithSettings} />
      </label>
      {problem && (
        <p
          role="alert"
          className="mt-4 rounded-control bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {problem}
        </p>
      )}
    </Dialog>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 first:pt-0">
      <dt className="text-soft">{name}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

/** A second chance for sessions that were deleted, after the short "Undo" is gone. */
function DeletedSessions() {
  const { account, categories, settings, save } = useChronicle();
  const client = useQueryClient();
  const queryKey = [...historyKey(account.id), "deleted"];
  const { data } = useQuery({ queryKey, queryFn: getDeletedSessions });
  const [showing, setShowing] = useState(false);
  if (!data || data.length === 0) return null;

  return (
    <Row
      label="Deleted sessions"
      hint="They can be brought back for 30 days. After that they are gone for good."
    >
      <Button aria-expanded={showing} onClick={() => setShowing(!showing)}>
        {showing ? "Hide" : `Show ${data.length}`}
      </Button>
      {showing && (
        <ul className="w-full divide-y divide-line">
          {data.map((session) => (
            <li key={session.id} className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {categoryName(categories, session.categoryId)}
                </span>
                <span className="block truncate text-sm text-soft">
                  {formatDuration(productiveSeconds(session, 0))},{" "}
                  {formatDay(
                    session.entryDate ?? dayAt(session.startedAt ?? 0, settings.time_zone),
                    "date",
                  )}
                  {session.note && `, ${session.note}`}
                </span>
              </span>
              <Button
                variant="quiet"
                size="sm"
                onClick={() => {
                  save({ ...session, deletedAt: null }, session);
                  client.setQueryData<typeof data>(queryKey, (current) =>
                    current?.filter((other) => other.id !== session.id),
                  );
                }}
              >
                <ArchiveRestore aria-hidden />
                Bring back
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Row>
  );
}
