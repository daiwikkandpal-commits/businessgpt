/* IGCSE Mark service worker: makes the site installable and keeps the last-seen pages working offline.
   Pages and data are always fetched fresh first; images are cached since their names never change. */
const VERSION = 'v1';
const PAGES = 'igm-pages-' + VERSION, IMGS = 'igm-img-' + VERSION, DATA = 'igm-data-' + VERSION;
const CORE = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/logo.png'];
const MAX_IMGS = 400;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAGES).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('igm-') && !k.endsWith(VERSION)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trim(name, max) {
  const c = await caches.open(name), keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}
async function networkFirst(req, cacheName, fallback) {
  try {
    const res = await fetch(req);
    if (res.ok) { const c = await caches.open(cacheName); c.put(fallback || req, res.clone()); }
    return res;
  } catch (e) {
    const hit = await caches.match(fallback || req);
    if (hit) return hit;
    throw e;
  }
}
async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) { const c = await caches.open(IMGS); c.put(req, res.clone()); trim(IMGS, MAX_IMGS); }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;      // Supabase, Stripe, AI calls: untouched
  if (url.pathname.startsWith('/.netlify/')) return;                     // serverless functions: never cached
  if (req.mode === 'navigate') { e.respondWith(networkFirst(req, PAGES, '/')); return; }
  if (/\.(webp|png|jpe?g|gif|svg|ico)$/i.test(url.pathname)) { e.respondWith(cacheFirst(req)); return; }
  if (/\.json$/i.test(url.pathname)) { e.respondWith(networkFirst(req, DATA)); return; }
});
