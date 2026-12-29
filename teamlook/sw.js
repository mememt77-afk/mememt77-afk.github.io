// TEAMLOOK SPORTS — 서비스 워커 (스코프 /teamlook/ 전용)
// 다른 앱(GitHub Pages 루트 및 하위 앱들) 캐시와 섞이지 않도록
// 자기 스코프 안의 GET 요청만 다룬다. 네트워크 우선 + 오프라인 폴백 캐시.
const CACHE_VERSION = 'teamlook-app-v3.2.5';
const LIVE_NEWS_PATH = 'data/live_news.json';
// v3.1.0 — API-Sports 실데이터 스냅샷 (network-first, 오프라인 시 마지막 스냅샷 캐시 폴백)
const LIVE_MATCHES_PATH = 'data/live_matches.json';
const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './data_source.js',
  './relay_engine.js',
  './tracker.js',
  './sync_queue.js',
  './v3_data.js',
  './live_data.js',
  './team_ko.js',
  './manifest.webmanifest',
  './data/live_news.json',
  './data/live_matches.json',
  './assets/stadium-bg.jpg',
  './assets/news-fallback-football.jpg',
  './assets/news-fallback-basketball.jpg',
  './assets/news-fallback-volleyball.jpg',
  './assets/news-fallback-baseball.jpg',
  './assets/news-fallback-world.jpg',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './fonts/PretendardVariable.woff2',
];

const SCOPE_PATH = new URL(self.registration.scope).pathname;

// v2.3.1 — 앱 셸·데이터는 항상 네트워크에서 최신을 받는다 (HTTP 캐시도 우회).
// 실패(오프라인)할 때만 아래 catch 폴백에서 캐시를 사용한다.
function freshFetch(req) {
  try {
    return fetch(req, { cache: 'no-store' });
  } catch (err) {
    return fetch(req);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        // 설치 시점의 브라우저 HTTP 캐시까지 무시하고 새 파일로 채운다
        cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))
      )
      .then(() => self.skipWaiting()) // 새 버전은 대기하지 않고 바로 활성화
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
            .map((k) => caches.delete(k)) // 구버전 캐시는 활성화 즉시 삭제
        )
      )
      .then(() => self.clients.claim()) // 열려 있는 탭도 새 워커가 바로 제어
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && (data.type === 'SKIP_WAITING' || data === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // v3.1.5 — Cloudflare Worker(teamlook-live-sync) 요청은 SW 캐시를 거치지 않고 네트워크 직행(앱에서 cache: 'no-store')
  if (!url.pathname.startsWith(SCOPE_PATH)) return; // 다른 앱 경로는 건드리지 않는다

  // 캐시 키에는 쿼리(?t=)를 넣지 않는다 — 같은 자산은 한 칸만 차지한다
  const cacheKey = url.origin + url.pathname;

  if (req.mode === 'navigate') {
    event.respondWith(
      freshFetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 실시간 뉴스 JSON: ?t= 쿼리가 붙어도 항상 네트워크에서 최신을 받고,
  // 오프라인일 때만 캐시된 마지막 스냅샷(쿼리 무시)으로 폴백한다.
  if (url.pathname === SCOPE_PATH + LIVE_NEWS_PATH || url.pathname === SCOPE_PATH + LIVE_MATCHES_PATH) {
    event.respondWith(
      freshFetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(cacheKey, copy));
          }
          return res;
        })
        .catch(() => caches.match(cacheKey, { ignoreSearch: true }))
    );
    return;
  }

  // sw.js 자체(업데이트 확인용 ?t= 포함)는 캐시에 남기지 않고 네트워크에서만 읽는다
  if (url.pathname === SCOPE_PATH + 'sw.js') {
    event.respondWith(freshFetch(req).catch(() => caches.match(cacheKey, { ignoreSearch: true })));
    return;
  }

  // 앱 셸(index.html·app.js·styles.css·data_source.js·tracker.js 등)과 데이터: network-first, 실패 시 캐시 폴백
  event.respondWith(
    freshFetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(cacheKey, copy));
        }
        return res;
      })
      .catch(() => caches.match(cacheKey, { ignoreSearch: true }))
  );
});
