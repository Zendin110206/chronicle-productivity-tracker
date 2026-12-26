"use client";

import { useEffect, useState } from "react";
import { areSignupsOpen } from "@/lib/api";
import { isConfigured } from "@/lib/supabase/client";

/**
 * Null until the answer is there. Without an answer, the way to a new account stays
 * open: the database checks it again, and nobody should stand in front of a hidden door.
 */
export function useSignupsOpen(): boolean | null {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isConfigured) return;
    let current = true;
    areSignupsOpen().then(
      (value) => current && setOpen(value),
      () => current && setOpen(true),
    );
    return () => {
      current = false;
    };
  }, []);
  return open;
}
