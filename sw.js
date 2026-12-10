// Offline support: precache the app, data and every product photo, then serve cache-first.
// Bump VERSION whenever app files or data change so phones pick up the update.
const VERSION = 'ls-v233';
self.window = self;
importScripts('data/images.js');

const SHELL = [
  './', 'index.html', 'app.css', 'app.js', 'pkgpdf.js', 'config.js', 'cloud.js', 'manifest.webmanifest',
  'data/lights.js', 'data/accessories.js', 'data/modifiers.js', 'data/fit.js', 'data/images.js', 'data/more.js', 'data/acc-specs.js',
  'icons/icon.svg', 'icons/placeholder.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // cache: 'reload' skips the browser's HTTP cache so a new version never stores a stale copy.
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    // Photos are added one by one so a single missing file can't break the install.
    await Promise.all(Object.values(self.IMAGES || {}).map((u) => cache.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      return (await cache.match('index.html')) || Response.error();
    }
  })());
});
