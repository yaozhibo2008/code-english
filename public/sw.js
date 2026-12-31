/* 编程英语小站 v4 · 离线 Service Worker 源文件
 * 生产构建时会由 Vite 插件生成带完整预缓存清单的 dist/sw.js。
 * 这里保留同名文件，便于检查缓存版本与离线策略。
 */
const CACHE_NAME = 'code-english-v4';
const PRECACHE_URLS = [
  '/code-english/',
  '/code-english/index.html',
  '/code-english/manifest.webmanifest',
  '/code-english/icons/icon-192.svg',
  '/code-english/icons/icon-512.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith('/code-english/')) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match('/code-english/index.html'));
    })
  );
});
