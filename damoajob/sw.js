/* 다모아잡 — 홈 화면 앱(service worker)
   HTML·JS·CSS는 네트워크 우선(항상 최신), 이미지·폰트만 캐시 우선.
   새로 배포하면 VERSION을 올려 예전 캐시를 지운다. */
const VERSION = "showroom-20261220i";
const CORE = [
  "./",
  "./index.html",
  "./assets/css/style.css",
  "./assets/css/showroom.css",
  "./assets/js/app.js",
  "./assets/js/products.js",
  "./assets/js/youtube.js",
  "./assets/data/youtube_stats.json",
  "./assets/js/store.js",
  "./assets/js/sns-picks.js",
  "./assets/data/store_stats.json",
  "./icon-192.png",
  "./icon-512.png",
  "./manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(CORE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/api/") !== -1) return;

  const isDoc = req.mode === "navigate";
  const isCode = /\.(html|js|css|json|webmanifest)$/.test(url.pathname) || isDoc;

  if (isCode) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
