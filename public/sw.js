// Commonplace service worker: precache the entire app shell, serve
// cache-first, clean old caches on activate. Bump CACHE on every deploy —
// the update flow in app.js offers a reload when a new version is waiting.

const CACHE = 'commonplace-v1';

// Every file in public/ except this worker (verified by
// scripts/verify-precache.mjs — keep the two in sync).
const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'fonts/Literata-Italic-var-latin.woff2',
  'fonts/Literata-var-latin.woff2',
  'fonts/OFL.txt',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'js/app.js',
  'js/backup.js',
  'js/cycle.js',
  'js/db.js',
  'js/dedupe.js',
  'js/parser.js',
  'js/store.js',
  'js/ui/dom.js',
  'js/ui/filter.js',
  'js/ui/importer.js',
  'js/ui/library.js',
  'js/ui/onboarding.js',
  'js/ui/platform.js',
  'js/ui/quote.js',
  'js/ui/settings.js',
  'js/ui/toast.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(
      (cached) =>
        cached ||
        fetch(request).catch(() => {
          // Offline and uncached: navigations fall back to the app shell.
          if (request.mode === 'navigate') return caches.match('index.html');
          return Response.error();
        })
    )
  );
});
