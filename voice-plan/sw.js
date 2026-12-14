/*! 보이스플랜 VoicePlan — 서비스 워커 (바탕화면 앱 설치 · 오프라인 열기)
    · 앱을 이루는 파일만 미리 담아 둡니다.
    · 새 버전을 올리면 CACHE_NAME을 바꾸고, 활성화될 때 옛 캐시를 자동으로 지웁니다.
    · 평소에는 네트워크를 먼저 보므로(네트워크 우선) 고친 내용이 바로 반영되고,
      인터넷이 끊겼을 때만 담아 둔 파일로 엽니다. */
var CACHE_NAME = 'voiceplan-20261214p';

var ASSETS = [
  './',
  './index.html',
  './styles.css',
  './parser.js',
  './exporter.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // HTTP 캐시에 남은 옛 파일이 아니라 서버의 지금 파일을 담는다
      return cache.addAll(ASSETS.map(function (url) {
        return new Request(url, { cache: 'reload' });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        // voiceplan- 으로 시작하는 옛 버전 캐시만 지운다(다른 사이트 캐시는 건드리지 않음)
        if (key.indexOf('voiceplan-') === 0 && key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  // 구글 캘린더·OpenAI 같은 바깥 주소는 서비스 워커가 가로채지 않는다
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          if (req.mode === 'navigate') {
            return cache.match('./index.html', { ignoreSearch: true }).then(function (page) {
              return page || offlinePage();
            });
          }
          return offlinePage();
        });
      });
    })
  );
});

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><title>보이스플랜</title>' +
    '<body style="font-family:system-ui,sans-serif;background:#F2F4F7;color:#0F172A;padding:40px 22px;text-align:center">' +
    '<p style="font-size:15px;font-weight:800;letter-spacing:-.02em">인터넷이 잠깐 끊겼습니다</p>' +
    '<p style="font-size:12.5px;color:#64748B;line-height:1.6;margin-top:8px">연결을 확인한 뒤 다시 열어 주세요. ' +
    '저장된 일정은 이 기기에 그대로 있습니다.</p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}
