"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { categoryName } from "@/lib/categories";
import { isPaused, productiveSeconds } from "@/lib/sessions/session";
import { formatClock } from "@/lib/time/format";
import { useChronicle } from "@/state/chronicle";
import { useResolvedTheme } from "@/state/theme";
import { useSecond } from "@/state/time";
import { isCurrent, PAGES } from "./navigation";

/** Shows the running timer in the title of the browser tab. */
export function PageTitle() {
  const { running, categories } = useChronicle();
  const pathname = usePathname();
  const now = useSecond(running !== null);
  const page = PAGES.find(({ href }) => isCurrent(href, pathname));

  let title = page && page.href !== "/" ? `${page.label} | Chronicle` : "Chronicle";
  if (running) {
    const time = formatClock(productiveSeconds(running, now));
    title = isPaused(running)
      ? `Break, ${time} | Chronicle`
      : `${time} ${categoryName(categories, running.categoryId)}`;
  }

  useEffect(() => {
    document.title = title;
  }, [title]);

  return null;
}

/** Colours the bar of the phone like the top of the page. */
export function useThemeColor(header: React.RefObject<HTMLElement | null>, state: string): void {
  const theme = useResolvedTheme();
  const pathname = usePathname();
  useEffect(() => {
    const own = header.current ? getComputedStyle(header.current).backgroundColor : "";
    const visible = own !== "" && own !== "rgba(0, 0, 0, 0)" && own !== "transparent";
    const color = visible ? own : getComputedStyle(document.body).backgroundColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  }, [header, state, theme, pathname]);
}
