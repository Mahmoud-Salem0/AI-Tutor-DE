/* DeutschMeister AI — Service Worker (Offline App Shell + Network-Only Live API) */
const CACHE_NAME = 'deutschmeister-shell-v18';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/apple-touch-icon.png',
  '/js/app.js',
  '/js/engine/v2-client.js',
  '/js/engine/word-lookup.js',
  '/js/engine/state.js',
  '/js/engine/live-voice.js',
  '/js/engine/vad-gate.js',
  '/js/engine/reader.js',
  '/js/engine/commute-sprint.js',
  '/js/engine/pronunciation.js',
  '/js/engine/speech.js',
  '/js/engine/linguistics.js',
  '/js/data/modules-data.js',
  '/js/data/scenarios-data.js',
  '/js/data/vocab-and-dictionary.js',
  '/js/data/assessment-data.js', '/js/data/exam-governance.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept or cache live AI/voice/TTS API calls or cross-origin requests
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // Network-first for HTML navigations so users immediately receive new deployments
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return resp;
        })
        .catch(async () => (await caches.match('/index.html')) || Response.error())
    );
    return;
  }

  // Stale-while-revalidate for static assets & learning modules
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      const networkFetch = fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.type === 'basic') {
            cache.put(req, resp.clone());
          }
          return resp;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      const fresh = await networkFetch;
      if (fresh) return fresh;
      return Response.error();
    })
  );
});
