// Service worker: aplikacja otwiera się także bez internetu.
// Linie oznaczone @version i @precache uzupełnia automatycznie scripts/build.mjs przy wdrożeniu.
const VERSION = 'dev'; // @version
const PRECACHE = ['./', 'index.html']; // @precache

const APP_CACHE = 'planer-app-' + VERSION;
const EXT_CACHE = 'planer-ext-v1';
// Zewnętrzne zasoby, które warto mieć offline: czcionki i SDK Firebase.
const EXT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('planer-app-') && k !== APP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    // Najpierw sieć (z rewalidacją), przy braku internetu — kopia z cache.
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(APP_CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' })
          .then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
    );
    return;
  }

  if (EXT_HOSTS.includes(url.hostname)) {
    // Najpierw cache, w tle odświeżenie (czcionki i SDK zmieniają się rzadko).
    event.respondWith(caches.open(EXT_CACHE).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
  }
  // Pozostałe żądania (np. Firestore, logowanie) idą normalnie do sieci.
});
