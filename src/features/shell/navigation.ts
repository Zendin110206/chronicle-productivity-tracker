import { ChartColumn, CalendarDays, SlidersHorizontal, Timer } from "lucide-react";

export const PAGES = [
  { href: "/", label: "Today", icon: Timer },
  { href: "/history", label: "History", icon: CalendarDays },
  { href: "/analytics", label: "Analytics", icon: ChartColumn },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal },
];

export const isCurrent = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);
