"use client";

import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { isPaused } from "@/lib/sessions/session";
import { useChronicle } from "@/state/chronicle";

const TYPING = "input, textarea, select, [contenteditable=true]";
/** On these, the space bar already has a meaning. A link only listens to Enter. */
const PRESSABLE = "button, [role=button], [role=switch]";
/** A short message is technically a dialog as well, but it must not block the keys. */
const OPEN_LAYER =
  ":is([role=dialog], [role=alertdialog], [role=menu], [role=listbox]):not([data-toasts] *)";

/** Space starts, pauses, and resumes. F finishes, and N adds time by hand. */
export function useShortcuts({ onAdd }: { onAdd: () => void }): void {
  const { settings, running, startNext, pause, resume, finish } = useChronicle();
  const onToday = usePathname() === "/";

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!settings.shortcuts_enabled) return;
    if (event.defaultPrevented || event.repeat || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(TYPING) || document.querySelector(OPEN_LAYER)) return;

    const key = event.key.toLowerCase();
    if (key === " ") {
      // On the other pages the space bar scrolls, as everywhere on the web. There, nobody
      // would notice that the timer stopped.
      if (!onToday || target?.closest(PRESSABLE)) return;
      event.preventDefault();
      window.scrollTo({ top: 0 });
      if (!running) startNext();
      else if (isPaused(running)) resume();
      else pause();
    } else if (key === "f" && running) {
      event.preventDefault();
      if (onToday) window.scrollTo({ top: 0 });
      finish();
    } else if (key === "n") {
      event.preventDefault();
      onAdd();
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
