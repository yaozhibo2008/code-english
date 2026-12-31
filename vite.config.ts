import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 构建结束后扫描 dist，生成带完整预缓存清单的 Service Worker。
 * 这样首次联网打开后，2045 词应用壳和打包资源都能离线使用。
 */
function pwaServiceWorkerPlugin(): Plugin {
  return {
    name: 'code-english-pwa-sw',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve('dist');
      const files: string[] = [];

      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else files.push(full);
        }
      };
      walk(distDir);

      const precache = files
        .map((file) => path.relative(distDir, file).split(path.sep).join('/'))
        .filter((rel) => rel !== 'sw.js')
        .map((rel) => `/code-english/${rel}`);

      // 导航回退页
      if (!precache.includes('/code-english/index.html')) {
        precache.unshift('/code-english/index.html');
      }
      precache.unshift('/code-english/');

      const sw = `/* 编程英语小站 v3 · 离线 Service Worker（构建时自动生成） */
const CACHE_NAME = 'code-english-v3-${Date.now()}';
const PRECACHE_URLS = ${JSON.stringify(precache, null, 2)};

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
        .catch(() => {
          if (req.mode === 'navigate') {
            return caches.match('/code-english/index.html');
          }
          return caches.match('/code-english/');
        });
    })
  );
});
`;
      fs.writeFileSync(path.join(distDir, 'sw.js'), sw, 'utf8');
    },
  };
}

// Vite 配置文件
// base 设置为 '/code-english/'，确保部署到 GitHub Pages 子路径时资源能正常加载
export default defineConfig({
  base: '/code-english/',
  plugins: [pwaServiceWorkerPlugin()],
});
