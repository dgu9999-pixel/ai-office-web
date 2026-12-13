/* AI 비서실 서비스 워커 — 홈 화면에 설치하고, 화면을 열 때 최신 파일을 먼저 받는다.
 *
 * 규칙
 *  - 같은 출처의 GET 만 다룬다(릴레이 서버·Google 로그인 스크립트는 그대로 지나간다).
 *  - 네트워크 우선: 온라인일 때는 늘 새 파일을 받아 캐시를 갱신한다(config.js 수정이 바로 반영).
 *  - 오프라인이면 캐시, 화면 이동이면 캐시된 index.html 로 대신한다.
 *  - /api 응답은 캐시하지 않는다.
 */
const VERSION = 'ai-office-v2';
const SHELL = [
  './',
  './index.html',
  './config.js',
  './manifest.json',
  './assets/styles.css',
  './assets/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => undefined);
      }
      return response;
    } catch (error) {
      const hit = await caches.match(request, { ignoreSearch: true });
      if (hit) return hit;
      if (request.mode === 'navigate') {
        const fallback = await caches.match('./index.html');
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
