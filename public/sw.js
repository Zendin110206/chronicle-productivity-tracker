/*
 * Lets Chronicle open without a connection.
 *
 * Only the app itself is stored here: the pages, the scripts, and the fonts. The
 * sessions are none of its business. They live in the database and in the local
 * storage of the browser, see src/lib/sync/session-store.ts.
 */
const PAGES = "chronicle-pages-v1";
const FILES = "chronicle-files-v1";
const APP_PAGES = ["/", "/history", "/analytics", "/settings", "/sign-in"];
const NETWORK_TIMEOUT_MS = 4000;

/** Stores the pages, and every file that they need. One visit with a connection is enough. */
async function storeApp() {
  const pages = await caches.open(PAGES);
  const files = await caches.open(FILES);
  const needed = new Set(["/alarm.js"]);
  await Promise.allSettled(
    APP_PAGES.map(async (page) => {
      const response = await fetch(page);
      if (!response.ok || response.redirected) return;
      await pages.put(page, response.clone());
      const html = await response.text();
      for (const [file] of html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)) needed.add(file);
    }),
  );
  await Promise.allSettled([...needed].map((file) => files.add(file)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(storeApp().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("chronicle-") && name !== PAGES && name !== FILES)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** The newest page when there is a connection, and the stored one when there is none. */
async function openPage(request) {
  const cache = await caches.open(PAGES);
  const { pathname } = new URL(request.url);
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(NETWORK_TIMEOUT_MS) });
    if (response.ok && !response.redirected && APP_PAGES.includes(pathname)) {
      await cache.put(pathname, response.clone());
    }
    return response;
  } catch (error) {
    const stored = (await cache.match(pathname)) ?? (await cache.match("/"));
    if (stored) return stored;
    throw error;
  }
}

/** Built files have a fingerprint in their name and never change, so one download is enough. */
async function openFile(request) {
  const cache = await caches.open(FILES);
  const stored = await cache.match(request);
  if (stored) return stored;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    void tidy(cache);
  }
  return response;
}

/** Drops the oldest files, or every new version would leave its own behind for ever. */
async function tidy(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - 300)).map((key) => cache.delete(key)));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(openPage(request));
  else if (/^\/(_next\/static\/|icons\/|alarm\.js$)/.test(url.pathname)) {
    event.respondWith(openFile(request));
  }
});

/** A tap on "Time for a break" leads back to the timer. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const [open] = windows;
      return open ? open.focus() : self.clients.openWindow("/");
    }),
  );
});
