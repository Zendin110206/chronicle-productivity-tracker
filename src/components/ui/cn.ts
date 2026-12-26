import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: { theme: { radius: ["cell", "control", "menu", "sheet", "field"], shadow: ["pop"] } },
});

export function cn(...classes: ClassValue[]): string {
  return merge(clsx(classes));
}
