import type { Metadata, Viewport } from "next";
import { M_PLUS_2 } from "next/font/google";
import type { ReactNode } from "react";
import { ServiceWorker } from "@/features/shell/service-worker";
import { THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

// Made in Japan, with digits that all have the same width and with real Japanese
// letters. A note about the particle に looks as good as the rest of the page.
const mPlus = M_PLUS_2({
  subsets: ["latin"],
  variable: "--font-m-plus",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Chronicle", template: "%s | Chronicle" },
  description:
    "A free, open source time tracker that shows how long you really worked today, this week, and in the last year.",
  applicationName: "Chronicle",
  appleWebApp: { capable: true, title: "Chronicle", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fafbfa",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={mPlus.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <div className="app-root">{children}</div>
        <ServiceWorker />
      </body>
    </html>
  );
}
