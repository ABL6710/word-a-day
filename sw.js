// Keeps the app working without a connection: answer from the saved copy at once,
// and refresh that copy in the background when the network is there.
const CACHE = 'word-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'src/core.js', 'words.json', 'config.json', 'manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req)
        .then(async (res) => {
          if (res.ok) await cache.put(req, res.clone());
          return res;
        })
        .catch(() => saved);
      // keep the worker alive until the saved copy has been refreshed
      event.waitUntil(fresh);
      return saved || fresh;
    })
  );
});
