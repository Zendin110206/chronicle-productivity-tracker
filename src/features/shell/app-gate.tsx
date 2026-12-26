"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LogoMark } from "@/components/logo";
import { ToastProvider } from "@/components/ui/toast";
import { isConfigured } from "@/lib/supabase/client";
import { forgetFigures, useAccount } from "@/state/account";
import { Providers } from "./providers";
import { SetupHelp } from "./setup-help";
import { Shell } from "./shell";

/** Lets people in who are signed in, and sends everybody else to the sign-in page. */
export function AppGate({ children }: { children: ReactNode }) {
  const account = useAccount();
  const router = useRouter();
  const pathname = usePathname();
  const signedOut = isConfigured && account === "none";

  useEffect(() => {
    if (!signedOut) return;
    forgetFigures();
    router.replace(pathname === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, router, pathname]);

  if (!isConfigured) return <SetupHelp />;
  if (typeof account === "string") return <Splash />;
  return (
    <Providers key={account.id} account={account}>
      <ToastProvider>
        <Shell>{children}</Shell>
      </ToastProvider>
    </Providers>
  );
}

export function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Loading">
      <LogoMark className="size-9 animate-breathe gap-0.75" />
    </div>
  );
}
