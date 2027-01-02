// TEAMLOOK SPORTS — 서비스 워커 (스코프 /teamlook/ 전용)
// 다른 앱(GitHub Pages 루트 및 하위 앱들) 캐시와 섞이지 않도록
// 자기 스코프 안의 GET 요청만 다룬다. 네트워크 우선 + 오프라인 폴백 캐시.
// v3.2.7 — Web Push 수신(push) → 시스템 알림 표시, 알림 탭(notificationclick) → 열린 탭 포커스 + 해당 경기로 이동
// v3.2.8 — 자동 업데이트 보강: HTML·app.js·styles.css·manifest·version.json 은 HTTP 캐시까지 무시하는 네트워크 우선
//          (fetch(req, { cache: 'no-store' }) → 실패 시에만 캐시 폴백) · install skipWaiting · activate 구버전 캐시 즉시 삭제 + clients.claim
// v3.3.3 — 기본 포그라운드 알림음 「골 팡파르」 sounds/goal-fanfare.mp3 프리캐시 추가 (오프라인에서도 mp3 재생)
// v3.3.4 — KBL·NBA(ESPN)·WKBL·KOVO 공식 상세 + 경기장 한글명 + 배구 상세 화면 (캐시 버전 갱신)
// v3.3.5 — 뒤로가기 스크롤 복원 버그 수정 (캐시 버전 갱신)
// v3.3.6 — 회원용 예정 경기 초간결 프리뷰 카드 (캐시 버전 갱신)
// v3.3.7 — 경기별 문자 중계 카드 복원 (캐시 버전 갱신)
// v3.3.8 — 해외 5대 축구 실시간 한글 문자 중계 + 허용 리그(Allowlist) 필터 + 해외 경기장 한글화 (캐시 버전 갱신)
// v3.3.10 — KBL·WKBL·KOVO 공식 엠블럼 + NBA 경기장 한글명 (캐시 버전 갱신 · 15초/30초 실시간 유지)
// v3.3.11 — 인앱 알림음·캡슐 팝업은 종 켠 경기만(푸시 라우팅도 matchIds/allLive 스위치 기준 그대로) (캐시 버전 갱신)
// v3.3.13 — 0원 경로 D+1~D+2 예정 수집 (캐시 버전 갱신)
// v3.3.18 — 축구 라인업(ESPN rosters) · 종료 경기 라인업 · 퇴장 시각 · 홈 최상단 관심 경기 고정 (캐시 버전 갱신)
// v3.3.19 — 축구 라인업 양쪽 대칭 2열(홈 | 원정) 개편 (캐시 버전 갱신)
// v3.3.20 — 순위표 진입 시 항상 '기본' 보기 고정 (캐시 버전 갱신)
// v3.3.21 — 축구 라인업 전술판 피치(시안 A/B · [피치|대칭 표]) (캐시 버전 갱신)
// v3.3.30 — 일정·상세 빈 날짜 탭 제거(예정 경기 ≥1 날짜만 탭 표시 · 오늘·내일·D+2·D+3 동적 · 전체 항상 유지) (캐시 버전 갱신)
// v3.3.31 — 종목별 똑똑한 실시간 알림(농구 쿼터·하프타임·연장 / 배구 세트·5세트 / 축구·하키·야구 골·퇴장·연장 / 퇴장·부상 변수) · 팝업 쿼터·세트 점수 한 줄 (캐시 버전 갱신)
// v3.3.32 — 알림음 「골 팡파르」 설명에서 음표 표기(C5→E5→G5→C6) 제거 · 성우 알림음 3종(열혈 캐스터·차분한 아나운서·유쾌한 아재) MP3 18개 프리캐시 추가 (캐시 버전 갱신)
// v3.3.33 — 잠금화면·백그라운드 푸시 강화: silent: false 명시 · 점수·쿼터·세트·주요 이벤트·경기 종료는 강한 진동 [180, 60, 120] (캐시 버전 갱신)
// v3.3.36 — 확정 라인업 시점 단정 문구 제거(시점 단정 → 데이터 확인 시) (캐시 버전 갱신)
// v3.3.37 — 알림 제목 중복 제거([팀룩 스포츠] 팀룩 스포츠 → 팀룩 스포츠 1회) (캐시 버전 갱신)
// v3.3.38 — 진행 중 5초 폴링 · 배구 카드 세트 스코어 알약 제거 (캐시 버전 갱신)
// v3.3.39 — 성우 알림음 구간별 전용 멘트 36개 추가(농구 q1_end·ht·q3_end·ot / 배구 s1_end~s4_end·s5_start / 하키 p1_end~p3_end · 성우 3종) + 프리캐시 등록 (캐시 버전 갱신)
// v3.3.40 — MY 알림음 설명 1줄 정리 · 알림음 아래 ⓘ 안내문 2개 제거 (캐시 버전 갱신)
// v3.3.41 — 움직이는 경기 중계판(2.5D 코트 + 공·퍽 궤적 애니메이션 · 구간 점수표 고정 열 수정 · 팀 응원 바) (캐시 버전 갱신)
// v3.3.42 — 고화질 2.5D 코트 원화 4종(court-volleyball·basketball·football·hockey.png) 프리캐시 + 궤적 오버레이 · 배구 세트 승수 표시 · 하단 응원 바 제거 (캐시 버전 갱신)
// v3.3.43 — 배구 홈 카드 세트 점(●)을 엠블럼 위에서 팀명 열 위 일반 흐름으로 이동(엠블럼·팀명·순위 겹침 0) (캐시 버전 갱신)
// v3.3.44 — 축구·하키 대형 3D 입체 연출 6종 + Web Audio 효과음 · J리그1·호주 A-리그·잉글랜드 챔피언십 · 농구·배구 점수표 총점 (캐시 버전 갱신)
// v3.3.45 — 축구 PENALTY(골대 정면) · 배구 SERVICE ACE · 농구 3-POINTER 장면형 3D + 효과음 · ESPN 축구 전반/후반 점수표 폴백 (캐시 버전 갱신)
// v3.3.29 — 예정 경기 `경기 정보` 탭 승인 시안 구현(전 종목 · 사실 데이터 카드 6장 + 출처 1줄) (캐시 버전 갱신)
// v3.3.27 — 종료 결과 탭 빈 화면 복구(축구 득점·카드 타임라인 · team_stats 최종 통계 · 득점자·도움 · NHL 주요 기록 · 배구 leaders 값 · 문자 중계 원문 없음) · 하키 아이콘 스틱+퍽 (캐시 버전 갱신)
// v3.3.46 — 축구 중계판 카드 배지 좌(홈)·우(원정) 분리 (캐시 버전 갱신)
// v3.3.47 — 경기 첫 진입 시 가짜 GOAL 배지·입장 연출 제거(기준선만 기록) (캐시 버전 갱신)
// v3.3.48 — 축구 점유율·하키 유효슈팅 중계판 실시간 영역 오버레이(줄다리기 화살표·하단 알약) (캐시 버전 갱신)
// v3.3.49 — 경기 중 부상·부상 교체 시각을 부상자·결장 카드에 자동 연동(문자 중계 원문 · 전 종목) (캐시 버전 갱신)
// v3.3.50 — 경기 중 부상 배지 구분: 부상 교체(빨강) / 부상 발생(주황) (전 종목) (캐시 버전 갱신)
// v3.3.52 — 간단 보기 시간·점수 정중앙 정렬 + 상세 ON/OFF 필 토글 스위치 (캐시 버전 갱신)
// v3.3.55 — Google Play 안전 프리뷰 초안(시드니 vs 브리즈번 1경기 전용) · 이 경기 선수명 표시 정규화 (캐시 버전 갱신)
// v3.3.56 — 시드니 프리뷰: 날씨 변수 · 감독 성향 매치업 · 종합 승부 포인트 교체(1경기 전용) (캐시 버전 갱신)
// v3.3.57 — 로딩 0초 체감: 상세 세션 캐시 즉시 표시 + 백그라운드 SWR · 홈 유휴 프리페치 (캐시 버전 갱신)
const CACHE_VERSION = 'teamlook-app-v3.3.57';
const VERSION_PATH = 'version.json';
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
  './version.json',
  './data/live_news.json',
  './data/live_matches.json',
  './data/agency_info.json',
  './assets/stadium-bg.jpg',
  './assets/court-volleyball.png',
  './assets/court-basketball.png',
  './assets/court-football.png',
  './assets/court-hockey.png',
  './assets/news-fallback-football.jpg',
  './assets/news-fallback-basketball.jpg',
  './assets/news-fallback-volleyball.jpg',
  './assets/news-fallback-baseball.jpg',
  './assets/news-fallback-world.jpg',
  './icons/icon.svg',
  './icons/badge-96.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './fonts/PretendardVariable.woff2',
  './sounds/goal-fanfare.mp3',
  './sounds/caster_goal.mp3',
  './sounds/caster_period.mp3',
  './sounds/caster_set.mp3',
  './sounds/caster_event.mp3',
  './sounds/caster_start.mp3',
  './sounds/caster_finish.mp3',
  './sounds/caster_q1_end.mp3',
  './sounds/caster_ht.mp3',
  './sounds/caster_q3_end.mp3',
  './sounds/caster_ot.mp3',
  './sounds/caster_s1_end.mp3',
  './sounds/caster_s2_end.mp3',
  './sounds/caster_s3_end.mp3',
  './sounds/caster_s4_end.mp3',
  './sounds/caster_s5_start.mp3',
  './sounds/caster_p1_end.mp3',
  './sounds/caster_p2_end.mp3',
  './sounds/caster_p3_end.mp3',
  './sounds/announcer_goal.mp3',
  './sounds/announcer_period.mp3',
  './sounds/announcer_set.mp3',
  './sounds/announcer_event.mp3',
  './sounds/announcer_start.mp3',
  './sounds/announcer_finish.mp3',
  './sounds/announcer_q1_end.mp3',
  './sounds/announcer_ht.mp3',
  './sounds/announcer_q3_end.mp3',
  './sounds/announcer_ot.mp3',
  './sounds/announcer_s1_end.mp3',
  './sounds/announcer_s2_end.mp3',
  './sounds/announcer_s3_end.mp3',
  './sounds/announcer_s4_end.mp3',
  './sounds/announcer_s5_start.mp3',
  './sounds/announcer_p1_end.mp3',
  './sounds/announcer_p2_end.mp3',
  './sounds/announcer_p3_end.mp3',
  './sounds/uncle_goal.mp3',
  './sounds/uncle_period.mp3',
  './sounds/uncle_set.mp3',
  './sounds/uncle_event.mp3',
  './sounds/uncle_start.mp3',
  './sounds/uncle_finish.mp3',
  './sounds/uncle_q1_end.mp3',
  './sounds/uncle_ht.mp3',
  './sounds/uncle_q3_end.mp3',
  './sounds/uncle_ot.mp3',
  './sounds/uncle_s1_end.mp3',
  './sounds/uncle_s2_end.mp3',
  './sounds/uncle_s3_end.mp3',
  './sounds/uncle_s4_end.mp3',
  './sounds/uncle_s5_start.mp3',
  './sounds/uncle_p1_end.mp3',
  './sounds/uncle_p2_end.mp3',
  './sounds/uncle_p3_end.mp3',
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
    return;
  }
  // v3.2.8 — 앱이 현재 활성 워커의 캐시 버전을 직접 물어볼 수 있게 한다(진단·QA용)
  if (data && data.type === 'GET_VERSION' && event.source) {
    try { event.source.postMessage({ type: 'VERSION', version: CACHE_VERSION }); } catch (err) { /* ignore */ }
  }
});

