/* ROLEVE Survey service worker: the app works with no signal on site. Bump VERSION on every release. */
const VERSION = 'roleve-v5.2.0';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'geo.js', 'vendor/three.min.js', 'vendor/OrbitControls.js', 'vendor/cv.js', 'vendor/aruco.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...['Barlow-400', 'Barlow-500', 'Barlow-600', 'BarlowCondensed-600', 'BarlowCondensed-700'].flatMap(f => [`fonts/${f}-latin.woff2`, `fonts/${f}-latin-ext.woff2`])];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('roleve-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  /* cache first for the app shell; the new version arrives through the install step above */
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).then(res => {
    if (res.ok && new URL(r.url).pathname.includes('/roleve-survey/')) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(r, cp)); }
    return res;
  }).catch(() => r.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
