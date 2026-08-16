/* =========================================================
 * sw.js — Service Worker（PWA・オフライン対応）
 * データはlocalStorageのため、電波が弱い場所でも画面は開ける。
 * キャッシュ更新時はCACHE_NAMEのバージョンを上げること。
 * ========================================================= */
const CACHE_NAME = 'kintai-cache-v6';
const ASSETS = [
  './index.html',
  './admin.html',
  './css/style.css',
  './src/utils/id.js',
  './src/utils/format.js',
  './src/data/dal.js',
  './src/core/permission.js',
  './src/core/period.js',
  './src/core/audit.js',
  './src/core/payroll.js',
  './src/core/drink.js',
  './src/core/attendance.js',
  './src/core/approval.js',
  './src/core/shift.js',
  './src/core/closing.js',
  './src/core/employee.js',
  './src/core/settings.js',
  './src/core/report.js',
  './src/ui/employeeApp.js',
  './src/ui/adminApp.js',
  './src/ui/notify.js',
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

/* 通知タップでアプリを前面に出す（既存のタブがあればフォーカス、なければ開く） */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});
