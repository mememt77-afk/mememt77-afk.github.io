/* 쇼핑룩 v2.2 — 홈 화면 앱(service worker)
   코드(HTML·JS·CSS·webmanifest)는 네트워크 우선(항상 최신), 이미지·아이콘은 캐시 우선.
   새로 배포하면 VERSION을 올려 예전 캐시를 지운다. */
const APP_VERSION = "2.2";
const CACHE_VERSION = "shoplook-v2.2";
const VERSION = CACHE_VERSION;
const CORE = [
  "./",
  "./index.html",
  "./styles.css",
  "./data.js",
  "./engine.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./images/szuk-szc001.jpg",
  "./images/kids-headphones.jpg",
  "./images/kids-school-supplies.jpg",
  "./images/kids-water-play.jpg",
  "./images/kids-summer.jpg",
  "./images/temu-as228.jpg"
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

  const isDoc = req.mode === "navigate";
  const isCode = /\.(html|js|css|webmanifest)$/.test(url.pathname) || isDoc || url.pathname.endsWith("/");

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

  // 이미지·아이콘 등 정적 파일: 캐시 우선, 없으면 네트워크
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      });
    })
  );
});
