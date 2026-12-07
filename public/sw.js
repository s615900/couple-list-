// 只快取離線提示頁；清單頁面與 API 一律走網路，才不會看到舊資料
const CACHE = 'cl-offline-v2';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add('/offline.html')).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.mode !== 'navigate' || new URL(request.url).pathname.startsWith('/api/')) return; // 登入跳轉不插手
  e.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
});
