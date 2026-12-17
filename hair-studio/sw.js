/* 밤순이 샵 v3.5 · 서비스워커 (오프라인 셸 + 빠른 재방문)
   · HTML/JS/CSS 는 네트워크 우선(새 버전이 바로 반영), 실패하면 캐시
   · 이미지·폰트·vendor 는 캐시 우선
   · 예약 API(damoajob) 등 다른 출처는 절대 가로채지 않는다 */
const VER = 'bamsoon-v3.4c.0';
const SHELL = [
  './', 'index.html',
  'styles.css?v=3.4c', 'data.js?v=3.4c', 'app.js?v=3.4c', 'salon.js?v=3.4c', 'track.js?v=2.9a',
  'manifest.json?v=3.4c', 'icon-192.png', 'icon-512.png'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(VER).then((c) => Promise.all(
    SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))
  )));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VER).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function isStatic(url) {
  return /\.(?:css|js|png|jpe?g|webp|svg|woff2?|ttf|otf|json)(?:$|\?)/i.test(url.pathname);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            /* API·CDN 은 그대로 통과 */
  if (url.pathname.endsWith('/sw.js')) return;

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(VER);
        c.put('index.html', fresh.clone()).catch(() => {});
        return fresh;
      } catch (err) {
        const hit = (await caches.match('index.html')) || (await caches.match('./'));
        return hit || new Response('오프라인입니다. 연결 후 다시 열어 주세요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  if (isStatic(url)) {
    e.respondWith((async () => {
      const c = await caches.open(VER);
      const hit = await c.match(req, { ignoreSearch: false });
      const net = fetch(req).then((r) => { if (r && r.ok) c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => null);
      if (hit) { net; return hit; }
      const r = await net;
      return r || new Response('', { status: 504 });
    })());
  }
});
