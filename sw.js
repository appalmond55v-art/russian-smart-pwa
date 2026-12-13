const CACHE_NAME = 'russkiy-lab-v9';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './questions.json',
  './css/styles.css',
  './js/app.js',
  './js/sound.js',
  './js/storage.js',
  './js/gemini.js',
  './js/puzzle.js',
  './js/vocab.js',
  './js/settings.js',
  './js/cheatsheet.js',
  './js/drill.js',
  './js/conversation.js',
  './js/composition.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Only handle GET requests inside this PWA's subdirectory scope (ignores external APIs like googleapis.com)
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) {
    return;
  }

  const url = new URL(event.request.url);

  // Network-first for HTML navigations & JSON data so updates on GitHub Pages propagate smoothly
  if (
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('/')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(event.request, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (event.request.mode === 'navigate') {
              return caches.match('./index.html');
            }
            return undefined;
          })
        )
    );
    return;
  }

  // Cache-first for static assets (CSS, JS, Icons)
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      });
    })
  );
});
