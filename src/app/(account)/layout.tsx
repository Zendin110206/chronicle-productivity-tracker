import type { Viewport } from "next";
import type { ReactNode } from "react";

/** The upper edge of these pages is green on a phone, and the bar above it follows. */
export const viewport: Viewport = { themeColor: "#0f4a33" };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return children;
}
