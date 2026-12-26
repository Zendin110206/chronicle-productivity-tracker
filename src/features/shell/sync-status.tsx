"use client";

import { useIsMutating } from "@tanstack/react-query";
import { Check, CloudAlert, CloudOff, LoaderCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { useChronicle } from "@/state/chronicle";
import { useOnline } from "@/state/online";

type Status = { icon: LucideIcon; text: string; detail: string; loud: boolean };

/**
 * Says where the time is right now: safe on the server, or still on this device.
 * Nothing is ever called saved before the server has confirmed it.
 */
export function useSyncStatus(): Status {
  const { sync, problem, entries } = useChronicle();
  const online = useOnline();
  const sending = useIsMutating() > 0;
  const waiting = entries.filter((entry) => entry.dirty).length;
  const changes = waiting === 1 ? "One change is" : `${waiting} changes are`;

  if (sync === "refused") {
    return {
      icon: CloudAlert,
      text: "Not saved",
      detail: "The database refused a change. See the message on this page.",
      loud: true,
    };
  }
  if (waiting > 0 && (sync === "offline" || !online)) {
    return {
      icon: CloudOff,
      text: "On this device",
      detail: `No connection. ${changes} kept here and will be sent later.`,
      loud: true,
    };
  }
  if (sync === "saving" || sending) {
    return {
      icon: LoaderCircle,
      text: "Saving",
      detail: "Sending your last change.",
      loud: false,
    };
  }
  if (waiting > 0) {
    // Another window of this browser made the change, and is probably sending it right now.
    return {
      icon: LoaderCircle,
      text: "Not sent yet",
      detail: `${changes} kept on this device until the database has them.`,
      loud: false,
    };
  }
  if (problem || !online) {
    return {
      icon: CloudOff,
      text: "Offline",
      detail: problem?.message ?? "No connection. You can keep using the timer.",
      loud: true,
    };
  }
  return {
    icon: Check,
    text: "Saved",
    detail: "Everything is stored in your database.",
    loud: false,
  };
}

export function SyncStatus({ className }: { className?: string }) {
  const { icon: Icon, text, detail, loud } = useSyncStatus();
  return (
    <span
      role="status"
      title={detail}
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-sm whitespace-nowrap",
        loud ? "font-semibold" : "opacity-75",
        className,
      )}
    >
      <span className="optical">
        <Icon aria-hidden className={cn("size-4", Icon === LoaderCircle && "animate-spin")} />
      </span>
      {text}
    </span>
  );
}
