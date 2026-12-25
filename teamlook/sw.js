// TEAMLOOK SPORTS — 서비스 워커 (스코프 /teamlook/ 전용)
// 다른 앱(GitHub Pages 루트 및 하위 앱들) 캐시와 섞이지 않도록
// 자기 스코프 안의 GET 요청만 다룬다. 네트워크 우선 + 오프라인 폴백 캐시.
const CACHE_VERSION = 'teamlook-app-v2.2.0';
const LIVE_NEWS_PATH = 'data/live_news.json';
const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './data_source.js',
  './relay_engine.js',
  './tracker.js',
  './manifest.webmanifest',
  './data/live_news.json',
  './assets/stadium-bg.jpg',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './fonts/PretendardVariable.woff2',
];

const SCOPE_PATH = new URL(self.registration.scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('teamlook-app-') && k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return; // 다른 앱 경로는 건드리지 않는다

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 실시간 뉴스 JSON: ?t=<버킷> 쿼리가 붙어도 항상 네트워크에서 최신을 받고,
  // 오프라인일 때만 캐시된 마지막 스냅샷(쿼리 무시)으로 폴백한다.
  if (url.pathname === SCOPE_PATH + LIVE_NEWS_PATH) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./' + LIVE_NEWS_PATH, copy));
          }
          return res;
        })
        .catch(() => caches.match('./' + LIVE_NEWS_PATH, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