// v3.2.7 — 백그라운드 Web Push 수신 → 시스템 알림(잠금화면·알림창)
//   payload JSON: { title, body, tag, url, matchId, type }
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (err) {
    try { data = { title: '팀룩 스포츠', body: event.data ? event.data.text() : '' }; } catch (e2) { data = {}; }
  }
  if (!data || typeof data !== 'object') data = {};
  // v3.3.37 — 제목 중복 제거: Worker 가 보낸 `팀룩 스포츠`(또는 `[팀룩 스포츠] …`)를 그대로 쓰고 브랜드명을 두 번 붙이지 않는다
  //   (예: 팀룩 스포츠 · [팀룩 스포츠] 경기시작 30분전)
  const rawTitle = String(data.title || '').trim().replace(/^\[팀룩 스포츠\]\s*/, '');
  const title = !rawTitle || rawTitle === '팀룩 스포츠' ? '팀룩 스포츠' : `[팀룩 스포츠] ${rawTitle}`;
  const body = String(data.body || '');
  const scope = self.registration.scope;
  const icon = new URL('./icons/icon-192.png', scope).href;
  // v3.2.9 — 안드로이드 상태바(시계 옆) 전용 단색 흰색+투명 96×96 배지 (컬러 아이콘을 badge 로 쓰면 흰 네모로 깨진다)
  const badge = new URL('./icons/badge-96.png', scope).href;
  const options = {
    body,
    icon,
    badge,
    tag: String(data.tag || 'teamlook-match'),
    renotify: true,
    silent: false, // v3.3.33 — 잠금화면·백그라운드에서도 소리·진동 알림이 조용히 억제되지 않게 명시
    // v3.3.33 — 기존 score 만 강한 진동 → quarter(농구 쿼터·하프타임) · set(배구 세트) · major(연장·퇴장·부상) · finish(경기 종료)까지 확대
    vibrate: ['score', 'quarter', 'set', 'major', 'finish'].includes(data.type) ? [180, 60, 120] : [120],
    data: { url: String(data.url || './#/home'), matchId: String(data.matchId || ''), type: String(data.type || '') },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// v3.2.7 — 알림 탭: 열린 탭이 있으면 포커스 + 해당 경기로 이동, 없으면 새 창 열기
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const target = String(d.url || './#/home');
  const scope = self.registration.scope;
  const absUrl = new URL(target, scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url && c.url.indexOf(scope) === 0 && 'focus' in c) {
          try { c.postMessage({ type: 'TEAMLOOK_NAVIGATE', url: target, matchId: d.matchId || '' }); } catch (err) { /* ignore */ }
          return c.focus();
        }
      }
      return self.clients.openWindow(absUrl);
    })
  );
});

