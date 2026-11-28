/// <reference lib="webworker" />
// PaperLoop service worker (production builds only; see vite.config.ts).
//
// It precaches every file the build emits (Workbox, with revisions), answers
// internal navigations with the cached index.html, and answers three
// messages from the page. It caches nothing else, handles no cross-origin
// request, and never touches IndexedDB or localStorage.
//
// Updates: this worker never calls skipWaiting by itself. A waiting worker
// activates only when the page sends SKIP_WAITING after the user confirmed, or
// when every tab of the site has been closed. The one exception is the very
// first install, when there is no earlier worker and nothing to disturb: it
// claims the open page so the page that installed it is already controlled.

import { cacheNames } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL, matchPrecache, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] };

const manifest = self.__WB_MANIFEST;
const urlOf = (entry: string | PrecacheEntry) => (typeof entry === 'string' ? entry : entry.url);
// The plugin lists manifest.webmanifest twice (same URL, same revision); count each file once.
const uniqueUrls = [...new Set(manifest.map(urlOf))];

cleanupOutdatedCaches();
precacheAndRoute(manifest);
// Internal routes (/w/<id>/documents, /settings, ...) open the app shell.
// Paths with a file extension are never answered with HTML.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/\/[^/?]+\.[^/]+$/] }));

let firstInstall = false;
self.addEventListener('install', () => {
  firstInstall = !self.registration.active;
});
self.addEventListener('activate', (event) => {
  if (firstInstall) event.waitUntil(self.clients.claim());
});

/** Entries of the current manifest that are not in the precache. */
async function missingEntries(): Promise<string[]> {
  const missing: string[] = [];
  for (const url of uniqueUrls) if (!(await matchPrecache(url))) missing.push(url);
  return missing;
}

/** Fetches again whatever is missing (needs the network) and stores it under Workbox's own cache key. */
async function repair(): Promise<string[]> {
  const cache = await caches.open(cacheNames.precache);
  for (const url of await missingEntries()) {
    const key = getCacheKeyForURL(url);
    if (!key) continue;
    try {
      const response = await fetch(new URL(url, self.registration.scope).href, { cache: 'reload' });
      if (response.ok) await cache.put(key, response);
    } catch {
      /* Offline or unreachable: the entry stays missing and is reported. */
    }
  }
  return missingEntries();
}

self.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | null;
  if (data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
    return;
  }
  const port = event.ports[0];
  if (!port) return;
  if (data?.type === 'GET_PRECACHE_STATUS') {
    event.waitUntil(missingEntries().then((missing) => port.postMessage({ type: 'PRECACHE_STATUS', expected: uniqueUrls.length, missing })));
  } else if (data?.type === 'REPAIR_PRECACHE') {
    event.waitUntil(repair().then((missing) => port.postMessage({ type: 'PRECACHE_STATUS', expected: uniqueUrls.length, missing })));
  }
});
