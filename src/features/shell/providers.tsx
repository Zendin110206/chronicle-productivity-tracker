"use client";

import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { AUTH_STORAGE_KEY } from "@/lib/supabase/client";
import type { Account } from "@/state/account";
import { ChronicleProvider } from "@/state/chronicle";

/** Raise this number when the shape of the stored figures changes. */
const CACHE_VERSION = "1";

/** Timers in a browser cannot wait longer than 24.8 days. With more, they fire at once. */
const CACHE_AGE_MS = 24 * 24 * 60 * 60 * 1000;

function createClient(): QueryClient {
  // The query library assumes a connection until the browser reports a change.
  onlineManager.setOnline(navigator.onLine);
  return new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: CACHE_AGE_MS,
        // Without a connection a request fails, and then the page can say so. The
        // library would wait silently instead.
        networkMode: "always",
        refetchOnReconnect: "always",
        retry: (failures, error) =>
          error instanceof ApiError && error.kind === "offline" && failures < 2,
      },
    },
  });
}

/** The figures are written a moment later. By then, somebody may have signed out. */
const storageWhileSignedIn = {
  getItem: (key: string) => window.localStorage.getItem(key),
  removeItem: (key: string) => window.localStorage.removeItem(key),
  setItem: (key: string, value: string) => {
    if (window.localStorage.getItem(AUTH_STORAGE_KEY)) window.localStorage.setItem(key, value);
  },
};

/** The parts of the history that are worth keeping on the device. */
const KEPT = ["day", "newest"];

/**
 * Everything the pages need to know about one account. The figures of the last
 * visit are kept on the device, so Chronicle opens at once, also in a train
 * without a connection.
 */
export function Providers({ account, children }: { account: Account; children: ReactNode }) {
  const [client] = useState(createClient);
  const [persister] = useState(() =>
    createAsyncStoragePersister({
      storage: storageWhileSignedIn,
      key: `chronicle:${account.id}:figures`,
    }),
  );
  return (
    <PersistQueryClientProvider
      client={client}
      // Good enough to look at, but it always has to be checked against the server.
      onSuccess={() => client.invalidateQueries()}
      persistOptions={{
        persister,
        maxAge: CACHE_AGE_MS,
        buster: CACHE_VERSION,
        dehydrateOptions: {
          // Also after a failed refresh. The older figures are still better than none.
          shouldDehydrateQuery: ({ queryKey, state }) =>
            state.data !== undefined &&
            (queryKey[0] === "overview" || KEPT.includes(String(queryKey[2]))),
        },
      }}
    >
      <ChronicleProvider account={account}>{children}</ChronicleProvider>
    </PersistQueryClientProvider>
  );
}