// v3.2.8 — 자동 업데이트 대상: HTML · app.js · styles.css · manifest · version.json
//   이 요청들은 항상 fetch(req, { cache: 'no-store' }) 로 네트워크에서 받고, 실패(오프라인)할 때만 캐시로 폴백한다.
const NO_STORE_PATHS = [
  '',
  'index.html',
  'app.js',
  'styles.css',
  'manifest.webmanifest',
  VERSION_PATH,
].map((p) => SCOPE_PATH + p);
function isNoStoreAsset(pathname) {
  return NO_STORE_PATHS.indexOf(pathname) !== -1;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // v3.1.5 — Cloudflare Worker(teamlook-live-sync) 요청은 SW 캐시를 거치지 않고 네트워크 직행(앱에서 cache: 'no-store')
  if (!url.pathname.startsWith(SCOPE_PATH)) return; // 다른 앱 경로는 건드리지 않는다

  // 캐시 키에는 쿼리(?t= · ?v=)를 넣지 않는다 — 같은 자산은 한 칸만 차지한다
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

  // v3.2.8 — 앱 셸(HTML · app.js · styles.css · manifest · version.json)은 HTTP 캐시까지 무시하는 네트워크 우선.
  //   실패(오프라인)할 때만 캐시 폴백. 버전 쿼리(?v=3.3.0)가 붙어도 캐시 키는 경로만으로 맞춘다.
  if (isNoStoreAsset(url.pathname)) {
    event.respondWith(
      freshFetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(cacheKey, copy));
          }
          return res;
        })
        .catch(() => caches.match(cacheKey, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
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
