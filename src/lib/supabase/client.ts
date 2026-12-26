import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False when somebody runs Chronicle without telling it where the database is. */
export const isConfigured = Boolean(url && key);

export const AUTH_STORAGE_KEY = "chronicle:auth";

const TIMEOUT_MS = 15_000;

let client: SupabaseClient | undefined;

export function supabase(): SupabaseClient {
  if (!url || !key)
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and the publishable key are missing.");
  client ??= createClient(url, key, {
    auth: { storageKey: AUTH_STORAGE_KEY },
    global: {
      // Without a limit, a request on a dying connection would hang for minutes.
      fetch: (input, init) =>
        fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS) }),
    },
  });
  return client;
}
