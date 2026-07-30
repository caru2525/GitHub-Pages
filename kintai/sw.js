/* =========================================================
 * sw.js — Service Worker（PWA・オフライン対応）
 * データはlocalStorageのため、電波が弱い場所でも画面は開ける。
 * キャッシュ更新時はCACHE_NAMEのバージョンを上げること。
 * ========================================================= */
const CACHE_NAME = 'kintai-cache-v2';
const ASSETS = [
  './index.html',
  './admin.html',
  './css/style.css',
  './js/store.js',
  './js/calc.js',
  './js/app.js',
  './js/admin.js',
  './manifest.json',
  './manifest-admin.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

/* ネットワーク優先→失敗時はキャッシュ（本番でAPI接続時もこの方針を維持しやすい） */
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
