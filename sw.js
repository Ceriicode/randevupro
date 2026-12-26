// RandevuPro PWA Service Worker v3 (Network-First, Offline Fallback)
const CACHE_NAME = 'randevupro-v3.0.3';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/qrcode.min.js',
  './js/icons.js',
  './js/effects.js',
  './js/intro.js',
  './js/site-style.js',
  './js/notify.js',
  './js/music-player.js',
  './js/branding-ui.js',
  './js/custom-biz-editor.js',
  './js/templates.js',
  './js/utils.js',
  './js/store.js',
  './js/qr.js',
  './js/app.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.endsWith('.mp4')) return; // video parça parça iner

  event.respondWith(
    fetch(event.request)
      .then(res => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
