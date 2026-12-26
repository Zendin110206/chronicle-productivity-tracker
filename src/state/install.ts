"use client";

import { useSyncExternalStore } from "react";
import { useMediaQuery } from "./media";

/** Chromium fires this when the app can be installed. It is not in the DOM types. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

let event: InstallEvent | null = null;
const listeners = new Set<() => void>();

function notify(next: InstallEvent | null) {
  event = next;
  for (const listener of listeners) listener();
}

// The event comes once, soon after the page has loaded, so it has to be kept.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (incoming) => {
    incoming.preventDefault();
    notify(incoming as InstallEvent);
  });
  window.addEventListener("appinstalled", () => notify(null));
}

export function useInstall() {
  const installed = useMediaQuery("(display-mode: standalone)");
  const available = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => event,
    () => null,
  );
  return {
    installed,
    prompt: available
      ? async () => {
          await available.prompt();
          notify(null);
        }
      : null,
  };
}
