"use client";

import { useEffect, useState } from "react";
import { areSignupsOpen } from "@/lib/api";
import { isConfigured } from "@/lib/supabase/client";

/** Null while nobody knows, for example without a connection. */
export function useSignupsOpen(): boolean | null {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isConfigured) return;
    let current = true;
    areSignupsOpen().then(
      (value) => current && setOpen(value),
      () => {},
    );
    return () => {
      current = false;
    };
  }, []);
  return open;
}
