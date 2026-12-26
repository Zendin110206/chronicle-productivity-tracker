"use client";

import { useSyncExternalStore } from "react";
import { AUTH_STORAGE_KEY, isConfigured, supabase } from "@/lib/supabase/client";

export type Account = { id: string; email: string };

/** `loading` only exists on the server and in the very first moment in the browser. */
export type AccountState = "loading" | "none" | Account;

let raw: string | null = null;
let state: AccountState = "none";

/**
 * Reads who is signed in from the storage, and not from supabase.auth.getSession().
 * That one needs a connection once the token is older than an hour. Without a
 * connection it would answer "nobody", and Chronicle would throw people out in
 * the middle of a session.
 */
function read(): AccountState {
  const stored = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (stored === raw) return state;
  raw = stored;
  try {
    const user = JSON.parse(stored ?? "null")?.user as { id?: string; email?: string } | undefined;
    const next = user?.id ? { id: user.id, email: user.email ?? "" } : "none";
    // Tokens are renewed every hour. Keep the same object while the person is the same.
    const same =
      typeof state === "object" &&
      typeof next === "object" &&
      state.id === next.id &&
      state.email === next.email;
    if (!same) state = next;
  } catch {
    state = "none";
  }
  return state;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  const subscription = isConfigured
    ? supabase().auth.onAuthStateChange(onChange).data.subscription
    : null;
  return () => {
    window.removeEventListener("storage", onChange);
    subscription?.unsubscribe();
  };
}

export function useAccount(): AccountState {
  return useSyncExternalStore(subscribe, read, () => "loading");
}

const PATIENCE_MS = 1_500;

/**
 * Signs out on this device. Without a connection, the library first tries for half
 * a minute to renew an old token. Nobody should have to wait for that in front of a
 * computer that is not their own.
 */
export async function signOut(): Promise<void> {
  const enough = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  await Promise.race([supabase().auth.signOut({ scope: "local" }), enough]);
  if (window.localStorage.getItem(AUTH_STORAGE_KEY) === null) return;
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  window.dispatchEvent(new StorageEvent("storage"));
}

/**
 * Removes what the next person at this computer could read. Only changes that still
 * have to be sent stay, until the same account signs in again.
 */
export function forgetFigures(): void {
  const { localStorage } = window;
  for (const key of Object.keys(localStorage)) {
    const [, , kind] = /^chronicle:([0-9a-f-]{36}):(figures$|session:)/.exec(key) ?? [];
    if (!kind) continue;
    const unsent = kind === "session:" && localStorage.getItem(key)?.includes('"dirty":true');
    if (!unsent) localStorage.removeItem(key);
  }
}
