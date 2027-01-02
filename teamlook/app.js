// TEAMLOOK SPORTS — 앱 코어 (해시 라우팅 · 상태(localStorage) · 전체 메뉴 인터랙션)
import {
  SPORTS, SPORT_NAME, TEAMS, LEAGUES_META, LEAGUE_NAME, STANDINGS, STANDINGS_ORDER,
  STANDINGS_SPORTS, STANDINGS_TAB_ORDER, STANDINGS_TAB_META, STANDING_ZONES, STANDING_BASIC_COLS, STANDING_BASIC_EXTRA, ROSTERS,
  buildMatches, buildNews, buildHighlights, NOTICES, POLICY_TERMS, POLICY_PRIVACY,
  USE_REAL_LOGOS, TEAM_LOGOS, KOREAN_EXTRA,
} from './data_source.js?v=3.3.64';
import {
  EVENT, normalizeApiEvent, EventDeduplicator, applyGoalToScore, filterChatMessage,
  sportCommentary, sportTimeline, sportNotice, sportTicker, eventLabel, isScoringEvent, basketballClock, minuteLabel,
} from './relay_engine.js?v=3.3.3';
import { createTracker, TRACKER_SPORT_LABEL } from './tracker.js?v=3.3.3';
import { LiveSyncQueue, SYNC_RULES, SYNC_VERSION } from './sync_queue.js?v=3.3.3';
import { LIVE_MATCHES_URL, LIVE_MATCHES_FALLBACK_URL, liveDetailUrl, LIVE_DETAIL_INDEX_URL, LIVE_ARCHIVES_INDEX_URL, liveArchiveUrl, parseArchiveIndex, parseDetailIndex, parseMatchDetail, parseLiveMatchesPayload, buildAppMatch, realTeamStyle, koVenue, koCountryName, koStateName, LIVE_PUSH_PUBLIC_KEY_URL, LIVE_PUSH_SUBSCRIBE_URL, LIVE_PUSH_UNSUBSCRIBE_URL, LIVE_PUSH_TEST_URL, LIVE_PUSH_PUBLIC_KEY_FALLBACK, LIVE_CASTS_URL, normalizeLastCast, isHalftimeClockText, normalizeCards } from './live_data.js?v=3.3.64';
import { teamKo } from './team_ko.js?v=3.3.38';
import {
  V3_VERSION, v3Hash, spamCheck,
  LEAGUE_CHIPS, chipLeague,
  buildFans, fanByName, fanById, fanForUser, recentRecord, recentRecordText, buildClubs, buildPredictions, buildFanHistory,
  buildTopFanPicks,
  outcomeOfScore, gradePick, pickLabel, buildAnalysis,
  flowOptionsOf, flowTagOf,
} from './v3_data.js?v=3.3.3';

// -----------------------------------------------------------------------------
// 0. 상수 & 데이터
// -----------------------------------------------------------------------------
// v3.3.25 — 옛 `라인업` 탭 자리 → `프리뷰`(준비 중) 탭 · 경기 정보 탭 안에 스페셜 · 예상/확정 라인업 전술판(피치·코트·다이아몬드) + 대칭 표 통합 · NBA 로고 보정(500-dark)
// v3.3.24 — 경기 정보 통합 카드: 경기장 · 날씨 · 부상자(결장) 3장 → 1장 `경기 환경 · 결장` (전 종목 · 세로 공간 절약 · 정보 손실 0)
// v3.3.15 — 실시간 문자 중계 선수명·영문 전체 한글화(사전 + 음차 규칙) · 홈 진행 중 스코어보드 카드에 최신 한글 중계 1줄(실시간 해설 티커) · v3.3.14 관심 경기 30분 전 알림·농구·배구 진행 중 카드 유지
// v3.3.12 — 인앱 알림음·상단 캡슐 팝업·백그라운드 푸시는 종(관심 경기 state.subscribedMatches)을 켠 경기만 울린다 · 종 안 붙인 경기는 조용히 점수·시계만 갱신 · 전체 경기 알림(allLive) 예외 완전 제거
// v3.3.31 — 종목별 똑똑한 실시간 알림: 농구는 점수마다 X(쿼터 종료·하프타임·연장 진입만) · 배구는 랠리마다 X(세트 종료·5세트 진입만) · 축구·하키·야구는 골·득점 + 퇴장·연장·하프타임·변수(last_cast) · 팝업에 쿼터·세트 점수 한 줄
// v3.3.30 — 일정·상세 빈 날짜 탭 제거: 예정 경기가 1경기 이상 있는 날짜만 날짜 탭으로 표시(오늘·내일·D+2·D+3 … 동적) · 전체 탭 항상 유지 · 빈 날짜 페이지 0 · 홈 날짜 화살표 빈 기록 날짜 차단
// v3.3.29 — 예정 경기 `경기 정보` 탭 승인 시안 구현(전 종목): 현재 순위·시즌 성적 → 최근 경기 흐름 → 올 시즌 맞대결 → 양 팀 핵심 기록 리더 → 경기 환경·결장 → 예상 라인업(A안) → 출처 1줄 · 100% 사실 데이터(예측·확률 0건) · Worker v2.5.0
// v3.3.28 — 리그 헤더 오른쪽 중복 종목 아이콘 제거 · 접기/펼치기 chevron·맨 위로 화살표 stroke-width 2.6 · 크기 20/18px · 밝은 톤으로 강화
// v3.3.27 — 종료 결과 탭 빈 화면 복구(축구 득점·카드 타임라인 · 최종 통계 team_stats 전부 · 득점자·도움 · NHL 주요 기록 · 배구 leaders 배열 값 · 문자 중계 원문 없음) · 하키 아이콘 스틱 하나+퍽
// v3.3.26 — NHL 아이스하키 추가(허용 리그 NHL 만 · 하키 링크 6 vs 6 라인업) · 스페셜 하키 기록 · 대칭 표 '출전' 제거 · 중계/결과 탭 '경기 첫 기록' 제거
// v3.3.33 — 잠금화면·백그라운드 알림 강화: Worker Push Urgency high 확대(쿼터·세트·주요·시작·종료) + SW 진동·무음 해제
// v3.3.34 — 화면에서 데이터 출처 문구 전부 제거(뉴스 메뉴만 유지): (무료 … 원문 기준) · 데이터 출처 1줄 · ESPN 공개 API/원문 안내 · 부상자 출처 · PITCH/COURT 안내 무료·원문 문구 · 홈 하단 출처 문구
// v3.3.35 — 예정 경기 '경기 정보' 하단에 자동 갱신 주기 안내 1줄(1시간마다 자동 갱신 · 예측·배당 미포함)
// v3.3.36 — 확정 라인업 시점 단정 문구 제거(시점 단정 → 데이터 확인 시 공개 · 전 종목) · 예정 경기 최근 경기 흐름 5→10경기(전 종목 · 실제 N경기 표기 · Worker v2.6.3)
// v3.3.37 — 실시간 팝업 본문 정리(Worker v2.6.4 와 같은 규칙): 구간 종료는 방금 끝난 그 구간 점수 1개만 · 경기 종료는 최종 점수 + 누구 승(축구 무승부)만 · 앞선 쿼터·세트 나열 제거
// v3.3.38 — Workers Paid 초실시간: 진행 중 경기 폴링 10초→5초(비진행·백그라운드 유지) · 홈 배구 진행 카드의 회색 '세트 N : M' 알약 제거(큰 숫자=현재 세트 점수 · 배지=현재 세트 번호 · 상세·종료 카드 세트 표시 유지) · Worker v2.7.0
// v3.3.38 — 화면 복귀 즉시 새로고침(visibilitychange·pageshow·focus · 1초 throttle): 5초 타이머를 기다리지 않고 live_matches.json(cache:no-store)과 열린 경기 상세를 바로 재조회 · 늦게 도착한 옛 응답은 요청 순서 가드로 폐기 · 진행 중 상세 TTL 60→10초
// v3.3.50 — 경기 중 부상 배지 구분: 교체 아웃까지 됐으면 '부상 교체'(빨강), 부상만 났으면 '부상 발생'(주황) (전 종목)
// v3.3.52 — 간단 보기 시간·점수 카드 정중앙 정렬 + '상세 ON/OFF' 필 토글 스위치
// v3.3.55 — Google Play 안전 프리뷰 초안(시드니 FC vs 브리즈번 로어 1경기 전용) · 이 경기 선수명 표시 정규화
// v3.3.56 — 시드니 프리뷰: 승부 포인트·하단 요약을 날씨 변수 · 감독 매치업 · 종합 승부 포인트 버전으로 교체(1경기 전용)
// v3.3.59 — 54개 감사 일괄 수정(버그 14건 + V리그 중복 + UX 개선) · 성우(음성) 알림음 제거 후 벨소리 6종(더블 벨·크리스탈 차임 추가) · 프리뷰 예상 점수 구간 단어(80점대 초/중/후 · 1~2골)
// v3.3.60 — 종료 경기 '프리뷰 결과 확인' 카드: 라벨 '실제'→'결과' · 항목명(78px)·프리뷰/결과(38px)·상태 배지(56px) 고정 그리드 정렬 · 프리뷰 '핵심 팩트'→'체크 포인트' 및 'N가지' 카운트 제거 · 프리뷰 히어로 제목 '팀룩 V2 자체 분석 엔진' · 오른쪽 'V2 엔진'
// v3.3.58 — `프리뷰` 탭 전 종목 자동 연동: agency_info.json 의 preview(V2 실제 분석 데이터) — 축구·농구·배구·하키 · 총득점/총점/세트 수 확률 분포 3줄 막대(모든 막대 ≤ 69%) · 진행 중 WKBL 도 /detail(실시간 라인업) 수신 복구
// v3.3.61 — 아이스하키(NHL) 프리뷰 `.5` 기준 총득점 3줄 막대(5.5/6.5/7.5골 이하) · 종료 경기 프리뷰 결과 확인 `득점 흐름` 이 `.5골 이하` 라벨도 기준선으로 읽게 수정
// v3.3.62 — 프리뷰 총득점 확률 분포를 실제 CDF로(축구·하키 푸아송 · 농구 정규분포 · 배구 세트 분포 기반) → 기준선의 실제 확률이 50% 이상인 쪽으로 `.5골/점 이하|이상` 자동 전환 · 프리뷰 결과 확인 `득점 흐름` 이 `이상` 라벨도 방향으로 읽음 · 감독 카드 '감독 매치업'(실측 포메이션·경기당 득실·최근 전적, 출처 문구 0)
// v3.3.57 — 화면 진입 로딩 0초 체감: sessionStorage 상세 캐시로 즉시 표시(0ms) + 백그라운드 SWR(값 바뀐 경우에만 재렌더) · 홈 유휴 프리페치(라이브+예정 상위 최대 8개 · 동시 3개)
// v3.3.63 — 홈 카드(상세 ON) 전 종목 `국내/해외` 참고 배당 고정 그리드(축구 4열 승·무·패 · 그 외 3열 홈·원정) · 프리뷰 탭 `참고 배당` 카드(승무패·핸디캡·언오버 국내/해외+기준선) · 직전 대비 변동 화살표(▲ 초록 / ▼ 빨강 · 실제 변동 있을 때만)
// v3.3.64 — 홈 카드(상세 ON) 3컬럼(좌 팀 | 중앙 점수·배당표 | 우 팀) · 점수 바로 아래 국내/해외 2행 콤팩트 박스 배당표(1px 테두리·칸선 · 승·무·패 헤더 행 제거 · 화살표 칸 왼쪽 · 없음 '—') · 진행 중 점수는 [홈점수][LIVE 배지][원정점수] 한 줄 · 카드 높이 20~35% 축소
const APP_VERSION = '3.3.64';
// v3.0.2 — 알림 2종 분리: 경기 푸시(알림함 저장 0건) vs 팬 · 활동 알림(최근 20건 · 본인 설정)
const FAN_NOTIF_KINDS = ['fanPred', 'myGrade', 'newFan'];
const FAN_NOTIF_PREF_DEFAULT = { fanPred: true, myGrade: true, newFan: true };
const FAN_NOTIF_PREF_LABEL = { fanPred: '팬가입한 회원의 새 예상', myGrade: '내 예상 적중·채점 결과', newFan: '새 팬 생김' };
const FAN_NOTIF_MAX = 20;
// v3.0.2 — 내 프로필 사진·아이콘 (MY 네임카드 · 응원톡 · 승부 예상 내 카드 · 랭킹 내 순위 바 공통)
const AVATAR_ICONS = [
  { id: 'sport-football', label: '축구' },
  { id: 'sport-basketball', label: '농구' },
  { id: 'sport-volleyball', label: '배구' },
  { id: 'sport-baseball', label: '야구' },
  { id: 'sport-hockey', label: '하키' },
  { id: 'trophy', label: '트로피' },
  { id: 'bolt', label: '번개' },
  { id: 'star', label: '별' },
  { id: 'crown', label: '왕관' },
  { id: 'heart', label: '하트' },
  { id: 'live', label: '라이브' },
];
const AVATAR_COLORS = ['#1B3B6F', '#C8102E', '#0B7A4B', '#B7791F', '#5B4B8A', '#1E5AA8', '#0F7B8A', '#B23A48'];
const AVATAR_PHOTO_MAX = 30000;
const STORAGE_KEY = 'teamlook.app.v1';
const SEED_RESET_VERSION = '3.2.1'; // v3.2.1 — 구버전 테스트/시드 회원 흔적 1회 정리 버전
const NOW0 = new Date();
const MATCHES = buildMatches(NOW0);
// 뉴스·하이라이트는 실시간 JSON(./data/live_news.json)으로 교체된다. 실패·오프라인 시 아래 모의 데이터로 조용히 폴백.
let NEWS = buildNews(NOW0);
let HIGHLIGHTS = buildHighlights();
const LIVE_NEWS = {
  url: './data/live_news.json',
  loaded: false,
  updatedAt: null,
  counts: null,
  error: false,
  bucketMs: 10 * 60 * 1000,
  fetches: 0,
  lastFetchT: 0,
};
// 뉴스 탭 5개 종목 카테고리 (마지막 해외 포함)
const NEWS_CATS = [
  { id: 'football', name: '축구', sub: 'K리그' },
  { id: 'basketball', name: '농구', sub: 'KBL / WKBL' },
  { id: 'volleyball', name: '배구', sub: 'V리그' },
  { id: 'baseball', name: '야구', sub: 'KBO' },
  { id: 'world', name: '해외', sub: 'EPL / NBA / MLB / 해외파' },
];
const SPORT_NAME_EXT = { football: '축구', basketball: '농구', volleyball: '배구', baseball: '야구', hockey: '하키', world: '해외' };
// v3.1.0 — API-Sports 실데이터(./data/live_matches.json). 실패·오프라인·빈 결과면 기존 샘플 데이터로 안전 폴백.
const LIVE_MATCHES = {
  url: LIVE_MATCHES_URL, // v3.1.5 — Cloudflare Worker 우선
  fallbackUrl: LIVE_MATCHES_FALLBACK_URL, // v3.1.5 — Worker 실패 시에만 GitHub Pages 스냅샷
  castsUrl: LIVE_CASTS_URL, // v3.3.16 — 진행 중 카드 실시간 해설 티커(최신 한글 문자 중계 1줄)
  casts: {}, // id → lastCast (최근 /casts.json 결과)
  cards: {}, // v3.3.17 — id → {home:{y,r},away:{y,r}} 축구 경고·퇴장 딱지(/casts.json · ESPN 공식 집계)
  castsT: 0,
  sourceUsed: '',
  loaded: false,
  error: false,
  state: 'idle',
  updatedAt: null,
  updatedLabel: '',
  dateKst: '',
  counts: null,
  matches: [],
  // v3.2.0 — 농구 최근 경기 결과·쿼터 점수 캐시(스케줄) — 예정 경기 AI 경기 프리뷰 근거
  sportpro: null,
  // v3.3.0 — 공식 /standings 순위표 · SportsAPI Pro 축구 프리뷰(예정 경기 10항목 근거)
  standings: null,
  previews: null,
  // v3.3.1 — 에이전시 v2 무과금 공개 경기 정보(최근 5경기·상대전적·리그 순위·휴식일·뉴스 헤드라인·예상 라인업)
  agency: null,
  fetches: 0,
  lastFetchT: 0,
  bucketMs: 5 * 60 * 1000,
  // v3.3.38 — 응답 순서 가드: 늦게 도착한 옛 live_matches 응답이 새 점수를 덮어쓰지 않게 요청 번호를 매긴다
  reqSeq: 0,
  appliedSeq: 0,
  staleDrops: 0,
};
// v3.2.6 — 날짜별 아카이브(최근 7일 롤링 · Worker /archives.json · /archive/{date}.json) — 어제·지난 날짜 종료 경기 기록
const ARCHIVES = {
  indexUrl: LIVE_ARCHIVES_INDEX_URL,
  dates: [],
  indexUpdatedAt: '',
  indexLoaded: false,
  indexError: false,
  cache: {}, // dateKst → { dateKst, updatedAt, matches:[app match…] } | { missing:true }
  pending: {},
  fetches: 0,
};
let ARCHIVE_MATCHES = []; // 아카이브(지난 날짜) 경기 — 오늘 피드(MATCHES)와 분리 · MATCH_MAP 에만 포함
// v3.1.1 — API-Sports 리그 로고 URL(리그 id → URL). 실데이터 응답의 league_logo 를 그대로 저장한다.
const LEAGUE_LOGOS = {};
// v3.1.6 — 경기 상세(농구 팀 스탯·선수 박스스코어·최다 득점 MVP) — Worker KV `/detail/{matchId}` 를 경기방을 열 때 한 번만 가져온다.
//   · finished 상세는 한 번 받으면 유지 · live 상세는 60초마다 갱신 · 404(상세 없음)는 20초 뒤 재시도
// v3.2.0 — 상세에 firsts(첫 득점·첫 3점·첫 자유투) + scoringLog(득점 흐름) 가 함께 들어온다.
// v3.3.38 — 진행 중 상세 TTL 60→10초(Worker v2.7.0 진행 중 /detail 캐시 10초와 맞춤) · 요청 번호로 늦은 옛 응답 폐기
const MATCH_DETAIL = { cache: {}, pending: {}, reqSeq: {}, appliedSeq: {}, staleDrops: 0, liveTtlMs: 10000, missingTtlMs: 20000 };
// v3.2.0 — 캐시된 경기 상세 목록(Worker KV detail_index.json · 무료 · API 쿼터 0) — 예정 경기 AI 프리뷰가 최근 팀 기록을 찾을 때만 쓴다
const DETAIL_INDEX = { ids: {}, at: 0, pending: null, ttlMs: 5 * 60 * 1000 };

function ensureDetailIndex() {
  if (DETAIL_INDEX.at && Date.now() - DETAIL_INDEX.at < DETAIL_INDEX.ttlMs) return Promise.resolve(DETAIL_INDEX.ids);
  if (DETAIL_INDEX.pending) return DETAIL_INDEX.pending;
  DETAIL_INDEX.pending = fetch(LIVE_DETAIL_INDEX_URL, { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const ids = data ? parseDetailIndex(data) : null;
      if (ids) {
        DETAIL_INDEX.ids = ids;
        DETAIL_INDEX.at = Date.now();
      }
      const route = ui.route || parseRoute();
      if (route.name === 'match') {
        const top = viewEl.scrollTop;
        render();
        viewEl.scrollTop = top;
      }
      return DETAIL_INDEX.ids;
    })
    .catch(() => DETAIL_INDEX.ids)
    .finally(() => { DETAIL_INDEX.pending = null; });
  return DETAIL_INDEX.pending;
}

function detailOf(matchId) {
  const e = MATCH_DETAIL.cache[matchId];
  return e && e.data ? e.data : null;
}

function detailStateOf(matchId) {
  const e = MATCH_DETAIL.cache[matchId];
  if (!e) return 'idle';
  return e.data ? 'ready' : 'missing';
}

// v3.3.57 — 화면 진입 로딩 0초 체감 (0원 · Worker /detail 공개 데이터만 사용)
//   ① 한 번 받은 상세를 세션(sessionStorage)에도 남겨, 다시 열 때 `불러오는 중…` 없이 0ms 즉시 그리고
//      뒤에서 조용히 재조회(SWR)한 뒤 값이 실제로 바뀐 경우에만 화면을 다시 그린다.
//   ② 홈 목록이 그려지면 유휴 시간에 라이브 + 곧 시작할 상위 경기 최대 8개의 /detail/{id} 를 동시 3개로 미리 받아 둔다.
const DETAIL_SESSION = {
  key: 'teamlook.detailcache.v1',
  maxEntries: 12,                  // 세션에 남기는 최대 경기 수
  maxChars: 1400000,               // 직렬화 문자 수 상한 (sessionStorage 용량 안전)
  liveKeepMs: 3 * 60 * 1000,       // 진행 중 상세 재사용 한도 (지나면 버림 · TTL 지난 것은 백그라운드 재조회)
  upcomingKeepMs: 30 * 60 * 1000,  // 예정 상세 재사용 한도
  timer: 0,
  reads: 0, writes: 0, stored: 0, errors: 0, restored: 0,
};
const DETAIL_PREFETCH = {
  max: 8, liveMax: 5, concurrency: 3, delayMs: 300, freshLiveMs: 60000, retryMs: 60000, minGapMs: 30000,
  timer: 0, pendingTimer: false, running: false, lastAt: 0, runs: 0, fetched: 0, skipped: 0,
  lastTryAt: {},
};
const DETAIL_UPCOMING_TTL_MS = 300000;

// 상세 데이터 서명 — updated_at(서버 재조립 시각)만 바뀌고 내용이 같으면 다시 그리지 않는다
function detailSigOf(d) {
  if (!d || typeof d !== 'object') return '';
  try {
    const o = Object.assign({}, d);
    delete o.updated_at;
    return JSON.stringify(o);
  } catch (err) {
    return '';
  }
}
function detailKeepMsOf(status) {
  if (status === 'finished') return Infinity;
  if (status === 'live') return DETAIL_SESSION.liveKeepMs;
  return DETAIL_SESSION.upcomingKeepMs;
}
function loadDetailSessionCache() {
  try {
    const raw = sessionStorage.getItem(DETAIL_SESSION.key);
    if (!raw) return;
    DETAIL_SESSION.reads += 1;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
    const now = Date.now();
    for (const [id, e] of Object.entries(saved)) {
      try {
        if (!e || typeof e !== 'object' || !e.data || typeof e.data !== 'object') continue;
        if (String(e.data.match_id || '') !== String(id)) continue;
        const fetchedAt = Number(e.fetchedAt) || 0;
        if (!fetchedAt) continue;
        if (now - fetchedAt > detailKeepMsOf(String(e.data.status || ''))) continue;
        if (MATCH_DETAIL.cache[id]) continue;
        const parsed = parseMatchDetail(e.data, id);
        if (!parsed) continue;
        // 저장된 데이터는 받을 때 이미 선수명 정규화(applyMatchPlayerKoFix)를 거친 값 그대로다
        MATCH_DETAIL.cache[id] = { data: parsed, fetchedAt, sig: detailSigOf(parsed), restored: true };
        DETAIL_SESSION.stored += 1;
        DETAIL_SESSION.restored += 1;
      } catch (err) {
        DETAIL_SESSION.errors += 1;
      }
    }
  } catch (err) {
    DETAIL_SESSION.errors += 1;
  }
}
function schedulePersistDetailCache() {
  if (DETAIL_SESSION.timer) return;
  DETAIL_SESSION.timer = setTimeout(() => {
    DETAIL_SESSION.timer = 0;
    writeDetailSessionCache();
  }, 150);
}
function writeDetailSessionCache() {
  try {
    const now = Date.now();
    const items = [];
    for (const [id, e] of Object.entries(MATCH_DETAIL.cache)) {
      if (!e || !e.data || !e.sig) continue;
      if (now - (e.fetchedAt || 0) > detailKeepMsOf(String(e.data.status || ''))) continue;
      items.push([id, e]);
    }
    items.sort((a, b) => (b[1].fetchedAt || 0) - (a[1].fetchedAt || 0));
    const out = {};
    let chars = 2;
    let n = 0;
    for (const [id, e] of items) {
      if (n >= DETAIL_SESSION.maxEntries || chars >= DETAIL_SESSION.maxChars) break;
      let s = '';
      try { s = JSON.stringify({ data: e.data, fetchedAt: e.fetchedAt }); } catch (err) { continue; }
      if (chars + s.length + 1 > DETAIL_SESSION.maxChars && n > 0) continue;
      out[id] = { data: e.data, fetchedAt: e.fetchedAt };
      chars += s.length + 1;
      n += 1;
    }
    if (!n) {
      DETAIL_SESSION.stored = 0;
      try { sessionStorage.removeItem(DETAIL_SESSION.key); } catch (err2) { /* ignore */ }
      return;
    }
    try {
      sessionStorage.setItem(DETAIL_SESSION.key, JSON.stringify(out));
      DETAIL_SESSION.writes += 1;
      DETAIL_SESSION.stored = n;
    } catch (err) {
      // 용량 초과 — 가장 최근 4건만 남기고 한 번 더 시도, 그래도 실패하면 비운다
      DETAIL_SESSION.errors += 1;
      const slim = {};
      Object.keys(out).slice(0, 4).forEach((k) => { slim[k] = out[k]; });
      try {
        sessionStorage.setItem(DETAIL_SESSION.key, JSON.stringify(slim));
        DETAIL_SESSION.writes += 1;
        DETAIL_SESSION.stored = Object.keys(slim).length;
      } catch (err2) {
        DETAIL_SESSION.stored = 0;
        try { sessionStorage.removeItem(DETAIL_SESSION.key); } catch (err3) { /* ignore */ }
      }
    }
  } catch (err) {
    DETAIL_SESSION.errors += 1;
  }
}
loadDetailSessionCache();

function ensureMatchDetail(matchId, opts) {
  // v3.3.4 — 농구(api-bkb-) + 배구(api-vbl- · KOVO 공식 선수·팀 기록) 상세를 받는다
  // v3.3.8 — 해외 5대 축구(api-fbl-) 한글 문자 중계 상세도 같은 Worker /detail/{id} 에서 받는다
  // v3.3.14 — KBL·WKBL·KOVO 공식 id(kbl-·wkbl-·kovo-) · ESPN(espn-bkb-·espn-fbl-…) 상세도 받는다(Worker v2.1.0 0원 실시간 조립)
  // v3.3.38 — opts.force: TTL·대기 중 요청을 무시하고 즉시 다시 받는다(화면 복귀 시 열린 라이브 경기 상세)
  // v3.3.57 — 완료 시점을 알 수 있게 Promise 반환(프리페치 동시 3개 제어) · 캐시가 있으면 그대로 보여 주고 뒤에서만 재조회
  if (!matchId || !/^(?:api-(?:bkb|vbl|fbl)-|kbl-|wkbl-|kovo-|espn-(?:bkb|vbl|bsb|fbl|hky)-)/.test(String(matchId))) return Promise.resolve(false);
  const force = !!(opts && opts.force);
  const prefetch = !!(opts && opts.prefetch);
  const now = Date.now();
  const e = MATCH_DETAIL.cache[matchId];
  if (!force) {
    if (e) {
      // v3.3.21 — 예정 경기 예상 라인업 상세는 5분 캐시(확정 라인업 전환은 최대 5분 안에 반영 · 호출 절약)
      const ttl = e.data && e.data.status === 'upcoming' ? DETAIL_UPCOMING_TTL_MS : MATCH_DETAIL.liveTtlMs;
      if (e.data && (e.data.status === 'finished' || now - e.fetchedAt < ttl)) return Promise.resolve(false);
      if (!e.data && now - e.fetchedAt < MATCH_DETAIL.missingTtlMs) return Promise.resolve(false);
    }
    if (MATCH_DETAIL.pending[matchId]) return Promise.resolve(false);
  }
  const seq = (MATCH_DETAIL.reqSeq[matchId] = (MATCH_DETAIL.reqSeq[matchId] || 0) + 1);
  MATCH_DETAIL.pending[matchId] = seq;
  return fetch(liveDetailUrl(matchId), { cache: 'no-store' })
    .then((res) => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`detail http ${res.status}`);
      return res.json();
    })
    .then((data) => {
      // v3.3.38 — 늦게 도착한 옛 요청이 새 상세를 덮어쓰지 않는다
      if (seq < (MATCH_DETAIL.appliedSeq[matchId] || 0)) { MATCH_DETAIL.staleDrops += 1; return false; }
      MATCH_DETAIL.appliedSeq[matchId] = seq;
      const parsed = data ? parseMatchDetail(data, matchId) : null;
      // v3.3.55 — 시드니 vs 브리즈번(espn-fbl-401892106) 한 경기만: 자동 음역이 어색한 선수명 표시 정규화
      if (parsed) applyMatchPlayerKoFix(matchId, parsed);
      const prev = MATCH_DETAIL.cache[matchId] || null;
      const prevSig = prev && prev.data ? (prev.sig !== undefined ? prev.sig : detailSigOf(prev.data)) : '';
      const nextSig = parsed ? detailSigOf(parsed) : '';
      // v3.3.57 — 값이 하나도 안 바뀌었으면(updated_at 만 새로움) 화면을 다시 그리지 않는다
      const changed = !prev || (!!prev.data) !== (!!parsed) || (parsed && prevSig !== nextSig);
      if (parsed && !changed) {
        prev.fetchedAt = Date.now();
        prev.sig = prevSig || nextSig;
      } else {
        MATCH_DETAIL.cache[matchId] = parsed ? { data: parsed, fetchedAt: Date.now(), sig: nextSig } : { data: null, fetchedAt: Date.now() };
      }
      if (parsed) schedulePersistDetailCache();
      if (changed) {
        const route = ui.route || parseRoute();
        const isCurrent = route.name === 'match' && String(route.id) === String(matchId);
        // v3.3.57 — 홈 유휴 프리페치로 받은 다른 경기 상세는 화면을 건드리지 않는다 (열 때 즉시 표시)
        if (route.name === 'match' && (!prefetch || isCurrent)) {
          // 상세가 도착하면 현재 탭을 유지한 채 다시 그린다 (스크롤 위치 보존 · v3.2.0 예정 경기 AI 프리뷰의 최근 기록 참고 포함)
          const top = viewEl.scrollTop;
          render();
          viewEl.scrollTop = top;
          requestAnimationFrame(() => { viewEl.scrollTop = top; });
        }
      }
      return true;
    })
    .catch(() => {
      if (seq < (MATCH_DETAIL.appliedSeq[matchId] || 0)) { MATCH_DETAIL.staleDrops += 1; return false; }
      MATCH_DETAIL.appliedSeq[matchId] = seq;
      const prev = MATCH_DETAIL.cache[matchId];
      if (prev && prev.data) {
        // v3.3.57 — 백그라운드 재조회 실패 시 이미 보여 주던 상세를 지우지 않는다 (다음 진입·TTL 뒤 재시도)
        prev.failedAt = Date.now();
        return false;
      }
      MATCH_DETAIL.cache[matchId] = { data: null, fetchedAt: Date.now() };
      // v3.3.7 — 상세 요청 실패 시 '불러오는 중…' 상태로 남지 않게 현재 경기 화면을 다시 그린다
      const route = ui.route || parseRoute();
      if (route.name === 'match') {
        const top = viewEl.scrollTop;
        render();
        viewEl.scrollTop = top;
      }
      return false;
    })
    .finally(() => { if (MATCH_DETAIL.pending[matchId] === seq) delete MATCH_DETAIL.pending[matchId]; });
}

// v3.3.8 — 해외 5대 축구(EPL·라리가·분데스리가·세리에A·리그1) 상세 대상
// v3.3.44 — Worker v2.7.2/v2.7.3 의 J리그1(jpn.1) · 호주 A-리그(aus.1) · 잉글랜드 챔피언십(eng.2) 상세도 같은 파이프라인
const FOOTBALL_DETAIL_LEAGUES = new Set(['epl', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'jpn.1', 'aus.1', 'eng.2']);
function requestMatchDetail(m) {
  if (!m || !m.real) return;
  // v3.3.26 — 하키(NHL) 상세도 ESPN 공개 0원 조립(/detail/espn-hky-*)
  if (m.sport === 'basketball' || m.sport === 'volleyball' || m.sport === 'hockey') {
    // v3.3.58 — 진행 중 WKBL 도 Worker /detail(실시간 선발·벤치·해설)을 그대로 받는다 (v3.3.41 생략 블록 제거)
    ensureMatchDetail(m.id);
  } else if (m.sport === 'football' && FOOTBALL_DETAIL_LEAGUES.has(String(m.leagueId))) ensureMatchDetail(m.id);
}
// v3.3.57 — 상세(/detail)를 받아올 수 있는 경기인지 (requestMatchDetail 과 같은 기준 · 홈 유휴 프리페치 공용)
function detailSourceOf(m) {
  if (!m || !m.real) return false;
  if (m.sport === 'basketball' || m.sport === 'volleyball' || m.sport === 'hockey') {
    // v3.3.58 — 진행 중 WKBL 도 상세 대상(홈 유휴 프리페치 포함) — v3.3.41 제외 블록 제거
    return true;
  }
  if (m.sport === 'football' && FOOTBALL_DETAIL_LEAGUES.has(String(m.leagueId))) return true;
  return false;
}
// v3.3.57 — 홈 유휴 프리페치: 라이브 + 곧 시작할 상위 경기 최대 8개를 동시 3개로 미리 받아 캐시에 적재 (0원)
function detailPrefetchCandidates() {
  const live = [];
  const upcoming = [];
  for (const m of MATCHES) {
    if (!detailSourceOf(m)) continue;
    if (m.status === 'live') live.push(m);
    else if (m.status === 'upcoming') upcoming.push(m);
  }
  const byKick = (a, b) => new Date(a.kickoff || 0).getTime() - new Date(b.kickoff || 0).getTime();
  live.sort(byKick);
  upcoming.sort(byKick);
  const livePick = live.slice(0, DETAIL_PREFETCH.liveMax);
  const rest = Math.max(0, DETAIL_PREFETCH.max - livePick.length);
  return livePick.concat(upcoming.slice(0, rest));
}
function detailPrefetchWanted(m, now) {
  if (MATCH_DETAIL.pending[m.id]) return false;
  if (now - (DETAIL_PREFETCH.lastTryAt[m.id] || 0) < DETAIL_PREFETCH.retryMs) return false;
  const e = MATCH_DETAIL.cache[m.id];
  if (e && e.data) {
    // 이미 신선한 캐시는 건너뛴다 (진행 중 60초 · 예정 5분 · 종료 영구)
    const ttl = e.data.status === 'finished' ? Infinity : e.data.status === 'upcoming' ? DETAIL_UPCOMING_TTL_MS : DETAIL_PREFETCH.freshLiveMs;
    if (now - (e.fetchedAt || 0) < ttl) return false;
  } else if (e && !e.data && now - (e.fetchedAt || 0) < MATCH_DETAIL.missingTtlMs) {
    return false;
  }
  return true;
}
function runIdleDetailPrefetch() {
  if (DETAIL_PREFETCH.running) return;
  const route = ui.route || parseRoute();
  if (route.name !== 'home' || ui.sheet) return;
  if (!LIVE_MATCHES.loaded) return;
  const now = Date.now();
  const queue = detailPrefetchCandidates().filter((m) => detailPrefetchWanted(m, now));
  DETAIL_PREFETCH.runs += 1;
  DETAIL_PREFETCH.lastAt = now;
  if (!queue.length) return;
  DETAIL_PREFETCH.running = true;
  let idx = 0;
  const worker = () => {
    if (idx >= queue.length) return Promise.resolve();
    const m = queue[idx++];
    DETAIL_PREFETCH.lastTryAt[m.id] = Date.now();
    return ensureMatchDetail(m.id, { prefetch: true })
      .catch(() => false)
      .then((fetched) => {
        if (fetched) DETAIL_PREFETCH.fetched += 1;
        else DETAIL_PREFETCH.skipped += 1;
        return worker();
      });
  };
  const workers = [];
  for (let i = 0; i < Math.min(DETAIL_PREFETCH.concurrency, queue.length); i++) workers.push(worker());
  Promise.all(workers)
    .catch(() => [])
    .then(() => { DETAIL_PREFETCH.running = false; });
}
function scheduleIdleDetailPrefetch() {
  if (DETAIL_PREFETCH.pendingTimer || DETAIL_PREFETCH.running) return;
  const now = Date.now();
  if (now - DETAIL_PREFETCH.lastAt < DETAIL_PREFETCH.minGapMs) return;
  if (!LIVE_MATCHES.loaded) return;
  DETAIL_PREFETCH.pendingTimer = true;
  const fire = () => {
    DETAIL_PREFETCH.pendingTimer = false;
    DETAIL_PREFETCH.timer = 0;
    try { runIdleDetailPrefetch(); } catch (err) { /* 프리페치 실패는 화면에 영향을 주지 않는다 */ }
  };
  // 홈 렌더 직후 그리기·이미지가 끝난 유휴 시간에 시작 (지원 안 하면 300ms 뒤)
  if (typeof window.requestIdleCallback === 'function') {
    DETAIL_PREFETCH.timer = setTimeout(() => {
      DETAIL_PREFETCH.timer = window.requestIdleCallback(fire, { timeout: 1000 });
    }, DETAIL_PREFETCH.delayMs);
  } else {
    DETAIL_PREFETCH.timer = setTimeout(fire, DETAIL_PREFETCH.delayMs);
  }
}
let MATCH_MAP = Object.fromEntries(MATCHES.map((m) => [m.id, m]));
const TEAM_MATCHES = {};
function rebuildMatchIndex() {
  // v3.2.6 — MATCH_MAP 에는 오늘 경기 + 날짜별 아카이브 경기(상세 화면 진입용)를 함께 넣는다
  MATCH_MAP = Object.fromEntries([...MATCHES, ...ARCHIVE_MATCHES].map((m) => [m.id, m]));
  for (const k of Object.keys(TEAM_MATCHES)) delete TEAM_MATCHES[k];
  for (const m of MATCHES) {
    (TEAM_MATCHES[m.homeId] = TEAM_MATCHES[m.homeId] || []).push(m);
    (TEAM_MATCHES[m.awayId] = TEAM_MATCHES[m.awayId] || []).push(m);
  }
}
rebuildMatchIndex();

// -----------------------------------------------------------------------------
// 1. 유틸
// -----------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function pad2(n) {
  return String(n).padStart(2, '0');
}
function hashStr(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function fmtNum(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? '');
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
function fmtTime(isoStr) {
  const d = new Date(isoStr);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
const WD = ['일', '월', '화', '수', '목', '금', '토'];
function fmtDate(isoStr) {
  const d = new Date(isoStr);
  return `${d.getMonth() + 1}.${pad2(d.getDate())} (${WD[d.getDay()]})`;
}
// v3.3.59 — 순위표 갱신일처럼 연도가 필요한 곳: 2027.01.02 (토)
function fmtDateWithYear(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} (${WD[d.getDay()]})`;
}
function dayDiffOf(isoStr) {
  const d = new Date(isoStr);
  const n = new Date();
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const b = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((a - b) / 86400000);
}
function fmtKickoff(isoStr) {
  const diff = dayDiffOf(isoStr);
  if (diff === 0) return `오늘 ${fmtTime(isoStr)}`;
  if (diff === 1) return `내일 ${fmtTime(isoStr)}`;
  if (diff === -1) return `어제 ${fmtTime(isoStr)}`;
  return `${fmtDate(isoStr)} ${fmtTime(isoStr)}`;
}
// v2.7.0 — 경기 카드 하단용 날짜 라벨 (시간과 중복되지 않게 날짜만 표기)
function fmtDay(isoStr) {
  const diff = dayDiffOf(isoStr);
  if (diff === 0) return '오늘';
  if (diff === 1) return '내일';
  if (diff === -1) return '어제';
  return fmtDate(isoStr);
}
// v2.7.0 — 한국어 조사 '로/으로' 자동 선택 (받침이 있고 ㄹ 받침이 아니면 '으로')
function josaRo(word) {
  const s = String(word || '').trim();
  if (!s) return '로';
  const code = s.charCodeAt(s.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '로';
  const jong = code % 28;
  return jong !== 0 && jong !== 8 ? '으로' : '로';
}
// v2.7.0 — 점수 표기 간격 통일: 모든 종목에서 '홈 : 원정' (콜론 양옆 한 칸)
function scoreMarkup(home, away) {
  return `${home} <span class="score-colon">:</span> ${away}`;
}
function relTime(ts) {
  const diff = Date.now() - ts;
  if (diff < 60000) return '방금 전';
  const min = Math.floor(diff / 60000);
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  return `${Math.floor(h / 24)}일 전`;
}
function newsTime(n) {
  if (n && n.publishedAt) return pubRelTime(n.publishedAt);
  if (Number.isFinite(n && n.minutesAgo)) {
    if (n.minutesAgo < 60) return `${n.minutesAgo}분 전`;
    return `${Math.floor(n.minutesAgo / 60)}시간 전`;
  }
  return '';
}
function sportLabel(sportId) {
  return SPORT_NAME[sportId] || SPORT_NAME_EXT[sportId] || String(sportId || '');
}
function fmtDateTimeShort(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function fmtFullDateTime(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} (${WD[d.getDay()]}) ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
// 발행 상대시각: 방금 전 / N분 전 / N시간 전 / MM.DD HH:mm
function pubRelTime(isoStr) {
  const t = new Date(isoStr).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Date.now() - t;
  if (diff < 60000) return '방금 전';
  const min = Math.floor(diff / 60000);
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  return fmtDateTimeShort(isoStr);
}
function newsSummaryLines(n) {
  if (!n) return [];
  if (Array.isArray(n.summary)) return n.summary.filter((x) => typeof x === 'string' && x.trim());
  if (typeof n.summary === 'string' && n.summary.trim()) return [n.summary.trim()];
  return [];
}
// 실시간 데이터 방어용 필터 — 사행성 단어가 섞인 항목은 화면에 올리지 않는다.
// (소스에 단어를 직접 쓰지 않도록 유니코드 이스케이프로 만든 패턴)
const BANNED_NEWS_RE = new RegExp(
  '\\uD1A0\\uD1A0|\\uBCA0\\uD305|\\uBC30\\uD305|\\uBC30\\uB2F9|\\uD504\\uB85C\\uD1A0|\\uC2B9\\uBD80\\uC2DD|\\uC0AC\\uC124|\\uB3C4\\uBC15|\\uCE74\\uC9C0\\uB178|\\uBC14\\uCE74\\uB77C|\\uBA39\\uD2C0|\\uC591\\uBC29|\\uC5B8\\uC624\\uBC84|\\uBC30\\uD2B8\\uB9E8|\\uD53D\\uC2A4\\uD130|\\uC2B9\\uBB34\\uD328|\\uC801\\uC911\\uB960|\\uC801\\uC911|\\uD575\\uB514|\\uD53D',
  'i'
);
function bannedNewsText(text) {
  return BANNED_NEWS_RE.test(String(text || ''));
}

// -----------------------------------------------------------------------------
// 1-b. 실시간 뉴스·하이라이트 (data/live_news.json → 실패 시 모의 NEWS 폴백)
// -----------------------------------------------------------------------------
function normalizeLiveItem(it) {
  if (!it || typeof it !== 'object') return null;
  const sport = NEWS_CATS.some((c) => c.id === it.sport) ? it.sport : 'football';
  const url = typeof it.url === 'string' ? it.url.trim() : '';
  if (!/^https:\/\//.test(url)) return null; // https 외부 링크만 허용
  const title = String(it.title || '').trim();
  const source = String(it.source || '').trim();
  const publishedAt = String(it.publishedAt || '').trim();
  if (!title || !source) return null; // 출처 없는 항목은 표시하지 않는다
  if (!publishedAt || Number.isNaN(new Date(publishedAt).getTime())) return null;
  if (bannedNewsText(title) || bannedNewsText(source)) return null;
  const id = String(it.id || `${it.type === 'highlight' ? 'hl' : 'news'}-${hashStr(url)}`);
  if (it.type === 'highlight') {
    const thumb = typeof it.thumb === 'string' && /^https:\/\/i\.ytimg\.com\//.test(it.thumb) ? it.thumb : '';
    return {
      id,
      kind: 'highlight',
      live: true,
      sport,
      title,
      source,
      channel: source,
      leagueName: source,
      publishedAt,
      url,
      thumb,
    };
  }
  const summary = typeof it.summary === 'string' && it.summary.trim() && !bannedNewsText(it.summary) ? it.summary.trim() : '';
  const image = typeof it.image === 'string' && /^https:\/\//.test(it.image.trim()) ? it.image.trim() : '';
  return {
    id,
    kind: 'news',
    live: true,
    sport,
    title,
    source,
    publishedAt,
    url,
    image,
    summary: summary ? [summary] : [],
  };
}

// v2.7.0 — 같은 사건을 다룬 다른 언론사 기사(제목 거의 중복)를 한 건으로 묶는다.
//   · 제목에서 대괄호·괄호·기호를 빼고 단어가 2개 이상 겹치면서(3개 이상 · 숫자 포함 · 글자유사도 0.25 이상)
//     같은 종목 안에서 먼저 나온(최신) 기사만 남긴다. 황서웅 재계약·이주영 29점처럼 같은 경기·같은 사건을
//     여러 언론사가 쓴 제목이 한 목록에 반복해서 보이던 문제를 없앤다.
const NEWS_STOP_WORDS = new Set(
  'k리그1 k리그2 kbl wkbl v리그 kbo mlb nba epl 축구 농구 배구 야구 프로농구 여자프로농구 프로야구 경기 시즌 오늘 공식 감독 선수 구단 프로 무대 도전 이번 위해 있는 했다 한다 대한 출신 신인 미드필더 재계약 탈출 연패 승리 패배 제압 동행 결승 득점 활약 폭발 앞세워 잡고 꺾고 잡은 이어 계약 발표 현장 인터뷰 영상 사진 일정 중계 채널 현재 순위 공개 예정 속보 단독 종합'.split(' ')
);
function newsTitleSig(title) {
  const clean = String(title || '')
    .replace(/\[[^\]]*\]|\([^)]*\)|（[^）]*）/g, ' ')
    .replace(/[^\w가-힣]+/g, ' ');
  const toks = new Set();
  for (const w of clean.split(' ')) {
    const t = w.trim().toLowerCase();
    if (t.length >= 2 && !NEWS_STOP_WORDS.has(t)) toks.add(t);
  }
  const flat = clean.replace(/\s+/g, '');
  const grams = new Set();
  for (let i = 0; i < flat.length - 1; i++) grams.add(flat.slice(i, i + 2));
  return { toks, grams };
}
function dedupeNewsList(list) {
  const kept = [];
  const sigs = [];
  for (const it of list) {
    const sig = newsTitleSig(it.title);
    const dup = sigs.some((prev, i) => {
      if (kept[i].sport !== it.sport) return false;
      let shared = 0;
      let hasNum = false;
      for (const t of sig.toks) {
        if (prev.toks.has(t)) {
          shared += 1;
          if (/\d/.test(t)) hasNum = true;
        }
      }
      if (shared < 2) return false;
      if (shared >= 3 || hasNum) return true;
      let inter = 0;
      for (const g of sig.grams) if (prev.grams.has(g)) inter += 1;
      const dice = (2 * inter) / (sig.grams.size + prev.grams.size || 1);
      return dice >= 0.25;
    });
    if (dup) continue;
    kept.push(it);
    sigs.push(sig);
  }
  return kept;
}

function computeLiveCounts() {
  const counts = { news: 0, highlight: 0, total: 0, bySport: {} };
  for (const c of NEWS_CATS) counts.bySport[c.id] = { news: 0, highlight: 0 };
  for (const n of NEWS) {
    counts.news += 1;
    if (counts.bySport[n.sport]) counts.bySport[n.sport].news += 1;
  }
  for (const h of HIGHLIGHTS) {
    counts.highlight += 1;
    if (counts.bySport[h.sport]) counts.bySport[h.sport].highlight += 1;
  }
  counts.total = counts.news + counts.highlight;
  return counts;
}

async function loadLiveNews(force = false) {
  shell.dataset.liveNews = 'loading';
  try {
    // v2.3.1 — 수동 새로고침(force)은 지금 시각을 타임스탬프 쿼리로 붙여 확실히 새로 받는다
    const stamp = force ? Date.now() : Math.floor(Date.now() / LIVE_NEWS.bucketMs);
    LIVE_NEWS.fetches += 1;
    LIVE_NEWS.lastFetchT = stamp;
    const res = await fetch(`${LIVE_NEWS.url}?t=${stamp}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const data = await res.json();
    const raw = Array.isArray(data && data.items) ? data.items : [];
    const news = [];
    const hls = [];
    const seen = new Set();
    for (const it of raw) {
      const n = normalizeLiveItem(it);
      if (!n || seen.has(n.id)) continue;
      seen.add(n.id);
      (n.kind === 'highlight' ? hls : news).push(n);
    }
    const byNewest = (a, b) => new Date(b.publishedAt) - new Date(a.publishedAt);
    news.sort(byNewest);
    hls.sort(byNewest);
    if (!news.length) throw new Error('no live news');
    NEWS = dedupeNewsList(news);
    // v3.3.59 — 같은 경기 하이라이트(예: 일반·30분 하이라이트) 중복 노출 제거
    if (hls.length) HIGHLIGHTS = dedupeNewsList(hls);
    LIVE_NEWS.loaded = true;
    LIVE_NEWS.error = false;
    LIVE_NEWS.updatedAt = data.updatedAt && !Number.isNaN(new Date(data.updatedAt).getTime()) ? data.updatedAt : new Date().toISOString();
    LIVE_NEWS.counts = computeLiveCounts();
    shell.dataset.liveNews = 'live';
    if (!ui.sheet && ui.route && ['home', 'news', 'search'].includes(ui.route.name)) render();
  } catch (err) {
    // 실패·오프라인 → 기존 모의 NEWS로 조용히 폴백
    LIVE_NEWS.loaded = false;
    LIVE_NEWS.error = true;
    LIVE_NEWS.counts = computeLiveCounts();
    shell.dataset.liveNews = 'fallback';
    render();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1-c. v3.1.0 — API-Sports 실데이터(./data/live_matches.json)
//   · 실데이터가 있는 종목은 그 종목의 샘플 경기를 실데이터로 교체(실데이터 최상단)
//   · JSON 없음·오류·오프라인·빈 결과 종목은 기존 샘플 데이터로 안전 폴백 (빈 화면 금지)
// ─────────────────────────────────────────────────────────────────────────────
const KST_DATE_FMT = (() => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch (err) {
    return null;
  }
})();
function kstDateKey(d = new Date()) {
  if (KST_DATE_FMT) return KST_DATE_FMT.format(d);
  const k = new Date(d.getTime() + 9 * 3600000);
  return `${k.getUTCFullYear()}-${pad2(k.getUTCMonth() + 1)}-${pad2(k.getUTCDate())}`;
}
function registerRealTeam(t) {
  if (!t || !t.id) return null;
  if (TEAMS[t.id]) {
    // v3.1.1 — 같은 팀이 나중에 로고 URL과 함께 다시 들어오면 로고를 채운다
    if (t.logo && TEAMS[t.id].logo !== t.logo) TEAMS[t.id].logo = t.logo;
    return TEAMS[t.id];
  }
  const h = hashStr(t.id);
  TEAMS[t.id] = {
    id: t.id,
    sport: t.sport,
    leagueId: t.leagueId,
    name: t.name,
    short: t.short || t.name,
    badge: t.badge || String(t.short || t.name).slice(0, 2),
    logo: t.logo || '',
    color: AVATAR_COLORS[h % AVATAR_COLORS.length],
    color2: '#111827',
    ...realTeamStyle(t.id, hashStr),
  };
  return TEAMS[t.id];
}
function registerRealLeague(lg) {
  if (!lg || !lg.id) return;
  if (!LEAGUE_NAME[lg.id]) LEAGUE_NAME[lg.id] = lg.name;
  if (lg.logo) LEAGUE_LOGOS[lg.id] = lg.logo;
  if (!LEAGUES_META.some((l) => l.id === lg.id)) LEAGUES_META.push({ id: lg.id, sport: lg.sport, name: lg.name });
}
function revertToSampleMatches() {
  const sample = buildMatches(NOW0);
  MATCHES.splice(0, MATCHES.length, ...sample);
  rebuildMatchIndex();
  FEED_ALL_LEAGUES = LEAGUES_META.map((l) => l.id);
  V3_FANS_CACHE = null;
  V3_CLUBS_CACHE = null;
  syncAutoSchedDate();
  for (const id of Object.keys(simStore)) {
    destroySim(id);
    delete simStore[id];
  }
}
function applyLiveMatches(payload) {
  const parsed = parseLiveMatchesPayload(payload);
  if (!parsed) return false;
  // 오래된 스냅샷(그제 이전)은 버린다 — 샘플로 폴백
  if (parsed.dateKst) {
    const today = kstDateKey();
    const y = new Date(Date.now() - 86400000);
    const yesterday = kstDateKey(y);
    if (parsed.dateKst !== today && parsed.dateKst !== yesterday) return false;
  }
  // v3.2.7 — 직전 스냅샷과 비교해 경기 시작·점수 변동·종료를 감지 (첫 로드땐 스냅샷만 저장)
  const changes = detectLiveChanges(parsed.matches);  const realMatches = [];
  for (const r of parsed.matches) {
    const built = buildAppMatch(r, parsed.updatedAt);
    built.teams.forEach(registerRealTeam);
    registerRealLeague(built.league);
    // v3.3.16 — /casts.json 으로 받아 둔 더 새로운 해설 1줄이 있으면 그것을 쓴다
    const cc = LIVE_MATCHES.casts && LIVE_MATCHES.casts[built.match.id];
    if (cc && cc.x) built.match.lastCast = cc;
    // v3.3.17 — /casts.json 이 받아 둔 경고·퇴장 딱지(축구) 유지
    if (!built.match.cards && LIVE_MATCHES.cards && LIVE_MATCHES.cards[built.match.id]) built.match.cards = LIVE_MATCHES.cards[built.match.id];
    realMatches.push(built.match);
  }
  if (!realMatches.length) return false;
  // v3.1.0 — 오늘 실데이터가 로드되면 샘플 경기를 섞지 않고 100% 실제 경기만 보여 준다
  MATCHES.splice(0, MATCHES.length, ...realMatches);
  rebuildMatchIndex();
  FEED_ALL_LEAGUES = LEAGUES_META.map((l) => l.id);
  V3_FANS_CACHE = null;
  V3_CLUBS_CACHE = null;
  syncAutoSchedDate();
  // 새 스냅샷에서 사라진 실데이터 시뮬레이션 정리
  for (const id of Object.keys(simStore)) {
    if (!MATCH_MAP[id]) {
      destroySim(id);
      delete simStore[id];
    }
  }
  // v3.2.9 — 스냅샷이 갱신된 실데이터(LIVE) 경기의 정적 시뮬레이터는 새 경기로 다시 만든다.
  //   (기존엔 첫 스냅샷의 sim 이 남아 ticker·시계·점수가 옛 값으로 굳었다 — '4Q인데 연장' 오표기가 화면에 남던 경로)
  const rebuilt = [];
  for (const m of realMatches) {
    const old = simStore[m.id];
    if (!old || !old.real) continue;
    const oldScore = old.score ? `${old.score.home}:${old.score.away}` : '';
    const newScore = m.live && m.live.anchorScore ? `${m.live.anchorScore.home}:${m.live.anchorScore.away}` : '';
    const oldTicker = old.ticker || '';
    const newTicker = (m.live && m.live.ticker) || '';
    if (String(old.match && old.match.realUpdatedAt ? old.match.realUpdatedAt : '') !== String(m.realUpdatedAt || '') || oldScore !== newScore || oldTicker !== newTicker || (old.match && old.match.status) !== m.status) {
      destroySim(m.id);
      delete simStore[m.id];
      rebuilt.push(m.id);
    }
  }
  ui.rebuiltSims = rebuilt;
  LIVE_MATCHES.loaded = true;
  LIVE_MATCHES.error = false;
  LIVE_MATCHES.state = 'live';
  LIVE_MATCHES.updatedAt = parsed.updatedAt;
  LIVE_MATCHES.updatedLabel = fmtTime(parsed.updatedAt);
  LIVE_MATCHES.dateKst = parsed.dateKst;
  LIVE_MATCHES.matches = realMatches;
  LIVE_MATCHES.sportpro = parsed.sportpro || null;
  LIVE_MATCHES.standings = parsed.standings || null;
  LIVE_MATCHES.previews = parsed.previews || null;
  const bySport = {};
  for (const sp of SPORTS) bySport[sp.id] = realMatches.filter((m) => m.sport === sp.id).length;
  LIVE_MATCHES.counts = { total: realMatches.length, bySport };
  shell.dataset.liveMatches = 'live';
  shell.dataset.liveMatchesCount = String(realMatches.length);
  applyAgencyVenue(); // v3.3.1 — 공개 경기 정보가 있으면 경기장 한글명으로 보강
  // v3.2.7 — 변동이 있을 때만 인앱 슬라이드 팝업 + 알림음
  if (changes.length) handleLiveChanges(changes);
  // v3.3.14 — 관심 경기 경기시작 30분 전 알림(앱 열려 있을 때 1회 팝업 + 골 팡파르 · 서버 푸시와 같은 잠금)
  try { checkPre30Alerts(realMatches, Date.now()); } catch (err) { /* ignore */ }
  rescheduleLiveWatch(); // v3.3.9 — 진행 중 경기 유무가 바뀌면 15초/30초 주기를 바로 반영
  return true;
}
// v3.3.16 — 홈 진행 중 카드 실시간 해설 티커: Worker /casts.json 에서 최신 한글 문자 중계 1줄만 가볍게 받아 붙인다
//   · /live_matches.json 은 subrequest 한도 때문에 캐시된 cast 만 싣는다 → 이 호출이 Cache API(30초)를 채운다
//   · 실제 문자 중계에 있는 문구만(허구·AI 멘트 금지) · 바뀐 게 있을 때만 조용히 다시 그린다
// v3.3.17 — 같은 호출에서 축구 경고·퇴장 딱지(cards: {home:{y,r},away:{y,r}})도 받아 진행 중·오늘 종료 경기에 붙인다
//   · ids = 진행 중 ESPN 경기 + 오늘 종료한 ESPN 축구(종료 카드에도 딱지 표시) · 응답에 없으면 기존 값 유지(허구 금지)
async function refreshLiveCasts() {
  if (!LIVE_MATCHES.castsUrl) return false;
  const live = MATCHES.filter((m) => m && m.real && effectiveStatus(m) === 'live' && /^espn-/.test(String(m.id || '')));
  const doneFbl = MATCHES.filter((m) => m && m.real && m.sport === 'football' && /^espn-fbl-/.test(String(m.id || '')) && effectiveStatus(m) === 'finished' && dayDiffOf(m.kickoff) === 0);
  const targets = live.concat(doneFbl);
  if (!targets.length) return false;
  const now = Date.now();
  if (LIVE_MATCHES.castsT && now - LIVE_MATCHES.castsT < 12000) return false;
  LIVE_MATCHES.castsT = now;
  const ids = targets.map((m) => m.id).slice(0, 20);
  try {
    const res = await fetch(`${LIVE_MATCHES.castsUrl}?ids=${encodeURIComponent(ids.join(','))}&t=${Math.floor(now / 10000)}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const data = await res.json();
    const casts = (data && typeof data.casts === 'object' && data.casts) || {};
    const cardsMap = (data && typeof data.cards === 'object' && data.cards) || {};
    let changed = false;
    for (const m of targets) {
      const c = normalizeLastCast(casts[m.id]);
      if (c) {
        if (JSON.stringify(m.lastCast || null) !== JSON.stringify(c)) { m.lastCast = c; changed = true; }
        LIVE_MATCHES.casts[m.id] = c;
      }
      if (m.sport === 'football') {
        const nc = normalizeCards(cardsMap[m.id]);
        if (nc) {
          if (JSON.stringify(m.cards || null) !== JSON.stringify(nc)) { m.cards = nc; changed = true; }
          LIVE_MATCHES.cards[m.id] = nc;
        }
      }
    }
    if (changed) {
      const r = ui.route || parseRoute();
      if (r.name === 'home' || r.name === 'schedule') rerenderAfterLiveData(true);
    }
    return changed;
  } catch (err) {
    return false;
  }
}

function rerenderAfterLiveData(silent = false) {
  if (ui.sheet) return;
  const r = ui.route || parseRoute();
  // v3.2.8 — 푸시 알림 탭·딥링크로 #/match/<id> 콜드 스타트: 실데이터 도착 전에는 MATCH_MAP 에 없어 'missing' 으로 판정된다.
  //   실데이터가 들어와 그 경기가 생기면 404 대신 경기방을 바로 그린다.
  if (r.name === 'missing') {
    const dm = /^#\/match\/([^?]+)/.exec(location.hash || '');
    const deepId = dm ? decodeURIComponent(dm[1]) : '';
    if (deepId && MATCH_MAP[deepId]) {
      render();
      return;
    }
  }
  if (r.name === 'match' && !MATCH_MAP[r.id]) {
    // 샘플 경기가 실데이터로 교체되며 사라진 경우 → 홈으로
    if (location.hash !== '#/home') location.hash = '#/home';
    return;
  }
  if (silent) {
    // v3.2.9 — 보고 있는 실데이터 경기방의 스냅샷이 바뀌어 sim 을 새로 만들었으면 그 방만 조용히 다시 그린다(입력 중이면 보류)
    if (r.name === 'match' && Array.isArray(ui.rebuiltSims) && ui.rebuiltSims.includes(r.id) && !ui.sheet) {
      const ae = document.activeElement;
      const typing = !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA'));
      if (!typing) {
        const top = viewEl.scrollTop;
        render();
        viewEl.scrollTop = top;
      }
      return;
    }
    // v3.2.7 — 30초 자동 폴링은 보던 스크롤 위치를 지키고, 경기방(입력 중)은 다시 그리지 않는다
    if (r.name === 'home' || r.name === 'schedule' || r.name === 'my') {
      const top = viewEl.scrollTop;
      render();
      viewEl.scrollTop = top;
      requestAnimationFrame(() => { viewEl.scrollTop = top; });
    }
    return;
  }
  if (['home', 'schedule', 'standings', 'search', 'match', 'my'].includes(r.name)) render(); // v3.3.0 — 순위표도 실데이터(공식 /standings) 도착 후 다시 그린다
}
async function loadLiveMatches(force = false, opts = {}) {
  const silent = !!(opts && opts.silent);
  if (!LIVE_MATCHES.loaded) {
    shell.dataset.liveMatches = 'loading';
    LIVE_MATCHES.state = 'loading';
  }
  try {
    const stamp = force ? Date.now() : Math.floor(Date.now() / LIVE_MATCHES.bucketMs);
    LIVE_MATCHES.fetches += 1;
    LIVE_MATCHES.lastFetchT = stamp;
    // v3.3.38 — 요청 번호: 늦게 도착한 옛 응답(예: 백그라운드에서 나간 느린 요청)은 새 점수를 덮지 않고 버린다
    const seq = (LIVE_MATCHES.reqSeq += 1);
    // v3.1.5 — Cloudflare Worker(teamlook-live-sync) 우선 · 실패(네트워크/HTTP/빈 결과) 시에만 GitHub Pages 스냅샷 폴백
    const loadFrom = async (url) => {
      const res = await fetch(`${url}?t=${stamp}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`http ${res.status}`);
      const data = await res.json();
      if (seq < LIVE_MATCHES.appliedSeq) { LIVE_MATCHES.staleDrops += 1; return 'stale'; } // 이미 더 새 응답을 반영함
      if (!applyLiveMatches(data)) throw new Error('no real matches');
      LIVE_MATCHES.appliedSeq = seq;
      return 'ok';
    };
    let usedSource = 'worker';
    try {
      if ((await loadFrom(LIVE_MATCHES.url)) === 'stale') return false;
    } catch (primaryErr) {
      if (seq < LIVE_MATCHES.appliedSeq) { LIVE_MATCHES.staleDrops += 1; return false; }
      if (!LIVE_MATCHES.fallbackUrl || LIVE_MATCHES.fallbackUrl === LIVE_MATCHES.url) throw primaryErr;
      if ((await loadFrom(LIVE_MATCHES.fallbackUrl)) === 'stale') return false;
      usedSource = 'gh-pages';
    }
    LIVE_MATCHES.sourceUsed = usedSource;
    shell.dataset.liveSource = usedSource;
    LIVE_MATCHES.error = false;
    rerenderAfterLiveData(silent);
    if (usedSource === 'worker') refreshLiveCasts();
    return true;
  } catch (err) {
    LIVE_MATCHES.error = true;
    if (!LIVE_MATCHES.loaded) {
      // 한 번도 실데이터를 못 받았거나 내용이 비었을 때 → 샘플 데이터로 안전 폴백 (빈 화면 금지 + 안내 배너)
      LIVE_MATCHES.state = 'fallback';
      shell.dataset.liveMatches = 'fallback';
      const hadReal = MATCHES.some((m) => m.real);
      if (hadReal) revertToSampleMatches();
      const r = ui.route || parseRoute();
      if (!ui.sheet) {
        if (hadReal) rerenderAfterLiveData();
        else if (r.name === 'home') render(); // 로딩 화면 → 샘플 + 폴백 안내
      }
    }
    return false;
  }
}

// v3.2.6 — 날짜별 아카이브(최근 7일 롤링 · Worker /archives.json · /archive/{date}.json)
//   · 어제 종료 경기 섹션(홈 하단) + 날짜 이동 바(< 28 | 오늘 | 30 >)에서 과거 날짜를 바로 볼 때 쓴다.
//   · 아카이브 JSON 은 live_matches.json 과 같은 스키마라 live_data.parseLiveMatchesPayload 를 그대로 쓴다(추가 API 호출 0).
function shiftDateKey(dateKey, days) {
  const ms = Date.parse(`${dateKey}T12:00:00+09:00`);
  if (Number.isNaN(ms)) return dateKey;
  return kstDateKey(new Date(ms + days * 86400000));
}
function dateKeyParts(dateKey) {
  const d = new Date(`${dateKey}T12:00:00+09:00`);
  if (Number.isNaN(d.getTime())) return { y: 0, m: 0, d: 0, wd: '', md: String(dateKey || ''), mdShort: '' };
  return {
    y: d.getFullYear(),
    m: d.getMonth() + 1,
    d: d.getDate(),
    wd: WD[d.getDay()],
    md: `${d.getMonth() + 1}.${pad2(d.getDate())}`,
    mdShort: `${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`,
  };
}
function archiveRecordOf(dateKey) {
  const rec = ARCHIVES.cache[dateKey];
  return rec && !rec.missing ? rec : null;
}
function archiveFinishedOf(dateKey) {
  const rec = archiveRecordOf(dateKey);
  return rec ? rec.matches.filter((m) => effectiveStatus(m) === 'finished') : [];
}
function applyArchivePayload(dateKey, payload) {
  const parsed = parseLiveMatchesPayload(payload);
  if (!parsed) return null;
  if (parsed.dateKst && parsed.dateKst !== dateKey) return null;
  const list = [];
  for (const r of parsed.matches) {
    const built = buildAppMatch(r, parsed.updatedAt);
    built.teams.forEach(registerRealTeam);
    registerRealLeague(built.league);
    built.match.archived = true;
    built.match.archiveDate = dateKey;
    list.push(built.match);
  }
  if (!list.length) return null;
  ARCHIVES.cache[dateKey] = { dateKst: dateKey, updatedAt: parsed.updatedAt, matches: list };
  const all = [];
  for (const k of Object.keys(ARCHIVES.cache)) {
    const rec = ARCHIVES.cache[k];
    if (rec && Array.isArray(rec.matches)) for (const m of rec.matches) all.push(m);
  }
  ARCHIVE_MATCHES = all;
  rebuildMatchIndex();
  return ARCHIVES.cache[dateKey];
}
async function loadArchiveIndex(force = false) {
  if (ARCHIVES.indexLoaded && !force) return true;
  try {
    ARCHIVES.fetches += 1;
    const stamp = force ? Date.now() : Math.floor(Date.now() / 300000);
    const res = await fetch(`${ARCHIVES.indexUrl}?t=${stamp}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`archives http ${res.status}`);
    const parsed = parseArchiveIndex(await res.json());
    if (!parsed) throw new Error('archives invalid');
    ARCHIVES.dates = parsed.dates;
    ARCHIVES.indexUpdatedAt = parsed.updatedAt;
    ARCHIVES.indexLoaded = true;
    ARCHIVES.indexError = false;
    return true;
  } catch (err) {
    ARCHIVES.indexError = true;
    return ARCHIVES.indexLoaded;
  }
}
async function loadArchiveDate(dateKey, force = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) return null;
  if (ARCHIVES.cache[dateKey] && !force) return archiveRecordOf(dateKey);
  if (ARCHIVES.pending[dateKey]) return ARCHIVES.pending[dateKey];
  ARCHIVES.pending[dateKey] = (async () => {
    try {
      ARCHIVES.fetches += 1;
      const stamp = force ? Date.now() : Math.floor(Date.now() / 300000);
      const res = await fetch(`${liveArchiveUrl(dateKey)}?t=${stamp}`, { cache: 'no-store' });
      if (res.status === 404) {
        ARCHIVES.cache[dateKey] = { missing: true };
        return null;
      }
      if (!res.ok) throw new Error(`archive http ${res.status}`);
      const rec = applyArchivePayload(dateKey, await res.json());
      if (rec) return rec;
      ARCHIVES.cache[dateKey] = { missing: true };
      return null;
    } catch (err) {
      return null;
    } finally {
      delete ARCHIVES.pending[dateKey];
    }
  })();
  const rec = await ARCHIVES.pending[dateKey];
  rerenderHomeKeepScroll();
  return rec;
}
function rerenderHomeKeepScroll() {
  const route = ui.route || parseRoute();
  if (route.name !== 'home' || ui.sheet) return;
  rerenderKeepScroll();
}
async function loadArchives(force = false) {
  await loadArchiveIndex(force);
  const yKey = shiftDateKey(kstDateKey(), -1);
  if (ARCHIVES.dates.includes(yKey) || ARCHIVES.cache[yKey]) await loadArchiveDate(yKey, force);
  const cur = feedDateValue();
  if (cur !== 'today' && (ARCHIVES.dates.includes(cur) || ARCHIVES.cache[cur])) await loadArchiveDate(cur, force);
  rerenderHomeKeepScroll();
}

// v2.6.0 — 실제 현재 시각과 경기 시작 시각의 차이로 계산한다 (1초마다 다시 계산)
function countdownText(isoStr) {
  const start = new Date(isoStr).getTime();
  if (!Number.isFinite(start)) return '';
  const ms = start - Date.now();
  if (ms <= 0) return '곧 시작';
  const sec = Math.ceil(ms / 1000);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d >= 1) return `D-${d} · ${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  if (h >= 1) return `${pad2(h)}:${pad2(m)}:${pad2(s)} 후 시작`;
  return `${pad2(m)}:${pad2(s)} 후 시작`;
}

// -----------------------------------------------------------------------------
// 2. 아이콘 (thin stroke SVG 통일)
// -----------------------------------------------------------------------------
const ICONS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  bell: '<path d="M6 9.5a6 6 0 0 1 12 0c0 4 1.5 5.5 2.5 6.5H3.5C4.5 15 6 13.5 6 9.5Z"/><path d="M10 19a2.2 2.2 0 0 0 4 0"/>',
  bellFill: '<path d="M6 9.5a6 6 0 0 1 12 0c0 4 1.5 5.5 2.5 6.5H3.5C4.5 15 6 13.5 6 9.5Z" fill="currentColor"/><path d="M10 19a2.2 2.2 0 0 0 4 0"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4v-9.5Z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3.5V6M16 3.5V6"/>',
  news: '<rect x="4" y="4.5" width="16" height="15" rx="2"/><path d="M7.5 8.5h9M7.5 12h9M7.5 15.5h5"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.4 3.6-5 7-5s6.2 1.6 7 5"/>',
  shield: '<path d="M12 3l7 3v5.2c0 4.6-2.9 8-7 9.8-4.1-1.8-7-5.2-7-9.8V6l7-3Z"/><path d="M12 8.2v4.3"/><circle cx="12" cy="15.4" r=".7" fill="currentColor" stroke="none"/>',
  send: '<path d="M21 3 10.5 13.5M21 3l-6.6 18-3.9-7.5L3 9.6 21 3Z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  heartFill: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill="currentColor"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r=".8" fill="currentColor" stroke="none"/>',
  doc: '<path d="M7 3.5h7l4 4V20H7V3.5Z"/><path d="M14 3.5v4h4M9.5 12h5.5M9.5 15.5h5.5"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4.5V9h-4.5"/>',
  play: '<path d="M7 5l12 7-12 7V5Z"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  next: '<path d="M6 5.5 15 12 6 18.5V5.5Z"/><path d="M18.5 5.5v13"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5V9H9"/>',
  ball: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5c3 2.8 3 14.2 0 17M3.5 12h17"/>',
  flag: '<path d="M5.5 20V4.5M5.5 5h11l-2.2 3.5L16.5 12h-11"/>',
  card: '<rect x="8" y="4" width="8" height="16" rx="1.5"/>',
  swap: '<path d="M4 8.5h14M14.5 5 18 8.5 14.5 12M20 15.5H6M9.5 12 6 15.5 9.5 19"/>',
  external: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 13.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5.5"/>',
  sort: '<path d="M8 9.5 12 5l4 4.5M8 14.5 12 19l4-4.5"/>',
  dot: '<circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.5 6.8"/><path d="M14 10a4 4 0 0 0-5.7 0L5.5 12.8a4 4 0 0 0 5.7 5.7l1.3-1.3"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  live: '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M7.9 7.9a5.8 5.8 0 0 0 0 8.2M16.1 16.1a5.8 5.8 0 0 0 0-8.2M4.7 4.7a10.4 10.4 0 0 0 0 14.6M19.3 19.3a10.4 10.4 0 0 0 0-14.6"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 2.8 3 14.2 0 17M12 3.5c-3 2.8-3 14.2 0 17"/>',
  share: '<circle cx="17.5" cy="5.5" r="2.6"/><circle cx="6.5" cy="12" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="M9 10.7l6-3.7M9 13.3l6 3.7"/>',
  rank: '<path d="M4 19.5h16"/><rect x="5.5" y="11" width="3.6" height="7"/><rect x="10.2" y="5.5" width="3.6" height="12.5"/><rect x="14.9" y="8.5" width="3.6" height="9.5"/>',
  poll: '<path d="M5 19V9M12 19V5M19 19v-7"/>',
  chat: '<path d="M4.5 5.5h15v10.5H11l-4.5 3.5v-3.5H4.5V5.5Z"/>',
  ticket: '<path d="M4 7.5h16v3a1.8 1.8 0 0 0 0 3.4v2.6H4v-2.6a1.8 1.8 0 0 0 0-3.4v-3Z"/><path d="M14 7.5v8.5" stroke-dasharray="2 2"/>',
  moon: '<path d="M20 14.2A8 8 0 0 1 9.8 4 8 8 0 1 0 20 14.2Z"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 1.9"/><circle cx="12" cy="16.8" r=".8" fill="currentColor" stroke="none"/>',
  'sport-football': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.4l3.5 2.5-1.3 4.1h-4.4l-1.3-4.1L12 7.4Z"/><path d="M12 3.5v3.9M19.6 9.4l-4.1.5M17.1 18.6l-2.9-3.1M6.9 18.6l2.9-3.1M4.4 9.4l4.1.5"/>',
  'sport-basketball': '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 5.9c3.2 3.4 3.2 8.8 0 12.2M18 5.9c-3.2 3.4-3.2 8.8 0 12.2"/>',
  // v2.6.0 — 배구공(패널 3갈래 곡선) 실제 모양 SVG
  'sport-volleyball': '<circle cx="12" cy="12" r="8.6"/><path d="M11.2 3.5a14.2 14.2 0 0 1 9.4 5.5"/><path d="M20.3 13.1a10.8 10.8 0 0 1-6.6 8.3"/><path d="M4.5 15.4a11 11 0 0 0 5.9-4.3 11.3 11.3 0 0 1 0-7.5"/><path d="M3.6 11.2A14 14 0 0 1 7.2 5"/><path d="M8.4 20.1a13.8 13.8 0 0 0 3.4-6.6 13.6 13.6 0 0 1 7.6-3.3"/><path d="M12 12.3a13.6 13.6 0 0 1-.2 1.2"/>',
  'sport-baseball': '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 5.5c3.4 3.6 3.4 9.4 0 13M15.8 5.5c-3.4 3.6-3.4 9.4 0 13"/>',
  // v3.3.27 — 하키 아이콘: 스틱 하나(샤프트 → 블레이드) + 옆에 작은 퍽 (24 viewBox · 단색 currentColor · 이모지 아님)
  //   · 스티어링: 전 종목 단색 라인 아이콘 5개를 ico() 에서 stroke-width 2.2 로 통일(기존 1.8 → 한눈에 또렷하게)
  'sport-hockey': '<path d="M15.8 3.6 8.6 15.4c-.5.9-.3 2 .8 2.5l3.5 1"/><ellipse cx="19" cy="18.9" rx="1.9" ry=".95"/>',
  // v2.9.0 — 홈 압축 피드: 관심(별) · 알림음(스피커 켬/끔)
  star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8L12 3.6Z"/>',
  soundOn: '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5Z"/><path d="M15.3 8.7a4.8 4.8 0 0 1 0 6.6M18 6a8.5 8.5 0 0 1 0 12"/>',
  soundOff: '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5Z"/><path d="M15.8 9.6l5 4.8M20.8 9.6l-5 4.8"/>',
  // v3.0.0 — 팬 랭킹(트로피) · 점수 증감(+/−) · 왕관 · 수정
  trophy: '<path d="M8 4.5h8v4.8a4 4 0 0 1-8 0V4.5Z"/><path d="M8 5.8H5.4a2.2 2.2 0 0 0 2 3.7H8M16 5.8h2.6a2.2 2.2 0 0 1-2 3.7H16"/><path d="M12 13.3v3.2M8.5 20h7M10 16.5h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  crown: '<path d="M4 17.5h16L18.5 8l-4.2 3.6L12 5.5 9.7 11.6 5.5 8 4 17.5Z"/>',
  edit: '<path d="M4.5 19.5h4l10-10-4-4-10 10v4Z"/><path d="M13.2 6.8l4 4"/>',
  // v3.0.2 — 프로필 아이콘용 번개
  bolt: '<path d="M13 3 6.5 13h4.4L9.8 21 17 10.4h-4.5L13 3Z"/>',
  // v3.2.3 — 홈 경기 정보 탭(날씨·부상자·예상 라인업) 아이콘
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2.5 12H5M19 12h2.5M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  // v3.2.6 — 맨 위로(↑) 버튼
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  medkit: '<rect x="3.5" y="7" width="17" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M12 11v5M9.5 13.5h5"/>',
  users: '<circle cx="9" cy="8.5" r="3"/><path d="M3 20c.6-3 2.8-4.5 6-4.5s5.4 1.5 6 4.5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M16.5 15.2c2.4.2 4 1.5 4.5 4.3"/>',
};
function ico(name, size = 20, cls = '', strokeW = '') {
  const p = ICONS[name] || ICONS.dot;
  // v3.3.27 — 스티어링: 종목 단색 라인 아이콘 5개(축구·농구·배구·야구·하키)는 1.8 → 2.2 로 조금 더 굵게 통일 (16px에서도 또렷)
  // v3.3.28 — 리그 헤더 접기/펼치기 chevron·맨 위로 화살표는 strokeW 로 2.6 지정(더 두껍고 또렷하게)
  const sw = strokeW || (/^sport-/.test(name) ? '2.2' : '1.8');
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
function sportIcon(sportId, size = 22) {
  return ico(`sport-${sportId}`, size, 'fd-sport-ico');
}

// v2.1 — 구단 고유 컬러·패턴 벡터 크레스트 (공식 로고·마스코트·전용 서체 복제 없음)
//   · 축구 = 클래식 실드 / 농구 = 슬릭 원형 + 림 링 / 배구 = 모던 헥사곤 / 야구 = 클래식 원형 + 스티치
//   · 색·패턴은 data_source.js 의 color · color2 · pattern 에서 온다(58개 구단 전부 고유 조합).
let emblemSeq = 0;
function emblemLum(hex) {
  const h = String(hex || '').replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function emblemPattern(pattern, c2) {
  switch (pattern) {
    case 'band':
      return `<rect x="0" y="15" width="48" height="9" fill="${c2}"/><rect x="0" y="42" width="48" height="4" fill="${c2}" opacity=".85"/>`;
    case 'hoops':
      return `<rect x="0" y="12" width="48" height="4.4" fill="${c2}"/><rect x="0" y="21.8" width="48" height="4.4" fill="${c2}"/><rect x="0" y="31.6" width="48" height="4.4" fill="${c2}"/><rect x="0" y="41.4" width="48" height="4.4" fill="${c2}"/>`;
    case 'pinstripe': {
      let lines = '';
      for (let x = 4; x < 48; x += 4.4) lines += `<rect x="${x.toFixed(1)}" y="0" width="1.3" height="52" fill="${c2}" opacity=".9"/>`;
      return lines;
    }
    case 'half':
      return `<rect x="24" y="0" width="24" height="52" fill="${c2}"/>`;
    case 'sash':
      return `<path d="M -8 34 L 32 -6 L 44 6 L 4 46 Z" fill="${c2}"/><path d="M 14 54 L 54 14 L 58 18 L 18 58 Z" fill="${c2}" opacity=".8"/>`;
    case 'chevron':
      return `<path d="M 0 40 L 24 24 L 48 40 L 48 49 L 24 33 L 0 49 Z" fill="${c2}"/><path d="M 0 14 L 24 -2 L 48 14 L 48 20 L 24 4 L 0 20 Z" fill="${c2}" opacity=".85"/>`;
    case 'diamond':
      return `<path d="M 24 9 L 41 26 L 24 43 L 7 26 Z" fill="${c2}" opacity=".95"/><path d="M 24 -12 L 40 4 L 24 20 L 8 4 Z" fill="${c2}" opacity=".55"/><path d="M 24 34 L 40 50 L 24 66 L 8 50 Z" fill="${c2}" opacity=".55"/>`;
    case 'stripes':
    default:
      return `<rect x="0" y="0" width="4.5" height="52" fill="${c2}"/><rect x="9.5" y="0" width="7.5" height="52" fill="${c2}"/><rect x="31" y="0" width="7.5" height="52" fill="${c2}"/><rect x="43.5" y="0" width="4.5" height="52" fill="${c2}"/>`;
  }
}
function emblemSvg(t, uid) {
  const c2 = t.color2 || '#111827';
  const pat = emblemPattern(t.pattern || 'stripes', c2);
  const sport = t.sport;
  const light = emblemLum(t.color) > 0.62;
  const txtCol = light ? '#0E1B33' : '#FFFFFF';
  const halo = light ? 'rgba(255,255,255,.62)' : 'rgba(5,12,28,.5)';
  const badge = esc(t.badge);
  const len = String(t.badge || '').length;
  const fs = len >= 4 ? 8.6 : len === 3 ? 10.4 : len === 2 ? 13.6 : 17.5;
  const ls = len >= 3 ? 0 : 0.4;
  const vbH = sport === 'football' ? 52 : 48;
  let outer;
  let inner;
  let accents;
  let textY = 24.8;
  if (sport === 'football') {
    outer = `<path d="M24 2.4 43.6 9.1v17.3c0 11.8-8.1 19.4-19.6 22.9C12.5 45.8 4.4 38.2 4.4 26.4V9.1L24 2.4Z" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.3"/>`;
    inner = `<path d="M24 7 39.4 12.5v13.4c0 9-6.2 15-15.4 18C14.8 40.9 8.6 34.9 8.6 25.9V12.5L24 7Z" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="1.1"/>`;
    accents = `<path d="M4.4 9.1 24 2.4l19.6 6.7" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.5"/>`;
    textY = 28.4;
  } else if (sport === 'basketball') {
    outer = `<circle cx="24" cy="24" r="21.6" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.3"/>`;
    inner = `<circle cx="24" cy="24" r="18" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="1.1"/>`;
    accents = `<g clip-path="url(#${uid}c)" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.3"><path d="M9.5 8c6.5 9.5 6.5 22.5 0 32M38.5 8c-6.5 9.5-6.5 22.5 0 32"/><path d="M24 2.4v43.2"/></g><circle cx="24" cy="24" r="22.5" fill="none" stroke="${c2}" stroke-width="2.1"/><circle cx="24" cy="24" r="20.3" fill="none" stroke="${light ? '#0E1B33' : '#fff'}" stroke-opacity=".5" stroke-width="1"/>`;
  } else if (sport === 'volleyball') {
    outer = `<path d="M24 2.2 43.4 13.2v21.6L24 45.8 4.6 34.8V13.2L24 2.2Z" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.3"/>`;
    inner = `<path d="M24 6.8 39.4 15.5v16.9L24 41.2 8.6 32.4V15.5L24 6.8Z" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="1.1"/>`;
    accents = `<g clip-path="url(#${uid}c)" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.3"><path d="M24 24C13 18 9 10 8 1M24 24c11-6 15-14 16-23M24 24c-.5 10-3 18-7 24"/></g>`;
  } else {
    outer = `<circle cx="24" cy="24" r="21.6" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.3"/>`;
    inner = `<circle cx="24" cy="24" r="17.8" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="1.1"/>`;
    accents = `<g clip-path="url(#${uid}c)" fill="none" stroke="#fff" stroke-linecap="round"><path d="M10.5 9.8c6.6 7.8 6.6 20.6 0 28.4" stroke-opacity=".62" stroke-width="1.5"/><path d="M13.4 11.6c4.6 6.6 4.6 18.2 0 24.8" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="1.2 3.2"/><path d="M37.5 9.8c-6.6 7.8-6.6 20.6 0 28.4" stroke-opacity=".62" stroke-width="1.5"/><path d="M34.6 11.6c-4.6 6.6-4.6 18.2 0 24.8" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="1.2 3.2"/></g>`;
  }
  const clipShape = sport === 'football'
    ? '<path d="M24 2.4 43.6 9.1v17.3c0 11.8-8.1 19.4-19.6 22.9C12.5 45.8 4.4 38.2 4.4 26.4V9.1L24 2.4Z"/>'
    : sport === 'volleyball'
      ? '<path d="M24 2.2 43.4 13.2v21.6L24 45.8 4.6 34.8V13.2L24 2.2Z"/>'
      : '<circle cx="24" cy="24" r="21.6"/>';
  return `<defs>
      <clipPath id="${uid}c">${clipShape}</clipPath>
      <linearGradient id="${uid}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".24"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
    </defs>
    <g clip-path="url(#${uid}c)">
      <rect x="0" y="0" width="48" height="${vbH}" fill="${t.color}"/>
      ${pat}
      <rect x="0" y="0" width="48" height="${vbH}" fill="url(#${uid}g)"/>
    </g>
    ${accents}
    ${outer}
    ${inner}
    <text x="24" y="${textY}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="900" letter-spacing="${ls}" fill="${txtCol}" stroke="${halo}" stroke-width="1.7" paint-order="stroke" stroke-linejoin="round" font-family="Pretendard, 'Noto Sans KR', sans-serif">${badge}</text>`;
}
// v3.3.10 — 구단 공식 엠블럼 폴백: 응답·옛 스냅샷에 팀 logo 가 비어 있어도 KBL 10구단 · WKBL 6구단 · KOVO 14구단은 공식 마크로 표시한다
//   · KBL : www.kbl.or.kr 공식 홈페이지 ico.css 자산(ic-*.svg) · kbl-t10 / kbl-35 같은 두 id 형식 모두 대응
//   · KOVO: cdn.kovo.co.kr/emblems/*.svg · WKBL: www.wkbl.or.kr/static/images/team/teamlogo_XX.png
const KBL_OFFICIAL_EMBLEM = { '06': 'kt', '10': 'hd', '16': 'db', '35': 'ss', '50': 'lg', '55': 'sk', '60': 'kcc', '64': 'pega', '66': 'sono', '70': 'kgc' };
const KOVO_OFFICIAL_EMBLEM = {
  '1001': 'jumbos', '1002': 'bluefangs', '1004': 'stars', '1005': 'skywalkers', '1006': 'vixtorm',
  '1008': 'okman', '1009': 'wooriwon', '2001': 'hillstate', '2002': 'hipass', '2003': 'redsparks',
  '2004': 'pinkspiders', '2005': 'kixx', '2006': 'altos', '2008': 'soopers',
};
const WKBL_OFFICIAL_EMBLEM = new Set(['01', '03', '05', '07', '09', '11']);
function officialEmblemUrl(teamId) {
  const id = String(teamId == null ? '' : teamId);
  let m = /^kbl-(?:t)?(\d{1,2})$/.exec(id);
  if (m) {
    const code = m[1].padStart(2, '0');
    const c = KBL_OFFICIAL_EMBLEM[code];
    if (c) return `https://www.kbl.or.kr/assets/img/ico/logo/ic-${c}.svg`;
  }
  m = /^kovo-(?:t)?(\d{4})$/.exec(id);
  if (m) {
    const c = KOVO_OFFICIAL_EMBLEM[m[1]];
    if (c) return `https://cdn.kovo.co.kr/emblems/${c}.svg`;
  }
  m = /^wkbl-(?:t)?(\d{2})$/.exec(id);
  if (m && WKBL_OFFICIAL_EMBLEM.has(m[1])) return `https://www.wkbl.or.kr/static/images/team/teamlogo_${m[1]}.png`;
  return '';
}
// v3.3.25 — NBA 팀 로고 보정: ESPN 로고는 테마에 맞춰 500-dark(다크)/500(라이트), API-Sports 시절 남은 만료 URL 은 ESPN 공식 로고로
//   · 76ers(phi) 는 500/phi.png 의 진파랑 '6'·별이 다크 네이비 배경에 묻혀 빨간 '7'만 보여 500-dark/phi.png 로 바꾼다
//   · api-bkb 팀 8개(보스턴·클리블랜드·덴버·골든스테이트·미네소타·뉴올리언스·피닉스·토론토)도 ESPN 로고로 통일
const NBA_ESPN_CODE_BY_APISPORTS = { '133': 'bos', '137': 'cle', '139': 'den', '141': 'gs', '149': 'min', '150': 'no', '155': 'phx', '159': 'tor' };
function nbaEspnLogoUrl(code, light) {
  const c = String(code || '').toLowerCase();
  if (!/^[a-z]{2,4}$/.test(c)) return '';
  return `https://a.espncdn.com/i/teamlogos/nba/${light ? '500' : '500-dark'}/${c}.png`;
}
function logoOverrideOf(rawLogo) {
  const raw = String(rawLogo || '').trim();
  if (!raw) return '';
  const light = !!(document.documentElement && document.documentElement.dataset && document.documentElement.dataset.theme === 'light');
  const espn = /^https:\/\/a\.espncdn\.com\/i\/teamlogos\/nba\/(?:500|500-dark)\/([a-z0-9]+)\.png$/i.exec(raw);
  if (espn) return nbaEspnLogoUrl(espn[1], light);
  // v3.3.26 — NHL 공식 엠블럼: 다크 테마 500-dark · 라이트 500 (스코어보드 변형 URL 도 500 으로)
  const nhl = /^https:\/\/a\.espncdn\.com\/i\/teamlogos\/nhl\/(?:500|500-dark)(?:\/scoreboard)?\/([a-z0-9]+)\.png$/i.exec(raw);
  if (nhl) return `https://a.espncdn.com/i/teamlogos/nhl/${light ? '500' : '500-dark'}/${nhl[1].toLowerCase()}.png`;
  const api = /^https:\/\/media\.api-sports\.io\/basketball\/teams\/(\d+)\.png$/i.exec(raw);
  if (api && NBA_ESPN_CODE_BY_APISPORTS[api[1]]) return nbaEspnLogoUrl(NBA_ESPN_CODE_BY_APISPORTS[api[1]], light);
  return raw;
}
function emblem(teamId, size = 40) {
  const t = TEAMS[teamId];
  if (!t) return '';
  const uid = `em${++emblemSeq}`;
  const vbH = t.sport === 'football' ? 52 : 48;
  // v3.1.1 — API-Sports 팀 로고(team.logo) 우선 → 정적 실사 로고(TEAM_LOGOS) → 로드 실패 시 벡터 크레스트 폴백
  // v3.1.3 — API-Sports CDN(https) 또는 여백 보정 로컬 자산(assets/logos/*.png)을 실사 로고로 취급한다
  // v3.3.10 — 로고가 비어 있으면 KBL·WKBL·KOVO 공식 엠블럼(officialEmblemUrl)을 마지막으로 채운다
  // v3.3.25 — NBA ESPN 로고·API-Sports 만료 URL 은 logoOverrideOf 로 테마별 ESPN 로고(500-dark/500)로 바꾼다
  const rawLogo = t.logo && (/^https:\/\//.test(t.logo) || /^assets\/logos\/[A-Za-z0-9_]+\.png$/.test(t.logo)) ? t.logo : '';
  const apiLogo = rawLogo ? logoOverrideOf(rawLogo) : '';
  const staticLogo = !apiLogo && USE_REAL_LOGOS && TEAM_LOGOS[teamId] ? TEAM_LOGOS[teamId] : '';
  const officialLogo = !apiLogo && !staticLogo ? officialEmblemUrl(teamId) : '';
  const logoUrl = apiLogo || staticLogo || officialLogo;
  const crest = `<svg class="emblem${logoUrl ? ' emblem-fb' : ''}" width="${size}" height="${Math.round((size * vbH) / 48)}" viewBox="0 0 48 ${vbH}" aria-hidden="true">${emblemSvg(t, uid)}</svg>`;
  if (!logoUrl) return crest;
  return `<i class="emblem-real${apiLogo ? ' emblem-api' : ''}" data-logo="${esc(teamId)}" style="width:${size}px;height:${size}px"><img class="emblem-img" src="${esc(logoUrl)}" alt="${esc(t.name)} 로고" width="${size}" height="${size}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()">${crest}</i>`;
}

// -----------------------------------------------------------------------------
// 3. 상태 (localStorage)
// -----------------------------------------------------------------------------
function defaultState() {
  const t = Date.now();
  return {
    nickname: '게스트',
    // v3.3.59 — 신규 게스트 기본 관심팀 없음(미선택) · 이미 저장된 사용자의 관심팀은 유지
    favoriteTeamId: null,
    mySport: 'football',
    // v3.1.4 — 기본 테마를 다크로 전환(저장값이 'light'일 때만 라이트 유지)
    theme: 'dark',
    fontSize: 'normal',
    recentSearches: [],
    votes: {},
    subscribedMatches: [],
    // v3.3.14 — 경기시작 30분 전 알림을 이미 울린 관심 경기(같은 경기 1회만)
    pre30Seen: {},
    settings: { start: true, goal: true, end: true },
    // v3.0.2 — 알림함(notificationLog)에는 팬 · 활동 알림만. 경기 시작·득점·종료 알림은 저장하지 않는다.
    notificationLog: [],
    blockedUsers: [],
    reportedUsers: [],
    likedIds: [],
    myChats: {},
    standingsSort: {},
    installDismissed: false,
    deletedAt: null,
    // v3.2.7 — 폰 백그라운드 알림(Web Push · VAPID) 설정 · 구독 상태 (endpoint 는 이 기기 구독 주소)
    push: { enabled: false, allLive: false, endpoint: '', subscribedAt: 0, lastTestAt: 0, lastTestResult: '' },
    // v3.0.0 — 승부 예상 · 팬 활동 · 출석 · 신고 · 팬클럽 · AI 분석 하루 캐시
    v3: {
      seedReset: SEED_RESET_VERSION,
      predicts: {},
      following: [],
      fanOf: [],
      cheerPicks: {},
      attendance: [],
      reports: [],
      fanClubJoined: [],
      fanClubCheers: {},
      analysis: {},
      // v3.0.2 — 팬 · 활동 알림 항목별 ON/OFF · 중복 알림 방지 키
      fanNotifPrefs: { ...FAN_NOTIF_PREF_DEFAULT },
      fanNotifSeen: [],
      // v3.0.2 — 내 프로필 사진·아이콘 (기본은 이니셜)
      myAvatar: { type: 'initial', photo: '', icon: '', color: AVATAR_COLORS[0] },
    },
    ui: {
      homeSport: 'all',
      // v2.9.0 — 홈 압축 피드 상태(종목 탭 · 슬림 필터 · 선택 리그 · 알림음 ON/OFF)
      feedSport: 'all',
      feedFilter: 'all',
      feedLeagues: [],
      feedSound: false,
      // v3.3.30 — 선택한 알림음 id (fanfare · whistle · chime · horn)
      feedSoundId: 'fanfare',
      // v3.2.6 — 홈 피드 보기 방식(간단 = 1줄 컴팩트 카드 / 기본 상세) · 접어 둔 리그 헤더 키 목록
      feedSimple: false,
      feedCollapsed: [],
      schedDate: 'today',
      // v3.2.1 — 날짜 필터 자동 모드(오늘 0경기면 어제 등 실데이터 날짜 자동 표시 · 사용자가 날짜를 누르면 false)
      // v3.2.2 — 일정 탭은 예정 경기(upcoming) 전용 · 상태 필터 없음
      schedDateAuto: true,
      schedSport: 'all',
      schedLeague: 'all',
      newsSport: 'all',
      newsTab: 'all',
      standingsLeague: 'kleague1',
      // v2.8.0 — 순위표 보기 단위(기본 6열 / 상세 전체 열) · 종목별 마지막으로 보던 표
      standingsMode: 'basic',
      standingsBySport: { football: 'kleague1', basketball: 'kbl', volleyball: 'vleague_m', baseball: 'kbo', hockey: 'nhl_east' },
      koreanFilter: 'all',
      finTab: {},
      // v3.0.0 — 랭킹 탭·리그 필터 · 승부 예상 정렬
      v3RankTab: 'hit',
      v3RankLeague: 'all',
      v3PredSort: 'hit',
      // v3.0.1 — 경기방 이벤트 경기판 펼침 상태
      trackerOpen: {},
      // v3.3.30 — MY 관심 팀 고르기: 종목·리그 필터 · 검색어 · 리그 접기/펴기(리그키→열림 여부)
      myFavSport: 'all',
      myFavLeague: 'all',
      myFavQuery: '',
      myFavOpen: {},
    },
  };
}

// v2.6.0 — 글자 크기(작게 0.92 · 보통 1 · 크게 1.12) · 테마(라이트/다크)를 html 데이터 속성으로 반영
// v3.1.4 — 테마 기본값은 다크(저장값이 'light'일 때만 라이트)
const FONT_SCALE = { small: 0.92, normal: 1, large: 1.12 };
const THEME_COLOR = { dark: '#0E1420', light: '#FFFFFF' };
function applyAppearance() {
  const theme = state.theme === 'light' ? 'light' : 'dark';
  const size = FONT_SCALE[state.fontSize] ? state.fontSize : 'normal';
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.fontsize = size;
  document.documentElement.style.colorScheme = theme;
  document.documentElement.style.setProperty('--fs', String(FONT_SCALE[size] || 1));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLOR[theme]);
}
// v3.1.7 — 안드로이드 크롬/웹뷰(3버튼 내비바 + 주소창 접힘/펼침)에서 100dvh 가 실제 보이는 영역보다 크게 잡혀
//   하단 탭 바(.tabbar) · 경기방 입력창(.room-foot)이 화면 밖으로 밀리는 문제 근본 수정.
//   실제 보이는 높이(visualViewport.height)를 --tl-vh 로 .app-shell 높이에 반영한다(탭 바 자체는 CSS position: fixed; bottom: 0).
const VIEWPORT = { h: 0, raf: 0 };
function visualHeightPx() {
  const vv = window.visualViewport;
  // 핀치 확대(scale > 1) 중에는 시각 영역이 줄어든 것처럼 보이므로 무시하고 레이아웃 높이를 쓴다
  if (vv && vv.height > 0 && (!vv.scale || vv.scale < 1.05)) return vv.height;
  return window.innerHeight || document.documentElement.clientHeight || 0;
}
function applyViewportHeight() {
  VIEWPORT.raf = 0;
  const h = Math.round(visualHeightPx());
  if (!h) return;
  document.documentElement.style.setProperty('--tl-vh', h + 'px');
  if (h !== VIEWPORT.h) {
    VIEWPORT.h = h;
    document.documentElement.dataset.vh = String(h);
  }
}
function scheduleViewportHeight() {
  if (VIEWPORT.raf) return;
  VIEWPORT.raf = requestAnimationFrame(applyViewportHeight);
}
function initViewportHeight() {
  applyViewportHeight();
  window.addEventListener('resize', scheduleViewportHeight, { passive: true });
  window.addEventListener('orientationchange', () => {
    setTimeout(scheduleViewportHeight, 60);
    setTimeout(scheduleViewportHeight, 320);
  });
  if (window.visualViewport) {
    // 주소창 접힘/펼침 · 키보드 열림/닫힘에서 실제 보이는 높이가 바뀔 때마다 따라간다
    window.visualViewport.addEventListener('resize', scheduleViewportHeight, { passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleViewportHeight();
  });
  // 브라우저가 높이를 뒤늦게 확정하는 경우까지 따라잡는다
  setTimeout(scheduleViewportHeight, 150);
  setTimeout(scheduleViewportHeight, 600);
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const d = defaultState();
    const merged = {
      ...d,
      ...parsed,
      settings: { ...d.settings, ...(parsed.settings || {}) },
      ui: { ...d.ui, ...(parsed.ui || {}) },
      // v3.0.2 — 예전 경기(시작·득점·종료·테스트) 알림은 버리고 팬 · 활동 알림만 최근 20건 유지
      notificationLog: (Array.isArray(parsed.notificationLog) ? parsed.notificationLog : d.notificationLog)
        .filter((n) => n && FAN_NOTIF_KINDS.includes(n.kind))
        .slice(0, FAN_NOTIF_MAX),
      blockedUsers: Array.isArray(parsed.blockedUsers) ? parsed.blockedUsers : [],
      reportedUsers: Array.isArray(parsed.reportedUsers) ? parsed.reportedUsers : [],
      likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds : [],
      subscribedMatches: Array.isArray(parsed.subscribedMatches) ? parsed.subscribedMatches : [],
      pre30Seen: parsed.pre30Seen && typeof parsed.pre30Seen === 'object' && !Array.isArray(parsed.pre30Seen) ? parsed.pre30Seen : {},
      myChats: parsed.myChats && typeof parsed.myChats === 'object' ? parsed.myChats : {},
      standingsSort: parsed.standingsSort && typeof parsed.standingsSort === 'object' ? parsed.standingsSort : {},
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches.filter((x) => typeof x === 'string').slice(0, 8) : [],
      votes: parsed.votes && typeof parsed.votes === 'object' ? parsed.votes : {},
      // v3.2.7 — 폰 백그라운드 알림 상태
      push: normalizePushState(parsed.push, d.push),
      v3: normalizeV3State(d.v3, parsed.v3),
    };
    // v3.2.1 — 구버전 localStorage 에 남은 테스트/시드 회원 흔적 1회 정리 (본인 승부 예상 records 는 유지)
    if (!(parsed.v3 && parsed.v3.seedReset === SEED_RESET_VERSION)) {
      merged.notificationLog = merged.notificationLog.filter((n) => n && !String(n.id || '').startsWith('seed-') && !/^fan-\d+$/.test(String(n.fanId || '')));
      merged.v3.fanOf = [];
      merged.v3.following = [];
      merged.v3.fanClubJoined = [];
      merged.v3.fanClubCheers = {};
      merged.v3.fanNotifSeen = (merged.v3.fanNotifSeen || []).filter((k) => !/fan-\d+/.test(String(k)));
      merged.v3.attendance = [];
      merged.v3.seedReset = SEED_RESET_VERSION;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch (err) { /* ignore */ }
    }
    merged.v3.seedReset = SEED_RESET_VERSION;
    // v3.3.59 — 저장돼 있던 성우(음성) 알림음 옵션은 제거됐으므로 기본 벨소리로 안전 폴백
    if (!['fanfare', 'whistle', 'chime', 'horn', 'double_bell', 'crystal_chime'].includes(merged.ui.feedSoundId)) merged.ui.feedSoundId = 'fanfare';
    // v2.7.0 — 일정은 항상 '오늘'로 열리고, 순위표는 항상 1위부터 열린다
    //   (지난번에 고른 날짜·정렬 기준이 저장돼 다음 실행에서 빈 목록·중간 순위로 보이던 문제)
    // v3.2.1 — 날짜는 자동 모드로 시작: 오늘 경기가 0건이고 다른 날짜 실데이터가 있으면 그 날짜를 자동 표시
    // v3.2.2 — 예정 경기 전용: 예전 상태 필터 저장값은 버린다
    merged.ui.schedDate = 'today';
    merged.ui.schedDateAuto = true;
    delete merged.ui.schedStatus;
    merged.standingsSort = {};
    // v3.1.4 — 저장된 테마가 'light'일 때만 라이트 유지, 값이 없거나 알 수 없으면 다크
    merged.theme = merged.theme === 'light' ? 'light' : 'dark';
    // v2.8.0 — 순위표: 예전 저장값 'nba'는 NBA 동부로, 모르는 표는 K리그1로 보정
    if (!STANDINGS_TAB_META[merged.ui.standingsLeague]) merged.ui.standingsLeague = merged.ui.standingsLeague === 'nba' ? 'nba_east' : 'kleague1';
    // v3.3.20 — 순위표는 항상 '기본' 보기로 열린다 (지난번 '상세' 저장값은 버림)
    merged.ui.standingsMode = 'basic';
    const bySportDefault = { football: 'kleague1', basketball: 'kbl', volleyball: 'vleague_m', baseball: 'kbo', hockey: 'nhl_east' };
    const savedBySport = parsed.ui && parsed.ui.standingsBySport && typeof parsed.ui.standingsBySport === 'object' ? parsed.ui.standingsBySport : {};
    merged.ui.standingsBySport = { ...bySportDefault };
    for (const sp of STANDINGS_SPORTS) {
      const v = savedBySport[sp.sport];
      if (v && sp.leagues.includes(v)) merged.ui.standingsBySport[sp.sport] = v;
    }
    // v3.3.12 — 예전 localStorage 에 남은 전체 경기 알림(allLive:true) 흔적은 즉시 제거해 저장 상태에서도 잠근다
    if (parsed.push && parsed.push.allLive === true) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch (err) { /* ignore */ }
    }
    return merged;
  } catch (err) {
    return defaultState();
  }
}
let state = loadState();
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    /* 저장소를 쓸 수 없는 환경은 조용히 무시 */
  }
}

const ui = {
  route: null,
  listHash: '#/home',
  navDepth: 0,
  feedLeagueDraft: null,
  // v3.2.6 — 홈 날짜 이동 바에서 고른 날짜('today' 또는 'YYYY-MM-DD' · 화면을 새로 열면 오늘부터)
  feedDate: 'today',
  liveTab: {},
  // v3.0.8 — 예정 경기방 탭(분석 / 승부 예상 / 라인업 / 응원톡)
  upTab: {},
  sheet: null,
  demoOpen: {},
  predictDraft: {},
  // v3.2.1 — 경기방 '득점 흐름' 펼침 상태(기본: 접힘 · 헤더/버튼 탭으로 펼침/접힘)
  scoringOpen: {},
  v3Report: null,
  lastShareCard: null,
  pendingMatchTab: null,
  searchQuery: '',
  deleteReason: '사용하지 않음',
  activeSimId: null,
  rafId: 0,
  lastTs: 0,
  feedRendered: 0,
  countdownTimer: 0,
  carouselTimer: 0,
  carouselIndex: 0,
  toastTimer: null,
  frozen: false,
  installedPrompt: null,
  carouselStartTimer: null,
  scrollRestored: false,
  scrollReady: false,
  // v3.3.5 — 뒤로가기 스크롤 복원 상태 (popstate/hashchange 순서와 무관하게 동작)
  pushHash: '', // 링크 클릭·navigateTo 로 새 화면에 들어가는 중인 해시(복원 대상 아님 → 맨 위)
  restoreHash: '', // 뒤로가기(popstate)·goBack fallback 으로 돌아갈 해시(저장 위치 복원)
  lastNavKind: '', // 마지막 화면 전환 종류('push' | 'restore' | 'other')
  sheetPopClosed: false, // popstate 로 바텀시트만 닫힌 경우(화면 전환 아님)
  scrollPin: null, // 복원한 스크롤 위치 고정 상태
};

// -----------------------------------------------------------------------------
// 4. 실시간 시뮬레이션 (LiveSim)
// -----------------------------------------------------------------------------
const simStore = {};
const trackers = {};

function trackerFor(m) {
  if (!trackers[m.id]) {
    trackers[m.id] = createTracker(m, { shortOf: (id) => (TEAMS[id] ? TEAMS[id].short : '') });
  }
  return trackers[m.id];
}

function liveScoreText(score, match) {
  return `${TEAMS[match.homeId].short} ${score.home} : ${score.away} ${TEAMS[match.awayId].short}`;
}

const SIM_RATE = { football: 60, basketball: 15, volleyball: 2, baseball: 4, hockey: 10 };

class LiveSim {
  constructor(match) {
    this.match = match;
    this.live = match.live;
    this.clockType = this.live.clockType;
    this.rate = SIM_RATE[this.clockType] || 1;
    this.clock = this.live.startClock || 0;
    this.speed = 1;
    this.playing = true;
    this.finished = false;
    this.events = [];
    this.feed = [];
    this.queue = [];
    this.cursor = 0;
    this.fanSeq = 0;
    this.chatCount = this.live.baseChatCount || 0;
    this.score = this.clockType === 'football' ? { home: 0, away: 0 } : { ...this.live.anchorScore };
    this.setInfo = this.live.anchorSet ? { ...this.live.anchorSet } : null;
    this.inning = this.live.anchorInning || null;
    this.ticker = this.live.ticker || '';
    this.updatedAt = Date.now();
    this.duplicateDropped = 0;
    this.dedupe = new EventDeduplicator();
    // v2.5.2 — 동기화 중계 큐: 한 프레임에 몰린 이벤트를 한 건씩 꺼내며 반영
    this.clockEnded = false;
    this._inProcess = false;
    this.burstSeq = 0;
    this.sync = new LiveSyncQueue({
      sport: this.clockType,
      apply: (payload, meta) => this.applySyncPayload(payload, meta),
      onState: (st) => {
        if (this.match && ui.route && ui.route.name === 'match' && ui.route.id === this.match.id) updateSyncIndicator(this);
        if (st.pending === 0 && this.clockEnded && !this.finished && !this._inProcess) {
          this.finished = true;
          this.playing = false;
          finishLiveRoom(this);
        }
      },
      onBatchEnd: (reason) => this.afterSyncBatch(reason),
    });
  }

  init() {
    this.queue = buildQueueSync(this.match);
    this.prefill();
    return this;
  }

  /** 이번 반영으로 홈/원정 중 어느 쪽 숫자가 바뀌었는지 비교하기 위한 스냅샷 */
  _syncSideSnapshot() {
    const m = this.match;
    const pd = m.live ? periodData(m, this) : null;
    return {
      home: JSON.stringify([this.score.home, this.setInfo ? this.setInfo.home : null, pd ? pd.home : null]),
      away: JSON.stringify([this.score.away, this.setInfo ? this.setInfo.away : null, pd ? pd.away : null]),
    };
  }

  /** v2.5.2 — 동기화 큐가 꺼낸 항목(또는 주입 이벤트) 1건을 state와 DOM에 함께 반영한다. */
  applySyncPayload(payload, meta = {}) {
    if (!payload) return;
    const beforeSnap = meta.batch ? null : this._syncSideSnapshot();
    if (payload.kind === 'ev' && payload.ev) this.fireEvent(payload.ev, false);
    else if (payload.kind === 'item' && payload.item) this.handleItem(payload.item, false);
    else if (payload.ev) this.fireEvent(payload.ev, false);
    if (this.finished) {
      if (meta.batch || this._inProcess) return; // 묶음 처리 중·tick 내부에서는 마지막에 한 번만 전환
      finishLiveRoom(this);
      return;
    }
    if (meta.batch) return;
    let flags = null;
    if (beforeSnap) {
      const afterSnap = this._syncSideSnapshot();
      flags = { home: beforeSnap.home !== afterSnap.home, away: beforeSnap.away !== afterSnap.away };
    }
    updateLiveDom(this, { source: 'queue', flags });
    syncControls(this);
  }

  /** 스냅(묶음 반영)이 끝나면 DOM을 한 번만 갱신한다. */
  afterSyncBatch(reason) {
    if (this.finished) {
      finishLiveRoom(this);
      return;
    }
    updateLiveDom(this, { source: 'snap', snap: reason });
    syncControls(this);
  }

  /** 실기기 체감용 '묶음 수신 (3연속)' — 득점/이벤트를 한꺼번에 큐에 투입한다. */
  pushBurst(count = 3) {
    const evs = buildBurstEvents(this, count);
    const payloads = evs.map((ev) => ({ kind: 'ev', ev }));
    return this.sync.enqueue(payloads);
  }

  ctx() {
    const m = this.match;
    const h = TEAMS[m.homeId];
    const a = TEAMS[m.awayId];
    return {
      home: h.name,
      away: a.name,
      homeShort: h.short,
      awayShort: a.short,
      league: m.leagueName,
      scoreText: liveScoreText(this.score, m),
    };
  }

  prefill() {
    while (this.cursor < this.queue.length && this.queue[this.cursor].at <= this.clock) {
      const item = this.queue[this.cursor++];
      this.handleItem(item, true);
      if (this.finished) break;
    }
    this.updatedAt = Date.now();
  }

  handleItem(item, isPrefill) {
    if (item.kind === 'event') this.fireEvent(item.ev, isPrefill);
    else if (item.kind === 'fan') this.pushFan(item.chat, isPrefill);
    else this.pushMe(item.chat, isPrefill);
  }

  fireEvent(ev, isPrefill) {
    if (!this.dedupe.isNew(ev)) {
      this.duplicateDropped += 1;
      return;
    }
    const before = { ...this.score };
    if (this.clockType === 'football') {
      applyGoalToScore(ev, this.score);
    } else {
      if (ev.scoreAfter) this.score = { home: ev.scoreAfter.home, away: ev.scoreAfter.away };
      if (ev.setPoints) this.setInfo = { setNo: ev.setNo, home: ev.setPoints.home, away: ev.setPoints.away };
      if (ev.inningLabel) this.inning = ev.inningLabel;
    }
    this.events.push(ev);
    const label = eventLabel(this.clockType, ev);
    const ctx = this.ctx();
    const isFull = ev.type === 'FullTime' || ev.type === EVENT.FULL;
    if (isFull) {
      if (this.score.home > this.score.away) ctx.winnerName = TEAMS[this.match.homeId].name;
      else if (this.score.away > this.score.home) ctx.winnerName = TEAMS[this.match.awayId].name;
    }
    const scoring = isScoringEvent(this.clockType, ev);
    if (!ev.silent) {
      const text = sportCommentary(this.clockType, ev, ctx);
      // v3.0.7 — ev 를 함께 담아 홈 카드 2줄째용 짧은 한 줄(축구 이벤트 헤드라인 등)을 바로 만들고,
      //          새 멘트가 올라오면 홈 카드가 열려 있는 경우 2줄째도 즉시 교체한다
      this.feed.push({ kind: 'ai', id: `ai_${ev.id || this.events.length}`, text, label, eventId: ev.id || '', ev });
      syncHomeFeedAiLine(this.match);
    }
    if (scoring) {
      this.ticker = sportTicker(this.clockType, ev, this.score, ctx);
      if (!ev.silent) {
        const notice = sportNotice(this.clockType, ev, this.score, ctx);
        if (notice) this.feed.push({ kind: 'system', id: `sys_${ev.id || this.events.length}`, text: notice });
      }
      if (!isPrefill) this.notifyScore(ev);
    }
    this.updatedAt = Date.now();
    if (isFull) {
      this.finished = true;
      this.playing = false;
      if (ev.at != null) this.clock = Math.min(this.live.endClock, Math.max(this.clock, ev.at));
      if (!isPrefill) this.notifyEnd();
    }
  }

  pushFan(chat, isPrefill) {
    this.fanSeq += 1;
    this.feed.push({ kind: 'fan', id: `fan_${this.match.id}_${this.fanSeq}`, user: chat.user, side: chat.side, text: chat.text });
    if (!isPrefill) this.chatCount += 1;
  }

  pushMe(chat, isPrefill) {
    this.feed.push({ kind: 'me', id: chat.id, user: state.nickname, text: chat.text, at: chat.at });
    if (!isPrefill) this.chatCount += 1;
  }

  notifyScore(ev) {
    // v3.3.12 — 종(관심 경기) 켠 경기만 알림음·푸시 (종 안 붙인 경기 조용히 갱신)
    if (!liveAlertTarget(this.match.id) || !state.settings.goal) return;
    const m = this.match;
    const ctx = this.ctx();
    const notice = sportNotice(this.clockType, ev, this.score, ctx) || '';
    // v2.8.2 — 제목(스코어)과 본문이 같은 점수를 두 번 적지 않게 본문에서 스코어 반복을 뺀다
    const sc = `${this.score.home} : ${this.score.away}`;
    let body = notice.split(sc).join(' ').replace(/\s*·\s*$/, '').replace(/\s{2,}/g, ' ').trim();
    // v3.0.2 — 득점 알림은 알림함에 저장하지 않는다 (폰 푸시·알림음만)
    fireMatchPush('goal', m, `${TEAMS[m.homeId].short} ${this.score.home} : ${this.score.away} ${TEAMS[m.awayId].short}`, body);
  }

  notifyEnd() {
    if (!liveAlertTarget(this.match.id) || !state.settings.end) return;
    const m = this.match;
    // v3.0.2 — 경기 종료 알림도 알림함에 저장하지 않는다 (폰 푸시·알림음만)
    fireMatchPush('end', m, '경기 종료', `${TEAMS[m.homeId].name} ${this.score.home} : ${this.score.away} ${TEAMS[m.awayId].name}`);
    // 경기가 끝나면 내 예상 채점 결과를 팬 · 활동 알림으로 남긴다
    try {
      syncMyGradeNotifications();
    } catch (err) {
      /* 채점 동기화 실패는 경기 종료 처리에 영향을 주지 않는다 */
    }
  }

  tick(dtSec) {
    if (!this.playing || this.finished) return;
    this.clock = Math.min(this.live.endClock, this.clock + dtSec * this.speed * this.rate);
    this.processDue();
  }

  // v2.5.2 — 같은 프레임에 여러 항목이 밀려 들어오면(burst) 곧바로 다 반영하지 않고
  // LiveSyncQueue 에 넣어 한 건씩 꺼내며 반영한다. (큐가 비어 있으면 첫 건만 즉시 반영)
  processDue(opts = {}) {
    if (opts.direct) {
      // '다음 이벤트' 스텝: 큐를 거치지 않고 즉시 반영한다
      while (this.cursor < this.queue.length && this.queue[this.cursor].at <= this.clock) {
        const item = this.queue[this.cursor++];
        this.handleItem(item, false);
        if (this.finished) {
          this.cursor = this.queue.length;
          break;
        }
      }
    } else {
      const due = [];
      while (this.cursor < this.queue.length && this.queue[this.cursor].at <= this.clock) due.push(this.queue[this.cursor++]);
      if (due.length) {
        this._inProcess = true;
        try {
          this.sync.enqueue(
            due.map((item) => ({
              kind: 'item',
              item,
              key: !!(item.kind === 'event' && (isScoringEvent(this.clockType, item.ev) || item.ev.type === 'FullTime' || item.ev.type === EVENT.FULL)),
            }))
          );
        } finally {
          this._inProcess = false;
        }
      }
    }
    if (this.clock >= this.live.endClock && !this.finished) {
      this.clockEnded = true;
      // FullTime 등 큐에 남은 항목이 있으면 큐가 비워진 뒤에 종료 처리한다
      if (!this.sync || this.sync.pending() === 0) {
        this.finished = true;
        this.playing = false;
      }
    }
  }

  nextEvent() {
    if (this.finished) return false;
    if (this.sync && this.sync.pending() > 0) this.sync.snap('next');
    let idx = this.cursor;
    while (idx < this.queue.length && this.queue[idx].kind !== 'event') idx += 1;
    if (idx >= this.queue.length) return false;
    const target = this.queue[idx].at;
    this.clock = Math.max(this.clock, target);
    this.processDue({ direct: true });
    return true;
  }
}

function buildQueueSync(match) {
  const live = match.live;
  const items = [];
  let eIdx = 0;
  if (live.clockType === 'football') {
    const fixtureMeta = live.apiFixture || {};
    let prevAt = -1;
    for (const raw of live.rawEvents) {
      const ev = normalizeApiEvent(raw, fixtureMeta);
      let at = (ev.minute != null ? ev.minute : 0) * 60 + (ev.extra ? ev.extra * 60 : 0);
      if (at <= prevAt) at = prevAt + 1;
      prevAt = at;
      ev.at = at;
      items.push({ kind: 'event', at, order: eIdx++, ev });
    }
  } else {
    for (const ev of live.events) items.push({ kind: 'event', at: ev.at, order: eIdx++, ev: { ...ev } });
  }
  (live.fans || []).forEach((f, i) => items.push({ kind: 'fan', at: f.at, order: 100000 + i, chat: f }));
  const mine = state.myChats[match.id] || [];
  mine.forEach((m, i) => items.push({ kind: 'me', at: typeof m.at === 'number' ? m.at : 0, order: 200000 + i, chat: m }));
  items.sort((a, b) => a.at - b.at || a.order - b.order);
  return items;
}

// -----------------------------------------------------------------------------
// 4-b. v2.5.2 — 묶음 수신 테스트용 이벤트 3건 생성
//   · 현재 시점(sim.clock, sim.score)에서 이어지는 득점 3건을 순서대로 만든다.
//   · 0ms에 한꺼번에 LiveSyncQueue.enqueue(...) 로 들어가 1건씩 간격을 두고 반영된다.
//   · 12-30 API-Sports 실데이터 연결 시에도 같은 payload 모양({ kind:'ev', ev })을 그대로 쓴다.
// -----------------------------------------------------------------------------
let burstSeq = 0;
function buildBurstEvents(sim, count = 3) {
  const ct = sim.clockType;
  const m = sim.match;
  const out = [];
  const tag = `${m.id}-${++burstSeq}`;
  const endClock = Number(sim.live.endClock) || 0;
  const at = Math.max(0, Math.min(Math.max(0, endClock - 2), Math.round(sim.clock)));
  let h = Number(sim.score.home) || 0;
  let a = Number(sim.score.away) || 0;

  if (ct === 'basketball') {
    const plan = [
      { type: 'Basket3', side: 'home', player: '김선형', points: 3, assist: '워니' },
      { type: 'Basket2', side: 'away', player: '오누아쿠', points: 2 },
      { type: 'Basket2', side: 'home', player: '워니', points: 2, assist: '김형빈' },
    ];
    for (let i = 0; i < count; i++) {
      const p = plan[i % plan.length];
      if (p.side === 'home') h += p.points;
      else a += p.points;
      out.push({
        id: `burst-${tag}-${i}`,
        at: Math.min(Math.max(0, endClock - 1), at + i),
        type: p.type,
        side: p.side,
        player: p.player,
        assist: p.assist || '',
        points: p.points,
        scoreAfter: { home: h, away: a },
      });
    }
  } else if (ct === 'volleyball') {
    const s0 = sim.setInfo || { setNo: 1, home: 0, away: 0 };
    let ph = Number(s0.home) || 0;
    let pa = Number(s0.away) || 0;
    const plan = [
      { side: 'home', detail: 'spike', player: '김연경' },
      { side: 'away', detail: 'block', player: '양효진' },
      { side: 'home', detail: 'ace', player: '이원정' },
    ];
    for (let i = 0; i < count; i++) {
      const p = plan[i % plan.length];
      if (p.side === 'home') ph += 1;
      else pa += 1;
      out.push({
        id: `burst-${tag}-${i}`,
        at: Math.round((sim.clock + i * 0.2) * 10) / 10,
        type: 'Rally',
        side: p.side,
        player: p.player,
        detail: p.detail,
        points: 1,
        setNo: s0.setNo,
        setPoints: { home: ph, away: pa },
        scoreAfter: { ...sim.score },
      });
    }
  } else if (ct === 'football') {
    const minute = Math.min(90, Math.max(1, Math.floor(sim.clock / 60)));
    const plan = [
      { side: 'home', player: '무고사', assist: '제르소' },
      { side: 'away', player: '린가드', assist: '기성용' },
      { side: 'home', player: '제르소', assist: '무고사' },
    ];
    for (let i = 0; i < count; i++) {
      const p = plan[i % plan.length];
      out.push({
        id: `burst-${tag}-${i}`,
        minute: Math.min(90, minute + i),
        extra: null,
        type: EVENT.GOAL,
        detail: 'normal',
        side: p.side,
        player: p.player,
        assist: p.assist,
      });
    }
  } else {
    const inning = sim.inning || '9회초';
    const plan = [
      { type: 'Hit', detail: 'single', side: 'home', player: '홍창기', points: 1 },
      { type: 'Homerun', side: 'away', player: '오스틴', points: 2 },
      { type: 'Hit', detail: 'double', side: 'home', player: '문성주', points: 1 },
    ];
    for (let i = 0; i < count; i++) {
      const p = plan[i % plan.length];
      if (p.side === 'home') h += p.points;
      else a += p.points;
      out.push({
        id: `burst-${tag}-${i}`,
        type: p.type,
        detail: p.detail || '',
        side: p.side,
        player: p.player,
        points: p.points,
        inningLabel: inning,
        scoreAfter: { home: h, away: a },
      });
    }
  }
  return out;
}

// v3.1.0 — 실데이터(LIVE) 경기용 정적 시뮬레이터
//   API-Sports 스코어·시간을 그대로 보여 주고 자동으로 흐르지 않는다(다음 실행에서 새 스냅샷으로 통째로 교체).
function makeRealSim(match) {
  const live = match.live;
  const hShort = TEAMS[match.homeId] ? TEAMS[match.homeId].short : '';
  const aShort = TEAMS[match.awayId] ? TEAMS[match.awayId].short : '';
  const feed = [
    { kind: 'ai', real: true, id: `real-${match.id}-ticker`, label: '', text: live.ticker },
    { kind: 'system', id: `real-${match.id}-src`, text: '실시간 중계' },
  ];
  const sim = {
    match,
    live,
    real: true,
    clockType: live.clockType,
    rate: 0,
    clock: live.startClock || 0,
    speed: 0,
    playing: false,
    finished: false,
    events: [],
    feed,
    queue: [],
    cursor: 0,
    fanSeq: 0,
    chatCount: 0,
    score: { ...live.anchorScore },
    setInfo: live.anchorSet ? { ...live.anchorSet } : null,
    inning: live.anchorInning || null,
    ticker: live.ticker || '',
    infoLine: live.infoLine || '',
    updatedAt: Date.now(),
    duplicateDropped: 0,
    sync: { pending: () => 0, destroy() {}, enqueue() { return 0; }, snap() {}, stats() { return null; } },
    ctx() {
      return {
        home: TEAMS[match.homeId].name,
        away: TEAMS[match.awayId].name,
        homeShort: hShort,
        awayShort: aShort,
        league: match.leagueName,
        scoreText: `${hShort} ${sim.score.home} : ${sim.score.away} ${aShort}`,
      };
    },
    tick() {},
    nextEvent() { return false; },
    pushBurst() { return 0; },
  };
  return sim;
}

function ensureSim(match) {
  const existing = simStore[match.id];
  if (existing) return existing;
  if (match.real) {
    const sim = makeRealSim(match);
    simStore[match.id] = sim;
    return sim;
  }
  // v3.3.52 — 샘플(비실데이터) 진행 경기: init() → prefill → fireEvent → syncHomeFeedAiLine → feedLiveAiLine → ensureSim 재진입 시
  //   아직 simStore 에 없으면 같은 경기를 또 만들어 무한 재귀(RangeError)가 났다 → 만들자마자 먼저 등록해 재진입을 끊는다
  const sim = new LiveSim(match);
  simStore[match.id] = sim;
  sim.init();
  return sim;
}

// 시뮬레이션을 새로 만들 때 기존 동기화 큐 타이머를 정리한다
function destroySim(id) {
  const old = simStore[id];
  if (old && old.sync && typeof old.sync.destroy === 'function') old.sync.destroy();
}

// v2.5.2 — 경기 종료가 동기화 큐에서 반영됐을 때만 결과 리포트로 전환한다.
function finishLiveRoom(sim) {
  if (!sim || !sim.match) return;
  if (ui.activeSimId !== sim.match.id) return;
  ui.activeSimId = null;
  ui.rafId = 0;
  render();
}

// 동기화 대기 표시: '동기화 중 (대기 N건)' — 큐에 남은 건수가 있을 때만 작게 표시
function updateSyncIndicator(sim) {
  const el = $('liveSync');
  if (!el) return;
  const n = sim && sim.sync ? sim.sync.pending() : 0;
  if (n > 0) {
    el.hidden = false;
    el.textContent = `동기화 중 (대기 ${n}건)`;
  } else {
    el.hidden = true;
    el.textContent = '';
  }
  const board = el.closest ? el.closest('[data-testid="live-scoreboard"]') : null;
  if (board) board.dataset.syncPending = String(n);
}

function popScoreNum(el) {
  if (!el) return;
  el.classList.remove('is-pop');
  void el.offsetWidth;
  el.classList.add('is-pop');
}

// 구간별 점수표(2줄 스트립) + 통계 탭 상세 표에서 이번에 값이 바뀐 구간 셀만 부드럽게 강조한다.
function flashSyncCells(pd, sideFlags) {
  if (!pd || pd.cur == null || pd.cur < 0) return;
  const mark = (el) => {
    if (!el) return;
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
  };
  const strip = $('periodStrip');
  if (strip) {
    strip.querySelectorAll(`[data-i="${pd.cur}"]`).forEach((el) => {
      if (el.classList.contains('ps-h')) mark(el);
      else if (el.classList.contains('ps-n') && sideFlags[el.dataset.side]) mark(el);
    });
  }
  const detail = $('statsBody');
  if (detail) {
    detail.querySelectorAll(`[data-i="${pd.cur}"]`).forEach((el) => {
      if (el.classList.contains('pd-h')) mark(el);
      else if (el.classList.contains('pd-n') && sideFlags[el.dataset.side]) mark(el);
    });
  }
}

// v3.3.17 — 하프타임 표기 통일: 축구·농구가 하프타임 휴식이면 시간 배지·상세 시계·간단 모드를 모두 '하프타임' 하나로
//   · 근거: 서버 시계(realClock) · 상태 코드(realStatusShort=HT) · 스냅샷 시계(snap.clock)
//   · 배구에는 하프타임이 없다
const HALFTIME_LABEL = '하프타임';
function isHalftimeMatch(m, snap) {
  if (!m || m.sport === 'volleyball') return false;
  if (isHalftimeClockText(m.realClock) || isHalftimeClockText(m.realStatusShort)) return true;
  if (snap && isHalftimeClockText(snap.clock)) return true;
  return false;
}
function liveClockText(sim) {
  switch (sim.clockType) {
    case 'football': {
      // v3.3.17 — 실데이터 축구는 서버 시계(realClock: "77'" · "45'+9'" · 하프타임)를 그대로 쓴다
      //   (전에는 clock_sec 로 '77:00' · 추가시간은 '00:00' 이 나오던 것을 바로잡음)
      if (sim.real) {
        const rc = String((sim.match && sim.match.realClock) || '').trim();
        if (isHalftimeClockText(rc)) return HALFTIME_LABEL;
        if (rc) return rc;
      }
      const total = Math.max(0, Math.floor(sim.clock));
      return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
    }
    case 'basketball': {
      // v3.2.9 — 실데이터(LIVE)는 서버 표기(realClock: '4Q 07:00' · '연장 03:20' · '하프타임')를 그대로 쓴다.
      //   (기존 basketballClock 은 4쿼터까지만 표현해 연장·하프타임을 '4Q 12:00' 처럼 잘못 보여 줬다)
      // v3.3.17 — 서버가 '2Q 0:00' 등으로 줘도 하프타임 휴식이면 '하프타임'
      if (sim.real) {
        const rc = sim.match && sim.match.realClock;
        if (rc) return isHalftimeClockText(rc) ? HALFTIME_LABEL : rc;
      }
      if (sim.finished) return '경기 종료';
      return basketballClock(sim.clock);
    }
    case 'volleyball': {
      if (sim.finished) return '경기 종료';
      const s = sim.setInfo || { setNo: 1, home: 0, away: 0 };
      return `${s.setNo}세트 · ${s.home} : ${s.away}`;
    }
    case 'baseball': {
      if (sim.finished) return '경기 종료';
      return sim.inning || '';
    }
    case 'hockey': {
      // v3.3.26 — NHL 실데이터 시계(1P 12:34 · OT 2:44 · 승부차기 · 종료)
      if (sim.finished) return '경기 종료';
      return sim.real ? String((sim.match && sim.match.realClock) || '') : '';
    }
    default:
      return '';
  }
}
// v3.3.14 — 경기방 상단 스코어보드: 배구 진행 중이면 큰 숫자 = 현재 세트 점수 · 시계줄 = '1세트 · 세트 0 : 0'
function liveBoardScoreTexts(sim) {
  const m = (sim && sim.match) || {};
  if (m.sport === 'volleyball' && !sim.finished) {
    const s = sim.setInfo || { setNo: 1, home: 0, away: 0 };
    return { home: String(s.home), away: String(s.away) };
  }
  return { home: String(sim.score.home), away: String(sim.score.away) };
}
function liveBoardClockText(sim) {
  const m = (sim && sim.match) || {};
  if (m.sport === 'volleyball' && !sim.finished) {
    const s = sim.setInfo || { setNo: 1, home: 0, away: 0 };
    return `${s.setNo}세트 · 세트 ${sim.score.home} : ${sim.score.away}`;
  }
  return liveClockText(sim);
}

function liveSnapshot(match) {
  const sim = simStore[match.id];
  if (sim) {
    return {
      home: sim.score.home,
      away: sim.score.away,
      clock: liveClockText(sim),
      finished: sim.finished,
      ticker: sim.ticker,
      chatCount: sim.chatCount,
    };
  }
  const ls = match.live;
  let clock = '';
  if (ls.clockType === 'football') {
    // v3.3.17 — 축구는 서버 시계를 그대로: 하프타임 → '하프타임' · "77'" · "45'+9'" (전에는 '00:00' 이 나오던 추가시간)
    if (match.real && isHalftimeClockText(match.realClock)) clock = HALFTIME_LABEL;
    else if (match.real && match.realClock) clock = match.realClock;
    else {
      const t = Math.floor(ls.startClock);
      clock = `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
    }
  } else if (ls.clockType === 'basketball') clock = match.realClock ? (isHalftimeClockText(match.realClock) ? HALFTIME_LABEL : match.realClock) : basketballClock(ls.startClock);
  else if (ls.clockType === 'volleyball') clock = `${ls.anchorSet.setNo}세트 · ${ls.anchorSet.home} : ${ls.anchorSet.away}`;
  else if (ls.clockType === 'hockey') clock = match.real ? (match.realClock || ls.ticker || '') : (ls.ticker || '');
  else clock = ls.anchorInning || '';
  return { home: ls.anchorScore.home, away: ls.anchorScore.away, clock, finished: false, ticker: ls.ticker, chatCount: ls.baseChatCount };
}

function effectiveStatus(match) {
  if (match.status === 'live') {
    const sim = simStore[match.id];
    if (sim && sim.finished) return 'finished';
    return 'live';
  }
  return match.status;
}

function finishedData(match) {
  if (match.status === 'finished') {
    const r = match.result;
    return {
      score: r.score,
      summary: r.summary,
      stats: r.stats,
      keyPlayers: r.keyPlayers,
      highlight: r.highlight,
    };
  }
  const sim = simStore[match.id];
  const score = sim ? { ...sim.score } : { ...match.live.anchorScore };
  const h = TEAMS[match.homeId];
  const a = TEAMS[match.awayId];
  const rows = sim ? liveStatsRows(match, sim).rows : [];
  const tally = new Map();
  if (sim) {
    for (const ev of sim.events) {
      if (!ev.player) continue;
      let pts = 0;
      if (sim.clockType === 'football') pts = ev.type === EVENT.GOAL && ev.detail !== 'missed_penalty' ? 1 : 0;
      else if (sim.clockType === 'basketball') pts = ['Basket2', 'Basket3', 'FreeThrow'].includes(ev.type) ? Number(ev.points) || 0 : 0;
      else if (sim.clockType === 'volleyball') pts = ev.type === 'Rally' && (ev.detail === 'ace' || ev.detail === 'block') ? 1 : 0;
      else if (sim.clockType === 'baseball') pts = ev.type === 'Homerun' ? Number(ev.points) || 1 : ev.type === 'Hit' && Number(ev.points) > 0 ? Number(ev.points) : 0;
      if (pts > 0) {
        const cur = tally.get(ev.player) || { name: ev.player, teamId: ev.side === 'home' ? match.homeId : match.awayId, pts: 0, note: '' };
        cur.pts += pts;
        if (ev.type === 'Homerun') cur.note = '홈런';
        tally.set(ev.player, cur);
      }
    }
  }
  const unitWord = match.sport === 'football' ? '골' : match.sport === 'baseball' ? '타점' : '득점';
  const keyPlayers = [...tally.values()]
    .sort((x, y) => y.pts - x.pts)
    .slice(0, 3)
    .map((p, i) => ({ teamId: p.teamId, name: p.name, line: p.note ? `${p.pts}${unitWord} · ${p.note}` : `${p.pts}${unitWord}`, tag: i === 0 ? 'MVP' : '' }));
  if (!keyPlayers.length) keyPlayers.push({ teamId: match.homeId, name: h.short, line: '주요 기록 없음', tag: '' });
  const winner = score.home > score.away ? h.name : score.away > score.home ? a.name : '';
  return {
    score,
    summary: winner ? `${winner}이(가) ${score.home > score.away ? h.short : a.short} ${Math.max(score.home, score.away)} : ${Math.min(score.home, score.away)}로 이겼습니다.` : `양 팀이 ${score.home} : ${score.away}로 비겼습니다.`,
    stats: rows,
    keyPlayers,
    highlight: { title: `${h.short} vs ${a.short} 하이라이트`, duration: '', channel: `${match.leagueName} 공식 채널`, query: `${match.leagueName} ${h.name} ${a.name} 하이라이트` },
  };
}

function highlightUrl(hl) {
  const q = hl.query || hl.title;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

// -----------------------------------------------------------------------------
// 5. 알림 (v3.0.2 — 경기 푸시알림과 팬 · 활동 알림 완전 분리)
//    · 경기 푸시 알림(시작·득점·종료) : 알림함(notificationLog)에 저장 0건. 폰 푸시·알림음으로만
//    · 팬 · 활동 알림(알림함)         : fanPred · myGrade · newFan 3종 · 최근 20건 · 본인 설정(state.v3.fanNotifPrefs)
// -----------------------------------------------------------------------------
function normalizeFanNotifPrefs(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    fanPred: r.fanPred !== false,
    myGrade: r.myGrade !== false,
    newFan: r.newFan !== false,
  };
}
function fanNotifPrefOn(kind) {
  if (!FAN_NOTIF_KINDS.includes(kind)) return false;
  const p = (state.v3 && state.v3.fanNotifPrefs) || FAN_NOTIF_PREF_DEFAULT;
  return p[kind] !== false;
}
// 알림함에 보이는 알림 — 꺼 둔 항목은 목록·배지 카운트에서 제외
function fanNotifications() {
  return (state.notificationLog || []).filter((n) => n && FAN_NOTIF_KINDS.includes(n.kind) && fanNotifPrefOn(n.kind));
}
function unreadCount() {
  return fanNotifications().filter((n) => !n.read).length;
}
// 팬 · 활동 알림 추가 — 최대 20건 상한(slice(0, 20)) · 끈 항목은 생성하지 않는다 · 중복 키 방지
function pushFanNotification(kind, data = {}) {
  if (!FAN_NOTIF_KINDS.includes(kind)) return null;
  if (!fanNotifPrefOn(kind)) return null;
  if (!state.v3.fanNotifPrefs || typeof state.v3.fanNotifPrefs !== 'object') state.v3.fanNotifPrefs = normalizeFanNotifPrefs(state.v3.fanNotifPrefs);
  const seen = Array.isArray(state.v3.fanNotifSeen) ? state.v3.fanNotifSeen : (state.v3.fanNotifSeen = []);
  const key = data.key ? String(data.key) : '';
  if (key && seen.includes(key)) return null;
  if (key) {
    seen.unshift(key);
    if (seen.length > 100) seen.length = 100;
  }
  const item = {
    id: `fn-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    kind,
    type: kind,
    at: Date.now(),
    read: false,
    matchId: null,
    fanId: '',
    title: '',
    body: '',
    ...data,
  };
  delete item.key;
  state.notificationLog = [item, ...(state.notificationLog || [])].slice(0, FAN_NOTIF_MAX);
  saveState();
  updateHeaderBadge();
  if (ui.sheet && ui.sheet.type === 'notif') renderSheet();
  return item;
}
// 경기 푸시 알림 — 저장하지 않는다. 폰 푸시(Notification) + 알림음(Web Audio) + 진동으로만 한 번 울리고 끝
const MATCH_PUSH_LOG = [];
function fireMatchPush(type, match, title, body = '') {
  const key = type === 'start' || type === 'goal' || type === 'end' ? type : '';
  if (key && !state.settings[key]) return { type, skipped: true, pushed: false, sounded: false, vibrated: false };
  let sounded = false;
  try {
    if (feedSoundOn()) sounded = !!playFeedChime({ type, title, body });
  } catch (err) {
    sounded = false;
  }
  let vibrated = false;
  try {
    if (navigator.vibrate) {
      navigator.vibrate(type === 'goal' ? 180 : 120);
      vibrated = true;
    }
  } catch (err) {
    vibrated = false;
  }
  let pushed = false;
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(`[팀룩 스포츠] ${title}`, {
        body: `${title}${body ? ` · ${body}` : ''}`,
        icon: './icons/icon-192.png?v=3.3.64',
        badge: './icons/badge-96.png?v=3.3.64',
        tag: `match-${type}-${match ? match.id : ''}`,
      });
      pushed = true;
    }
  } catch (err) {
    pushed = false;
  }
  // 디버그·검증용 메모리 기록 (localStorage 저장 ✗)
  MATCH_PUSH_LOG.unshift({ type, matchId: match ? match.id : '', title, body, at: Date.now(), pushed, sounded, vibrated });
  if (MATCH_PUSH_LOG.length > 30) MATCH_PUSH_LOG.length = 30;
  if (shell) shell.dataset.matchPush = String(Number(shell.dataset.matchPush || 0) + 1);
  return { type, skipped: false, pushed, sounded, vibrated };
}

// -----------------------------------------------------------------------------
// 5-b. v3.2.7 — 폰 백그라운드 알림 (Web Push · VAPID + Service Worker)
//   · Worker(v1.4.0) /push/subscribe · /push/unsubscribe · /push/test
//   · 알림 권한 허용 → pushManager.subscribe → 구독 저장. 종(관심 경기)·항목별 ON/OFF 를 서버 matchIds·prefs 로 동기화
// -----------------------------------------------------------------------------
function normalizePushState(raw, dflt) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const base = dflt && typeof dflt === 'object' ? dflt : { enabled: false, allLive: false, endpoint: '', subscribedAt: 0, lastTestAt: 0, lastTestResult: '' };
  return {
    enabled: r.enabled === true,
    allLive: false, // v3.3.12 — 전체 경기 알림(allLive) 완전 잠금: 저장값이 true 여도 항상 false 로 정규화
    endpoint: typeof r.endpoint === 'string' ? r.endpoint.slice(0, 1024) : base.endpoint || '',
    subscribedAt: Number(r.subscribedAt) || 0,
    lastTestAt: Number(r.lastTestAt) || 0,
    lastTestResult: typeof r.lastTestResult === 'string' ? r.lastTestResult.slice(0, 80) : '',
  };
}
const PUSH = {
  publicKey: '',
  lastError: '',
  busy: false,
  syncing: 0,
  lastSyncAt: 0,
  lastSubscribeAt: 0,
  lastTest: null,
  // v3.2.8 — 브라우저 구독(pushManager.getSubscription()) 실제 상태
  subState: 'unknown', // 'unknown' | 'subscribed' | 'none' | 'unsupported'
  subEndpointTail: '',
  subCheckError: '',
  checkedAt: 0,
};
function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';
}
function pushPermission() {
  try { return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'; } catch (err) { return 'unsupported'; }
}
function pushConfiguredOn() {
  return !!(state.push && state.push.enabled === true);
}
function pushPermissionText() {
  const p = pushPermission();
  return p === 'granted' ? '허용됨' : p === 'denied' ? '차단됨' : p === 'default' ? '아직 안 물어봄' : '지원 안 함';
}
// v3.2.8 — 알림 연결 상태 한눈에 보기: 'connected' | 'needs-connect' | 'blocked' | 'off' | 'unsupported'
function pushUiState() {
  if (!pushSupported()) return 'unsupported';
  const perm = pushPermission();
  if (perm === 'denied') return 'blocked';
  if (perm === 'granted') {
    if (state.push && state.push.enabled === true && PUSH.subState !== 'none') return 'connected';
    return 'needs-connect';
  }
  return 'off';
}
function pushStateLabel() {
  const st = pushUiState();
  if (st === 'connected') return '연결됨';
  if (st === 'needs-connect') return PUSH.subState === 'subscribed' ? '미연결 · 기기 구독 있음' : '미연결';
  if (st === 'blocked') return '권한 차단됨';
  if (st === 'unsupported') return '지원 안 함';
  return '미연결';
}
function pushStatusText() {
  if (!pushSupported()) return '이 브라우저는 백그라운드 알림을 지원하지 않아요';
  const perm = pushPermission();
  if (perm === 'denied') return '권한 차단됨 · 브라우저 설정에서 알림을 허용해 주세요';
  if (perm === 'granted') {
    if (pushUiState() === 'connected') return '연결됨 · 알림 권한 허용됨';
    if (PUSH.subState === 'none') return '미연결 · 알림 권한은 허용됐는데 서버 구독이 없어요';
    if (PUSH.subState === 'subscribed') return '미연결 · 알림 권한 허용됨 · 이 기기 구독은 있지만 스위치가 꺼져 있어요';
    if (PUSH.subState === 'unsupported') return '미연결 · 이 브라우저는 백그라운드 알림을 지원하지 않아요';
    return '미연결 · 알림 권한은 허용됨 · 연결 상태 확인 중…';
  }
  if (perm === 'default') return '미연결 · 아직 알림 권한을 허용하지 않았어요';
  return '미연결 · 이 브라우저는 알림을 지원하지 않아요';
}
// v3.2.8 — 브라우저 구독(pushManager.getSubscription())을 실제로 확인해 상태를 갱신한다.
//   권한 granted 인데 서버 구독이 없는 경우를 MY 알림 설정 화면에 '백그라운드 알림 연결하기' 로 띄우기 위함.
//   상태가 바뀌었고 MY 화면이 열려 있으면 한 번만 다시 그린다(무한 렌더 없음).
async function refreshPushSubscriptionState() {
  if (!pushSupported()) {
    PUSH.subState = 'unsupported';
    return PUSH.subState;
  }
  const before = PUSH.subState;
  let next = 'unknown';
  try {
    let reg = swReg || (await navigator.serviceWorker.getRegistration());
    if (!reg) reg = await Promise.race([navigator.serviceWorker.ready, sleep(2500).then(() => null)]);
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    next = sub ? 'subscribed' : 'none';
    PUSH.subEndpointTail = sub ? String(sub.endpoint || '').slice(-16) : '';
    PUSH.subCheckError = '';
  } catch (err) {
    next = 'unknown';
    PUSH.subCheckError = String(err && err.message ? err.message : err).slice(0, 80);
  }
  PUSH.subState = next;
  PUSH.checkedAt = Date.now();
  if (before !== next && ui.route && ui.route.name === 'my' && !ui.sheet) render();
  return next;
}
// MY 화면을 그릴 때 구독 상태를 가볍게 다시 확인(4초에 한 번만)
function kickPushSubCheck() {
  if (!pushSupported()) return;
  if (!(ui.route && ui.route.name === 'my')) return;
  if (Date.now() - PUSH.checkedAt < 4000) return;
  refreshPushSubscriptionState();
}
function pushErrorMessage(code) {
  const c = String(code || '');
  if (c === 'unsupported') return '이 브라우저는 백그라운드 알림을 지원하지 않아요';
  if (c === 'denied') return '알림 권한이 차단됐어요 · 브라우저 설정에서 알림을 허용해 주세요';
  if (c === 'permission' || c === 'permission not granted') return '알림 권한을 허용해야 받을 수 있어요';
  if (c === 'busy') return '잠시 후 다시 눌러 주세요';
  if (c === 'not subscribed') return '구독 정보를 찾을 수 없어요 · 스위치를 꺼다 다시 켜 주세요';
  if (c === 'too fast — wait a moment') return '방금 보냈어요 · 잠시 뒤 다시 눌러 주세요';
  return `알림 연결에 실패했어요${c ? ` (${c.slice(0, 60)})` : ''}`;
}
function pushKeyBytes(base64String) {
  const s = String(base64String || '');
  const padding = '='.repeat((4 - (s.length % 4)) % 4);
  const base64 = (s + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}
async function pushFetchPublicKey() {
  try {
    const res = await fetch(`${LIVE_PUSH_PUBLIC_KEY_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (res && res.ok) {
      const data = await res.json();
      if (data && typeof data.key === 'string' && data.key.length >= 80) {
        PUSH.publicKey = data.key;
        return data.key;
      }
    }
  } catch (err) { /* 아래 공개키 사본 사용 */ }
  PUSH.publicKey = PUSH.publicKey || LIVE_PUSH_PUBLIC_KEY_FALLBACK;
  return PUSH.publicKey;
}
function pushPrefsPayload() {
  return { start: state.settings.start !== false, score: state.settings.goal !== false, finish: state.settings.end !== false };
}
async function pushGetRegistration() {
  if (!pushSupported()) return null;
  try {
    let reg = swReg || (await navigator.serviceWorker.getRegistration());
    if (!reg) reg = await registerServiceWorker();
    if (!reg) reg = await Promise.race([navigator.serviceWorker.ready, sleep(4000).then(() => null)]);
    return reg || null;
  } catch (err) {
    return null;
  }
}
async function pushPost(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  let data = null;
  try { data = await res.json(); } catch (err) { data = null; }
  if (!res.ok) {
    const e = new Error((data && data.error) || `http ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return data || {};
}
// 브라우저 구독 확인/생성 — 이미 있으면 재사용(같은 기기·같은 키)
async function pushEnsureSubscription() {
  const reg = await pushGetRegistration();
  if (!reg || !reg.pushManager) throw new Error('service worker not ready');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const key = await pushFetchPublicKey();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKeyBytes(key) });
  }
  return { reg, sub };
}
// v3.3.0 — 관심 경기 여러 개를 빠르게 켜고 꺼도 마지막 상태가 이기도록 구독 동기화를 직렬화한다(동시 POST 로 목록이 덮이는 경쟁 방지) · 관종 한도 500개(Worker v1.5.0 PUSH_MAX_MATCH_IDS)
let pushSyncChain = Promise.resolve();
function pushSyncSubscription() {
  const run = () => pushSyncSubscriptionNow();
  pushSyncChain = pushSyncChain.then(run, run);
  return pushSyncChain;
}
// 서버(KV push_subs)에 구독 + 종 켠 경기(matchIds) + 항목별 ON/OFF(prefs)를 동기화 · allLive 는 v3.3.12 부터 항상 false
async function pushSyncSubscriptionNow() {
  if (!state.push || state.push.enabled !== true) return { ok: false, skipped: true };
  if (!pushSupported()) return { ok: false, error: 'unsupported' };
  PUSH.syncing += 1;
  try {
    const { sub } = await pushEnsureSubscription();
    const data = await pushPost(LIVE_PUSH_SUBSCRIBE_URL, {
      subscription: sub.toJSON(),
      matchIds: (state.subscribedMatches || []).slice(0, 500),
      prefs: pushPrefsPayload(),
      allLive: false, // v3.3.12 — 전체 경기 알림 완전 잠금(서버에도 항상 false)
    });
    state.push.endpoint = sub.endpoint;
    state.push.subscribedAt = state.push.subscribedAt || Date.now();
    PUSH.lastError = '';
    PUSH.lastSyncAt = Date.now();
    PUSH.subState = 'subscribed';
    PUSH.subEndpointTail = String(sub.endpoint || '').slice(-16);
    PUSH.checkedAt = Date.now();
    saveState();
    return { ok: true, subscribers: data.subscribers };
  } catch (err) {
    PUSH.lastError = String(err && err.message ? err.message : err).slice(0, 120);
    return { ok: false, error: PUSH.lastError };
  } finally {
    PUSH.syncing -= 1;
  }
}
// 스위치 ON — 알림 권한 요청 → pushManager.subscribe → 서버 저장
async function pushEnable() {
  if (!pushSupported()) return { ok: false, error: 'unsupported' };
  if (PUSH.busy) return { ok: false, error: 'busy' };
  PUSH.busy = true;
  PUSH.lastError = '';
  try {
    let perm = pushPermission();
    if (perm === 'default') {
      try { perm = await Notification.requestPermission(); } catch (err) { perm = 'default'; }
    }
    if (perm !== 'granted') {
      PUSH.lastError = perm === 'denied' ? 'denied' : 'permission';
      return { ok: false, error: perm === 'denied' ? 'denied' : 'permission' };
    }
    state.push.enabled = true;
    saveState();
    const r = await pushSyncSubscription();
    if (!r.ok) {
      PUSH.lastError = String((r && r.error) || 'subscribe failed').slice(0, 120);
      state.push.enabled = false;
      saveState();
      return r;
    }
    return { ok: true };
  } catch (err) {
    state.push.enabled = false;
    saveState();
    PUSH.lastError = String(err && err.message ? err.message : err).slice(0, 120);
    return { ok: false, error: PUSH.lastError };
  } finally {
    PUSH.busy = false;
  }
}
// 스위치 OFF — 서버 구독 삭제 + 브라우저 구독 해제
async function pushDisable() {
  state.push.enabled = false;
  saveState();
  try {
    const reg = await pushGetRegistration();
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      const endpoint = sub.endpoint;
      try { await pushPost(LIVE_PUSH_UNSUBSCRIBE_URL, { endpoint }); } catch (err) { /* 서버 정리 실패해도 브라우저 구독은 해제 */ }
      try { await sub.unsubscribe(); } catch (err) { /* ignore */ }
    }
  } catch (err) { /* ignore */ }
  state.push.endpoint = '';
  PUSH.subState = 'none';
  PUSH.subEndpointTail = '';
  PUSH.lastError = '';
  PUSH.checkedAt = Date.now();
  saveState();
  return { ok: true };
}
// 테스트 알림 — 권한·구독을 준비하고 Worker /push/test 로 실제 백그라운드 푸시 1건 발송
async function pushSendTest() {
  if (!pushSupported()) return { ok: false, error: 'unsupported' };
  if (PUSH.busy) return { ok: false, error: 'busy' };
  PUSH.busy = true;
  try {
    let perm = pushPermission();
    if (perm === 'default') {
      try { perm = await Notification.requestPermission(); } catch (err) { perm = 'default'; }
    }
    if (perm !== 'granted') return { ok: false, error: perm === 'denied' ? 'denied' : 'permission' };
    const wasEnabled = state.push.enabled === true;
    state.push.enabled = true;
    saveState();
    let sub = null;
    try {
      ({ sub } = await pushEnsureSubscription());
    } catch (err) {
      if (!wasEnabled) { state.push.enabled = false; saveState(); }
      return { ok: false, error: String(err && err.message ? err.message : err).slice(0, 120) };
    }
    const sync = await pushSyncSubscription();
    if (!sync.ok) return sync;
    const data = await pushPost(LIVE_PUSH_TEST_URL, { endpoint: sub.endpoint });
    state.push.endpoint = sub.endpoint;
    state.push.lastTestAt = Date.now();
    state.push.lastTestResult = 'ok';
    saveState();
    PUSH.lastTest = { ok: true, at: Date.now(), status: data.status || 0 };
    return { ok: true, sent: !!data.sent, status: data.status || 0 };
  } catch (err) {
    PUSH.lastError = String(err && err.message ? err.message : err).slice(0, 120);
    state.push.lastTestAt = Date.now();
    state.push.lastTestResult = 'fail';
    saveState();
    PUSH.lastTest = { ok: false, at: Date.now(), error: PUSH.lastError };
    return { ok: false, error: PUSH.lastError };
  } finally {
    PUSH.busy = false;
  }
}
// 앱 시작 때: 켜 둔 백그라운드 알림이면 브라우저 구독을 확인하고 서버 구독 정보를 최신(관심 경기·항목)으로 맞춘다
async function pushResumeOnLoad() {
  if (!pushSupported()) {
    if (state.push) { state.push.enabled = false; saveState(); }
    PUSH.subState = 'unsupported';
    return;
  }
  if (!state.push || state.push.enabled !== true) {
    // v3.2.8 — 꺼져 있어도 브라우저 구독 상태는 확인해 둔다(권한 허용 + 구독 없음 → 연결하기 안내)
    if (swReg) refreshPushSubscriptionState();
    else setTimeout(() => { if (!PUSH.checkedAt) refreshPushSubscriptionState(); }, 1200);
    return;
  }
  try {
    const reg = await pushGetRegistration();
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    if (!sub) {
      state.push.enabled = false;
      state.push.endpoint = '';
      PUSH.subState = 'none';
      PUSH.checkedAt = Date.now();
      saveState();
      if (ui.route && ui.route.name === 'my' && !ui.sheet) render();
      return;
    }
    PUSH.subState = 'subscribed';
    PUSH.subEndpointTail = String(sub.endpoint || '').slice(-16);
    PUSH.checkedAt = Date.now();
    await pushSyncSubscription();
  } catch (err) { /* 조용히 유지 */ }
}
// 경기 카드 종(관심 경기) 변경 → 백그라운드 구독 matchIds 동기화
//   · 이미 켜 둔 경우: 서버 구독을 바로 갱신
//   · 꺼 둔 경우라도 알림 권한이 이미 허용돼 있으면 종을 켤 때 백그라운드 구독을 자동 연결한다
function pushOnBellChanged(turnedOn) {
  if (!state.push) return;
  if (state.push.enabled === true) {
    pushSyncSubscription();
    return;
  }
  if (turnedOn && pushSupported() && pushPermission() === 'granted') {
    state.push.enabled = true;
    saveState();
    pushSyncSubscription().then((r) => {
      if (!r || !r.ok) {
        state.push.enabled = false;
        saveState();
      }
      if (ui.route && ui.route.name === 'my' && !ui.sheet) render();
    });
  }
}

// -----------------------------------------------------------------------------
// 5-c. v3.2.7 — 포그라운드 실시간 변동 감지(30초 폴링) + 상단 슬라이드 팝업 + 알림음
//   · 첫 스냅샷은 저장만(미발송). 이후 (status, score.home, score.away) 변동이 있을 때만
//   · 관심 경기(종 켠 경기) 우선, 알림음 ON 이면 다른 경기 변동도 최대 3건까지 보여 준다
// -----------------------------------------------------------------------------
const LIVE_WATCH = {
  snapshot: null,
  timer: 0,
  intervalMs: 30000,
  liveIntervalMs: 5000,    // v3.3.38 — 진행 중 경기가 있으면 5초 (Workers Paid 초실시간 · 10초 → 5초 · 비진행/숨김 탭은 30초 유지)
  quietIntervalMs: 30000,  // v3.3.9 — 진행 중 경기 없음 → 30초
  lastCheckAt: 0,
  ticks: 0,
  hiddenSkips: 0,
  visBound: false,
  events: 0,
  popups: 0,
  pre30: 0, // v3.3.14 — 경기시작 30분 전 알림(관심 경기) 울린 횟수
  suppressed: 0, // v3.3.11 — 종 안 켠 경기 변동(소리·팝업 없이 점수·시계만 갱신한 횟수)
  lastEvents: [],
  castSeen: {}, // v3.3.31 — last_cast 경기 변수(퇴장·부상) 문장별 1회 알림 기록(경기ID|문장)
  redAlertAt: {}, // v3.3.31 — 같은 레드카드를 카드 집계·중계 문장 두 경로로 두 번 울리지 않게 시각 기록
};
const LIVE_POP_MAX = 3;
// v3.3.12 — 알림 대상 판정: 종(관심 경기 state.subscribedMatches)을 켠 경기만
//   · 백그라운드 푸시(Worker: sub.matchIds.includes(matchId))와 같은 기준 · 전체 경기 알림(allLive) 예외는 완전히 제거
//   · 종 안 붙인 경기는 소리·팝업 없이 조용히 점수·시계만 갱신한다
function liveAlertTarget(matchId) {
  return !!matchId && (state.subscribedMatches || []).includes(matchId);
}
const LIVE_POP_MS = 6500;
function liveScoreNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
// -----------------------------------------------------------------------------
// v3.3.31 — 종목별 똑똑한 실시간 알림 (점수 변동을 그대로 울리지 않는다)
//   · 축구 : 골 · 레드카드(퇴장) · 하프타임/연장 진입 · 부상·경기 변수(last_cast)
//   · 하키 : 골 · 연장/승부차기 진입 · 퇴장/부상 변수(last_cast)
//   · 야구 : 득점 · 연장(연장 이닝) 진입 · 퇴장/부상 변수(last_cast)
//   · 농구 : 쿼터 종료(1Q·2Q·3Q) · 하프타임 · 연장 진입 · 부상/퇴장 변수(last_cast) — 점수마다 울리지 않음
//   · 배구 : 세트 종료 · 5세트 진입 — 랠리 점수마다 울리지 않음
//   · 공통 : 경기 시작 30분 전·시작·종료는 그대로(관심 경기만) · 팝업에는 쿼터·세트 점수 한 줄
// -----------------------------------------------------------------------------
const LIVE_VAR_CAST_RE = /퇴장|레드카드|부상/;
const LIVE_RED_DEDUPE_MS = 5 * 60 * 1000; // 같은 레드카드(카드 집계 ↔ 중계 문장) 중복 알림 방지 창
function liveClockStr(m) {
  return String((m && m.clock) || '').replace(/\s+/g, ' ').trim();
}
function liveShortStr(m) {
  return String((m && m.status_short) || '').trim().toUpperCase();
}
function liveCastObj(c) {
  if (!c || typeof c !== 'object') return null;
  const x = String(c.x || '').replace(/\s+/g, ' ').trim();
  if (!x) return null;
  return { x: x.slice(0, 120), k: String(c.k || '').trim().toLowerCase(), t: String(c.t || '').trim(), s: String(c.s || '').trim() };
}
// v3.3.31 — 중계 1줄: 실시간 스냅샷의 last_cast 우선, 없으면 /casts.json 이 받아 둔 값
function liveCastOf(m) {
  if (!m) return null;
  const raw = liveCastObj(m.last_cast);
  if (raw) return raw;
  const c = LIVE_MATCHES.casts && LIVE_MATCHES.casts[m.id];
  return c ? liveCastObj(c) : null;
}
function liveCastIsVar(c) {
  if (!c) return false;
  return c.k === 'red' || LIVE_VAR_CAST_RE.test(c.x);
}
function liveCastIsRed(c) {
  if (!c) return false;
  return c.k === 'red' || /퇴장|레드카드/.test(c.x);
}
function liveCastKicker(c) {
  const x = String((c && c.x) || '');
  if (/부상/.test(x)) return '부상 변수';
  if (/퇴장|레드카드/.test(x) || (c && c.k === 'red')) return '퇴장';
  return '경기 변수';
}
// 축구 경고·퇴장 집계(공식 ESPN 카드 수) — 원본 레코드 cards 와 /casts.json 캐시 중 큰 값(뒤로 가지 않게)
function liveCardsOf(m) {
  const raw = m && m.cards;
  const cache = LIVE_MATCHES.cards && LIVE_MATCHES.cards[m.id];
  const red = (c, side) => Math.max(0, Math.floor(Number(c && c[side] && c[side].r) || 0));
  const home = Math.max(red(raw, 'home'), red(cache, 'home'));
  const away = Math.max(red(raw, 'away'), red(cache, 'away'));
  return { home, away, total: home + away };
}
function liveIsHalftime(m) {
  return isHalftimeClockText(liveClockStr(m)) || isHalftimeClockText(liveShortStr(m));
}
// v3.3.34 — 구간 종료 버저 시점 판정: 시계 0:00/00:00 · 종료 · End of 1st 같은 표기를 종료 단계로 본다
function periodBuzzerNow(m, clock) {
  const c = String(clock || '').trim();
  const sl = String((m && m.status_long) || '').replace(/\s+/g, ' ').trim();
  if (/(?:^|\D)0{1,2}:0{2}(?:\D|$)/.test(c)) return true;
  if (/종료/.test(c) || /종료\s*$/.test(sl)) return true;
  if (/end\s*of\s*(?:the\s*)?(?:1st|2nd|3rd|4th|first|second|third|fourth|quarter|period)/i.test(`${c} ${sl}`)) return true;
  return false;
}
function periodOrdinal(x) {
  const mm = /\b(1st|first|2nd|second|3rd|third|4th|fourth)\b/i.exec(String(x || ''));
  if (!mm) return 0;
  return { '1st': 1, first: 1, '2nd': 2, second: 2, '3rd': 3, third: 3, '4th': 4, fourth: 4 }[mm[1].toLowerCase()] || 0;
}
// 농구: 'HT'(하프타임) · 'OT'(연장) · 'Q1'~'Q4' · 'Q1E'/'Q3E'/'Q4E'(0:00 버저)
function bkbPeriodState(m) {
  const clock = liveClockStr(m);
  const short = liveShortStr(m);
  const slong = String((m && m.status_long) || '').replace(/\s+/g, ' ').trim();
  if (liveIsHalftime(m)) return 'HT';
  if (/^연장/.test(clock) || short === 'OT' || short === 'AOT' || /^연장/.test(short)) return 'OT';
  let q = 0;
  let mm = /^(\d)\s*(?:Q|쿼터)/i.exec(clock);
  if (mm) q = Number(mm[1]);
  if (!q) { mm = /^Q(\d)$/.exec(short); if (mm) q = Number(mm[1]); }
  if (!q) q = periodOrdinal(`${clock} ${slong}`);
  if (!q && m && m.periods && Array.isArray(m.periods.labels)) {
    const cur = Number(m.periods.cur);
    if (cur >= 4) return 'OT';
    if (cur >= 0 && cur < 4) q = cur + 1;
  }
  if (q >= 1 && q <= 4) {
    if (periodBuzzerNow(m, clock)) {
      if (q === 1) return 'Q1E';
      if (q === 2) return 'HT';
      if (q === 3) return 'Q3E';
      return 'Q4E';
    }
    return `Q${q}`;
  }
  return '';
}
function bkbQuarterNum(key) {
  const mm = /^Q(\d)$/.exec(String(key || ''));
  return mm ? Number(mm[1]) : 0;
}
// v3.3.34 — 농구 쿼터 전환 판정 (Worker pushBasketballTransition 과 같은 규칙 · 버저 뒤 다음 쿼터 시작은 중복 무음)
function bkbTransition(prevPh, nextPh) {
  if (!prevPh || !nextPh || prevPh === nextPh) return null;
  const numOf = (x) => (/^Q([1-4])$/.test(x) ? Number(x.slice(1)) : 0);
  if (nextPh === 'HT') return { ended: 2 };
  if (nextPh === 'Q1E') return prevPh === 'Q1' ? { ended: 1 } : null;
  if (nextPh === 'Q3E') return prevPh === 'Q3' ? { ended: 3 } : null;
  if (nextPh === 'Q4E') return prevPh === 'Q4' ? { ended: 4 } : null;
  if (nextPh === 'OT') return (prevPh === 'OT' || prevPh === 'HT' || prevPh === 'Q4E') ? null : { ot: true };
  if (prevPh === 'HT' || prevPh === 'Q1E' || prevPh === 'Q3E' || prevPh === 'Q4E') return null;
  const a = numOf(prevPh);
  const b = numOf(nextPh);
  if (a && b && b > a) return { ended: a };
  return null;
}
// 축구: 'HT' · 'ET'(연장) · '1H' · '2H'
function fblPeriodState(m) {
  const clock = liveClockStr(m);
  const short = liveShortStr(m);
  if (liveIsHalftime(m)) return 'HT';
  if (short === 'ET' || short === 'BT' || short === 'P' || /^연장/.test(clock)) return 'ET';
  if (short === '1H' || short === '2H') return short;
  const mm = /^(\d+)/.exec(clock);
  if (mm) {
    // v3.3.34 — 90′ 뒤(연장)는 ET 로 (기존에는 45′ 초과를 모두 2H 로 봤다 · Worker pushPhaseOf 와 일치)
    const v = Number(mm[1]);
    return v <= 45 ? '1H' : (v <= 90 ? '2H' : 'ET');
  }
  return '';
}
// 하키: '1P'~'3P' · '1PE'~'3PE'(0:00 버저) · 'OT'(연장) · 'SO'(승부차기)
function hockeyPeriodState(m) {
  const clock = liveClockStr(m);
  const short = liveShortStr(m);
  const slong = String((m && m.status_long) || '').replace(/\s+/g, ' ').trim();
  if (/^승부차기/.test(clock) || short === 'SO') return 'SO';
  if (/^OT(\s|$)/i.test(clock) || short === 'OT' || /^연장/.test(clock)) return 'OT';
  let q = 0;
  let mm = /^(\d)\s*P/i.exec(clock);
  if (mm) q = Number(mm[1]);
  if (!q) { mm = /^([1-3])P$/.exec(short); if (mm) q = Number(mm[1]); }
  if (!q) q = periodOrdinal(`${clock} ${slong}`);
  if (q >= 1 && q <= 3) {
    if (periodBuzzerNow(m, clock)) return `${q}PE`;
    return `${q}P`;
  }
  return '';
}
// v3.3.34 — 하키 피리어드 전환 판정 (Worker pushHockeyTransition 과 같은 규칙 · 다음 피리어드 시작 중복 무음)
function hockeyTransition(prevPh, nextPh) {
  if (!prevPh || !nextPh || prevPh === nextPh) return null;
  const numOf = (x) => (/^([1-3])P$/.test(x) ? Number(x[0]) : 0);
  if (nextPh === '1PE') return prevPh === '1P' ? { ended: 1 } : null;
  if (nextPh === '2PE') return prevPh === '2P' ? { ended: 2 } : null;
  if (nextPh === '3PE') return prevPh === '3P' ? { ended: 3 } : null;
  if (nextPh === 'OT') return (prevPh === 'OT' || prevPh === 'SO') ? null : { ot: true };
  if (nextPh === 'SO') return prevPh === 'SO' ? null : { so: true };
  if (prevPh === '1PE' || prevPh === '2PE' || prevPh === '3PE') return null;
  const a = numOf(prevPh);
  const b = numOf(nextPh);
  if (a && b && b > a) return { ended: a };
  return null;
}
// 야구: 이닝 수 (연장 = 10회 이상)
function bsbInningState(m) {
  const clock = liveClockStr(m);
  const short = liveShortStr(m);
  let inn = 0;
  let mm = /^IN(\d+)/.exec(short);
  if (mm) inn = Number(mm[1]);
  if (!inn) { mm = /(\d+)\s*(?:회|st|nd|rd|th)\b/i.exec(clock); if (mm) inn = Number(mm[1]); }
  if (m && m.periods && Array.isArray(m.periods.labels)) {
    const cur = Number(m.periods.cur);
    if (cur >= 0 && cur < m.periods.labels.length) {
      const lab = String(m.periods.labels[cur] || '').trim();
      if (/^연장/.test(lab)) inn = Math.max(inn, 10);
      else if (!inn) { const n = parseInt(lab, 10); if (Number.isFinite(n)) inn = n; }
    }
  }
  if (/연장/.test(clock) || /연장/.test(short)) inn = Math.max(inn, 10);
  return inn;
}
// 배구: 세트 스코어(score = 세트 승수)와 현재 세트 번호
function vbSetState(m) {
  const sc = (m && m.score) || {};
  let setNo = 0;
  const as = m && m.clock_anchor_set;
  if (as && typeof as === 'object') setNo = Number(as.setNo) || 0;
  if (!setNo) { const mm = /^(\d)\s*세트/.exec(liveClockStr(m)); if (mm) setNo = Number(mm[1]); }
  if (!setNo && m && m.periods && Array.isArray(m.periods.labels)) {
    const cur = Number(m.periods.cur);
    if (cur >= 0) setNo = cur + 1;
  }
  return { h: liveScoreNum(sc.home), a: liveScoreNum(sc.away), setNo };
}
function liveSnapOf(m) {
  const live = m.status === 'live' || m.status === 'finished';
  const snap = {
    status: String(m.status || ''),
    home: live ? liveScoreNum(m.score && m.score.home) : null,
    away: live ? liveScoreNum(m.score && m.score.away) : null,
    sport: String(m.sport || ''),
  };
  // v3.3.31 — 점수 말고도 종목별 '진짜 주요 이벤트'를 가릴 상태를 함께 저장
  if (m.sport === 'basketball') snap.per = bkbPeriodState(m);
  else if (m.sport === 'volleyball') { const v = vbSetState(m); snap.setNo = v.setNo; }
  else if (m.sport === 'football') { snap.per = fblPeriodState(m); const r = liveCardsOf(m); snap.red = `${r.home}:${r.away}`; }
  else if (m.sport === 'hockey') snap.per = hockeyPeriodState(m);
  else if (m.sport === 'baseball') snap.inn = bsbInningState(m);
  const cast = liveCastOf(m);
  if (cast) snap.cast = cast.x;
  return snap;
}
// v3.3.31 — 농구·배구 팝업에 붙이는 쿼터·세트 점수 한 줄 (예: '1Q 28-24 / 2Q 30-27' · '1세트 25-21 / 2세트 22-25')
function livePeriodRows(m) {
  const p = m && m.periods;
  if (!p || typeof p !== 'object' || !Array.isArray(p.labels) || !Array.isArray(p.home) || !Array.isArray(p.away)) return [];
  const rows = [];
  const n = Math.min(p.labels.length, p.home.length, p.away.length);
  for (let i = 0; i < n; i += 1) {
    const hv = p.home[i]; const av = p.away[i];
    if (hv === null || hv === undefined || av === null || av === undefined) continue;
    const h = Number(hv); const a = Number(av);
    if (!Number.isFinite(h) || !Number.isFinite(a)) continue;
    rows.push({ label: String(p.labels[i] || '').trim(), h, a });
  }
  return rows;
}
function livePeriodBreakdown(m, upto) {
  const sport = m && m.sport;
  if (sport !== 'basketball' && sport !== 'volleyball' && sport !== 'hockey') return '';
  let rows = livePeriodRows(m);
  if (!rows.length) return '';
  const lim = Number(upto) || 0;
  if (lim > 0) rows = rows.slice(0, lim);
  const text = rows.map((r) => {
    let lab = r.label;
    if (sport === 'volleyball') { const mm = /^(\d)\s*S$/i.exec(lab); if (mm) lab = `${mm[1]}세트`; }
    return `${lab} ${r.h}-${r.a}`;
  }).join(' / ');
  return text.length > 96 ? '' : text;
}
// v3.3.37 — 방금 끝난 구간 1개의 점수만(예: 농구 3Q `23-29` · 하키 1P `2-1` · 배구 2세트 `25-21`) — 그 구간 점수가 없으면 ''
function livePeriodScore(m, idx) {
  const p = m && m.periods;
  if (!p || typeof p !== 'object' || !Array.isArray(p.home) || !Array.isArray(p.away)) return '';
  const i = Number(idx);
  if (!Number.isFinite(i) || i < 0 || i >= p.home.length || i >= p.away.length) return '';
  const hv = p.home[i];
  const av = p.away[i];
  if (hv === null || hv === undefined || av === null || av === undefined) return '';
  const h = Number(hv);
  const a = Number(av);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return '';
  return `${h}-${a}`;
}
function detectLiveChanges(matches) {
  const next = {};
  for (const m of matches || []) if (m && m.id) next[m.id] = liveSnapOf(m);
  const prev = LIVE_WATCH.snapshot;
  const out = [];
  if (!LIVE_WATCH.castSeen || typeof LIVE_WATCH.castSeen !== 'object') LIVE_WATCH.castSeen = {};
  if (!LIVE_WATCH.redAlertAt || typeof LIVE_WATCH.redAlertAt !== 'object') LIVE_WATCH.redAlertAt = {};
  if (!LIVE_WATCH.set5Seen || typeof LIVE_WATCH.set5Seen !== 'object') LIVE_WATCH.set5Seen = {};
  const nowMs = Date.now();
  const redRecent = (id) => !!(LIVE_WATCH.redAlertAt[id] && nowMs - LIVE_WATCH.redAlertAt[id] < LIVE_RED_DEDUPE_MS);
  if (!prev) {
    // 첫 스냅샷은 저장만 — 이미 떠 있던 중계 문장은 '본 것'으로 기록해 나중에 같은 문장이 다시 와도 울리지 않는다
    for (const id of Object.keys(next)) {
      const c = next[id] && next[id].cast;
      if (c) LIVE_WATCH.castSeen[`${id}|${c}`] = nowMs;
    }
  }
  if (prev) {
    for (const m of matches || []) {
      if (!m || !m.id) continue;
      const p = prev[m.id];
      if (!p) continue;
      const ps = String(p.status || '');
      const ns = String(m.status || '');
      const sport = String(m.sport || '');
      const cur = next[m.id];
      const nh = liveScoreNum(m.score && m.score.home);
      const na = liveScoreNum(m.score && m.score.away);
      const home = (m.home && m.home.name) || '홈팀';
      const away = (m.away && m.away.name) || '원정팀';
      const shortHome = (m.home && (m.home.short || m.home.name)) || home;
      const shortAway = (m.away && (m.away.short || m.away.name)) || away;
      const sc = `${nh} : ${na}`;
      const teamLine = `${shortHome} vs ${shortAway}`;
      const clock = liveClockStr(m);
      const pushGoal = (ev) => out.push({ type: 'score', key: 'goal', matchId: m.id, sport, icon: 'soundOn', ...ev });
      if ((ps === 'upcoming' || ps === 'live') && ns === 'finished') {
        // v3.3.37 — 경기 종료 팝업은 최종 점수 + 누구 승(축구 무승부)만 · 쿼터·세트별 점수 나열 금지
        //   배구·농구·야구는 무승부가 없다 → 동점 종료(예: 잘못된 0:0)에 승자 표기를 붙이지 않는다
        const res = nh > na ? `${shortHome} 승` : nh < na ? `${shortAway} 승` : (sport === 'football' ? '무승부' : '');
        const line = `${shortHome} ${nh}:${na} ${shortAway}${res ? ` (${res})` : ''}`;
        out.push({ type: 'finish', key: 'end', matchId: m.id, sport, kind: 'finish', title: '경기 종료', body: line, text: `경기 종료 · ${line}`, icon: 'flag' });
        continue;
      }
      if (ps === 'upcoming' && ns === 'live') {
        out.push({ type: 'start', key: 'start', matchId: m.id, sport, kind: 'start', title: `${shortHome} vs ${shortAway}`, body: '경기가 시작됐어요', text: `${home} vs ${away} 경기가 시작됐어요`, icon: 'live' });
        continue;
      }
      if (!(ps === 'live' && ns === 'live')) continue;
      // ── 1) 골·득점: 축구·하키·야구만 (농구·배구는 점수마다 울리지 않는다) ──
      if (sport === 'football' || sport === 'hockey' || sport === 'baseball') {
        if (p.home !== nh || p.away !== na) {
          pushGoal({ kind: 'goal', kicker: '득점', title: `${shortHome} ${nh} : ${na} ${shortAway}`, body: clock ? `${clock} · 점수 변동` : '점수 변동', text: `${home} ${nh} : ${na} ${away}${clock ? ` (${clock})` : ''}` });
        }
      }
      // ── 2) 종목별 진짜 주요 이벤트 ──
      if (sport === 'football') {
        const pp = p.per || ''; const np = cur.per || '';
        if (np && np !== pp) {
          if ((np === 'HT' && pp !== 'HT') || (pp === '1H' && np === '2H')) {
            pushGoal({ kind: 'halftime', kicker: '하프타임', title: '하프타임', body: `${shortHome} ${nh}:${na} ${shortAway}`, text: `하프타임 · ${shortHome} ${nh}:${na} ${shortAway}` });
          } else if (np === 'ET' && pp !== 'ET') {
            pushGoal({ kind: 'ot', kicker: '연장', title: '연장 돌입', body: `${shortHome} ${nh}:${na} ${shortAway}`, text: `연장 돌입 · ${shortHome} ${nh}:${na} ${shortAway}` });
          }
        }
        const pr = String(p.red || '0:0').split(':').map((x) => Number(x) || 0);
        const nr = liveCardsOf(m);
        if (nr.total > (pr[0] + pr[1]) && !redRecent(m.id)) {
          const sides = [];
          if (nr.home > pr[0]) sides.push(shortHome);
          if (nr.away > pr[1]) sides.push(shortAway);
          LIVE_WATCH.redAlertAt[m.id] = nowMs;
          pushGoal({ kind: 'red', kicker: '퇴장', title: `${shortHome} ${nh} : ${na} ${shortAway}`, body: `레드카드 · ${sides.join('·')} 퇴장`, text: `${home} ${nh} : ${na} ${away} 레드카드 ${sides.join('·')} 퇴장` });
        }
      } else if (sport === 'hockey') {
        const pp = p.per || ''; const np = cur.per || '';
        const tr = hockeyTransition(pp, np);
        if (tr) {
          if (tr.so) {
            pushGoal({ kind: 'so', kicker: '승부차기', title: '승부차기 돌입', body: `${shortHome} ${nh}:${na} ${shortAway}`, text: `승부차기 돌입 · ${shortHome} ${nh}:${na} ${shortAway}` });
          } else if (tr.ot) {
            pushGoal({ kind: 'ot', kicker: '연장', title: '연장 돌입', body: `${shortHome} ${nh}:${na} ${shortAway}`, text: `연장 돌입 · ${shortHome} ${nh}:${na} ${shortAway}` });
          } else if (tr.ended) {
            // v3.3.37 — 방금 끝난 그 피리어드 점수 1개만
            const seg = livePeriodScore(m, tr.ended - 1);
            pushGoal({ kind: 'qend', kicker: '피리어드 종료', title: `${tr.ended}P 종료`, body: `${seg ? `${seg} · ` : ''}${shortHome} ${nh}:${na} ${shortAway}`, text: `${tr.ended}P 종료 · ${seg ? `${seg} · ` : ''}${shortHome} ${nh}:${na} ${shortAway}` });
          }
        }
      } else if (sport === 'baseball') {
        const pi = Number(p.inn) || 0; const ni = Number(cur.inn) || 0;
        if (pi > 0 && pi <= 9 && ni >= 10) {
          pushGoal({ kind: 'ot', kicker: '연장', title: `연장 진입 · ${sc}`, body: `${ni}회 · ${teamLine}`, text: `${teamLine} 연장 진입 ${ni}회 (${sc})` });
        }
      } else if (sport === 'basketball') {
        const pp = p.per || ''; const np = cur.per || '';
        const tr = bkbTransition(pp, np);
        if (tr) {
          const scoreLine = `${shortHome} ${nh}:${na} ${shortAway}`;
          if (tr.ot) {
            pushGoal({ kind: 'ot', kicker: '연장', title: '연장 돌입', body: scoreLine, text: `연장 돌입 · ${scoreLine}` });
          } else if (tr.ended === 2) {
            // v3.3.37 — 방금 끝난 2Q 점수 1개만
            const seg = livePeriodScore(m, 1);
            const tail = `${seg ? `${seg} · ` : ''}${scoreLine}`;
            pushGoal({ kind: 'halftime', kicker: '하프타임', title: '2Q 종료 (하프타임)', body: tail, text: `2Q 종료 (하프타임) · ${tail}` });
          } else if (tr.ended === 1 || tr.ended === 3 || tr.ended === 4) {
            // v3.3.37 — 방금 끝난 그 쿼터 점수 1개만
            const seg = livePeriodScore(m, tr.ended - 1);
            const tail = `${seg ? `${seg} · ` : ''}${scoreLine}`;
            pushGoal({ kind: 'qend', kicker: '쿼터 종료', title: `${tr.ended}Q 종료`, body: tail, text: `${tr.ended}Q 종료 · ${tail}` });
          }
        }
      } else if (sport === 'volleyball') {
        const setsChanged = p.home !== nh || p.away !== na;
        const gained = (nh + na) > ((Number(p.home) || 0) + (Number(p.away) || 0));
        const prevSetNo = Number(p.setNo) || 0;
        const curSetNo = Number(cur.setNo) || 0;
        const scoreLine = `${shortHome} ${nh}:${na} ${shortAway}`;
        const finalSetPush = () => {
          // v3.3.37 — 4세트(파이널 세트 진입) 종료 · 그 세트 점수 1개만
          const seg = livePeriodScore(m, 3);
          const tail = `${seg ? `${seg} · ` : ''}${scoreLine}`;
          pushGoal({ kind: 'set5', kicker: '세트 종료', title: '4세트 종료 (파이널 세트)', body: tail, text: `4세트 종료 (파이널 세트) · ${tail}` });
        };
        if (setsChanged && gained) {
          const ended = (prevSetNo >= 1 && prevSetNo <= 5) ? prevSetNo : Math.min(5, nh + na);
          if (nh === 2 && na === 2) {
            if (!LIVE_WATCH.set5Seen[m.id]) {
              LIVE_WATCH.set5Seen[m.id] = nowMs;
              finalSetPush();
            }
          } else {
            // v3.3.37 — 방금 끝난 그 세트의 점수 1개만
            const seg = livePeriodScore(m, ended - 1);
            const tail = `${seg ? `${seg} · ` : ''}${scoreLine}`;
            pushGoal({ kind: 'setend', kicker: '세트 종료', title: `${ended}세트 종료`, body: tail, text: `${ended}세트 종료 · ${tail}` });
          }
        } else if (!setsChanged && curSetNo === 5 && prevSetNo && prevSetNo !== 5 && nh === 2 && na === 2) {
          if (!LIVE_WATCH.set5Seen[m.id]) {
            LIVE_WATCH.set5Seen[m.id] = nowMs;
            finalSetPush();
          }
        }
      }
      // ── 3) last_cast 의 진짜 경기 변수(퇴장·레드카드·부상) — 같은 경기·같은 문장은 딱 1번 ──
      const cast = liveCastObj(m.last_cast) || (LIVE_MATCHES.casts && LIVE_MATCHES.casts[m.id] ? liveCastObj(LIVE_MATCHES.casts[m.id]) : null);
      if (cast && liveCastIsVar(cast) && cast.x !== String(p.cast || '')) {
        const key = `${m.id}|${cast.x}`;
        if (!LIVE_WATCH.castSeen[key]) {
          LIVE_WATCH.castSeen[key] = nowMs;
          const isRed = liveCastIsRed(cast);
          if (!(isRed && redRecent(m.id))) {
            if (isRed) LIVE_WATCH.redAlertAt[m.id] = nowMs;
            pushGoal({ kind: 'var', kicker: liveCastKicker(cast), title: `${shortHome} ${nh} : ${na} ${shortAway}`, body: `${cast.t ? `${cast.t} · ` : ''}${cast.x}`, text: `${home} ${nh} : ${na} ${away} · ${cast.t ? `${cast.t} · ` : ''}${cast.x}` });
          }
        }
      }
    }
  }
  LIVE_WATCH.snapshot = next;
  return out;
}
function handleLiveChanges(changes) {
  if (!changes || !changes.length) return;
  LIVE_WATCH.events += changes.length;
  LIVE_WATCH.lastEvents = changes.map((c) => ({ type: c.type, kind: c.kind || '', kicker: c.kicker || '', matchId: c.matchId, title: c.title, body: c.body, text: c.text, at: Date.now() }));
  if (LIVE_WATCH.lastEvents.length > 20) LIVE_WATCH.lastEvents.length = 20;
  const soundOn = feedSoundOn();
  const subs = state.subscribedMatches || [];
  const picked = [];
  let silenced = 0;
  for (const ev of changes) {
    if (state.settings[ev.key] === false) continue; // 경기 시작 / 득점·주요 이벤트 / 경기 종료 항목별 OFF
    const subscribed = subs.includes(ev.matchId);
    if (!liveAlertTarget(ev.matchId)) { silenced += 1; continue; } // v3.3.12 — 종 안 켠 경기는 조용히 점수·시계만 갱신(소리·팝업 0)
    picked.push({ ...ev, subscribed });
  }
  if (silenced) LIVE_WATCH.suppressed += silenced;
  picked.sort((a, b) => Number(b.subscribed) - Number(a.subscribed));
  const show = picked.slice(0, LIVE_POP_MAX);
  // v3.3.44 — 지금 열어 둔 축구·하키 경기방의 이벤트는 3D 연출 효과음이 울리므로 기본 알림음은 겹치지 않게 쉰다
  const fxRoute = ui.route || parseRoute();
  const fxOpenId = fxRoute.name === 'match' && soundOn && !lbReduced() ? String(fxRoute.id || '') : '';
  show.forEach((ev, i) => {
    setTimeout(() => {
      showLivePopup(ev);
      const dupFx = !!fxOpenId && ev.matchId === fxOpenId && (ev.sport === 'football' || ev.sport === 'hockey');
      if (soundOn && !dupFx) {
        try { playFeedChime(ev); } catch (err) { /* ignore */ }
      }
    }, i * 420);
  });
}
function showLivePopup(ev) {
  const host = $('livePops');
  if (!host || !ev) return;
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `live-pop live-pop-${ev.type}`;
  el.dataset.act = 'live-pop-go';
  el.dataset.match = ev.matchId || '';
  el.dataset.type = ev.type || '';
  el.dataset.testid = 'live-pop';
  const kicker = ev.kicker || (ev.type === 'pre30' ? '경기시작 30분전' : ev.type === 'score' ? '득점' : ev.type === 'start' ? '경기 시작' : '경기 종료');
  // v3.2.9 — 상단 중앙 다크 캡슐: 첫 줄 '팀룩'(+구분) · 둘째 줄 한 줄 요약(예: 덴버 82 : 90 미네소타 · 4Q 07:00) · 큰 아이콘 없음
  let rest = String(ev.body || '');
  if (ev.type === 'score') rest = rest.replace(/\s*·?\s*점수 변동\s*$/, '');
  const summary = [ev.title, rest].filter(Boolean).join(' · ');
  el.setAttribute('aria-label', `팀룩 스포츠 ${kicker} ${summary}`);
  el.innerHTML = `<span class="live-pop-txt"><span class="live-pop-top"><b class="live-pop-brand">팀룩 스포츠</b><em class="live-pop-kicker">${esc(kicker)}${ev.subscribed ? ' · 관심 경기' : ''}</em></span><strong class="live-pop-line">${esc(summary)}</strong></span>`;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  LIVE_WATCH.popups += 1;
  el._ttl = setTimeout(() => dismissLivePopup(el), LIVE_POP_MS);
  while (host.children.length > 3) host.removeChild(host.firstElementChild);
}
function dismissLivePopup(el) {
  if (!el || !el.parentNode) return;
  if (el._ttl) clearTimeout(el._ttl);
  el.classList.remove('show');
  el.classList.add('hide');
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
}
function dismissAllLivePopups() {
  const host = $('livePops');
  if (!host) return;
  Array.from(host.children).forEach((el) => dismissLivePopup(el));
}
// v3.3.9 — 적응형 폴링: 진행 중 경기·라이브 화면이면 15초 · 평소 30초 · document.hidden 이면 요청하지 않고 다음 주기로
// -----------------------------------------------------------------------------
// 5-d. v3.3.14 — 경기시작 30분 전 알림 (관심 경기 전용 · 서버 푸시와 같은 창·같은 문구)
//   · Worker cron */5 와 같은 기준: 시작까지 20분~30분 45초 남은 upcoming 경기만
//   · 종(관심 경기)을 켠 경기만(v3.3.12 잠금) · '경기 시작' 알림 항목 OFF 면 울리지 않는다 · 같은 경기 1회만(state.pre30Seen)
// -----------------------------------------------------------------------------
const PRE30_TITLE = '경기시작 30분전';
const PRE30_MIN_LEAD_MS = 20 * 60 * 1000;
const PRE30_MAX_LEAD_MS = (30 * 60 + 45) * 1000;
function pre30BodyOfMatch(m) {
  const league = String(m.leagueName || '').trim();
  const h = TEAMS[m.homeId] ? TEAMS[m.homeId].name : '';
  const a = TEAMS[m.awayId] ? TEAMS[m.awayId].name : '';
  return `${league ? `[${league}] ` : ''}${h} vs ${a} · ${fmtTime(m.kickoff)} 시작`;
}
function checkPre30Alerts(matches, nowMs) {
  const now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  if (!Array.isArray(matches) || !matches.length) return 0;
  if (!(state.subscribedMatches || []).length) return 0;
  if (state.settings && state.settings.start === false) return 0;
  if (!state.pre30Seen || typeof state.pre30Seen !== 'object') state.pre30Seen = {};
  for (const k of Object.keys(state.pre30Seen)) {
    if (now - Number(state.pre30Seen[k] || 0) > 3 * 86400000) delete state.pre30Seen[k];
  }
  const picked = [];
  for (const m of matches) {
    if (!m || !m.id || m.status !== 'upcoming') continue;
    if (!liveAlertTarget(m.id)) continue; // 관심 경기(종)만 — allLive 예외 없음(v3.3.12 잠금)
    if (state.pre30Seen[m.id]) continue;
    const ko = Date.parse(m.kickoff);
    if (!Number.isFinite(ko)) continue;
    const lead = ko - now;
    if (lead < PRE30_MIN_LEAD_MS || lead > PRE30_MAX_LEAD_MS) continue;
    picked.push(m);
  }
  if (!picked.length) return 0;
  picked.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  const soundOn = feedSoundOn();
  picked.slice(0, 3).forEach((m, i) => {
    state.pre30Seen[m.id] = now;
    const body = pre30BodyOfMatch(m);
    const ev = { type: 'pre30', key: 'start', matchId: m.id, sport: m.sport, title: body, body: '', text: `${PRE30_TITLE} · ${body}`, icon: 'bell' };
    setTimeout(() => {
      showLivePopup(ev);
      if (soundOn) { try { playFeedChime(ev); } catch (err) { /* ignore */ } }
    }, i * 420);
  });
  saveState();
  LIVE_WATCH.pre30 = (LIVE_WATCH.pre30 || 0) + Math.min(3, picked.length);
  return picked.length;
}
function liveWatchHasLive() {
  return MATCHES.some((m) => m && m.real && m.status === 'live');
}
function liveWatchIntervalMs() {
  const r = ui.route || parseRoute();
  const onLiveView = r.name === 'home' || r.name === 'schedule' || r.name === 'match';
  return (onLiveView && liveWatchHasLive()) ? LIVE_WATCH.liveIntervalMs : LIVE_WATCH.quietIntervalMs;
}
function scheduleLiveWatch(delayMs) {
  if (LIVE_WATCH.timer) clearTimeout(LIVE_WATCH.timer);
  LIVE_WATCH.intervalMs = liveWatchIntervalMs();
  // v3.3.38 — 요청 시작 간격 기준 5초: 직전 요청·처리에 걸린 시간을 빼고 다음 대기를 잡는다(5초 + 응답 2초 = 7초 밀림 방지)
  const delay = typeof delayMs === 'number' ? Math.max(500, Math.min(delayMs, LIVE_WATCH.intervalMs)) : LIVE_WATCH.intervalMs;
  LIVE_WATCH.timer = setTimeout(async () => {
    LIVE_WATCH.timer = 0;
    if (document.hidden || document.visibilityState !== 'visible') {
      LIVE_WATCH.hiddenSkips += 1;
      scheduleLiveWatch();
      return;
    }
    if (!REFRESH.busy) {
      LIVE_WATCH.ticks += 1;
      LIVE_WATCH.lastCheckAt = Date.now();
      try { await loadLiveMatches(true, { silent: true }); } catch (err) { /* 다음 주기에 재시도 */ }
    }
    const since = LIVE_WATCH.lastCheckAt ? (Date.now() - LIVE_WATCH.lastCheckAt) : LIVE_WATCH.intervalMs;
    const next = (LIVE_WATCH.intervalMs === LIVE_WATCH.quietIntervalMs) ? LIVE_WATCH.intervalMs : Math.max(500, LIVE_WATCH.intervalMs - since);
    scheduleLiveWatch(next);
  }, delay);
}
// v3.3.38 — 화면 복귀 즉시 새로고침: 다른 앱/페이지에 잠깐 갔다 돌아오면 5초 타이머를 기다리지 않고
//   live_matches.json(cache:'no-store')과 현재 열린 라이브 경기 상세를 바로 다시 받아 화면을 갱신한다(짧은 중복 방지 1초 throttle).
const FOREGROUND_REFRESH = { lastAt: 0, count: 0, skipped: 0, lastTrigger: '', lastAtIso: '', detailRefreshes: 0 };
function refreshOnForeground(trigger) {
  if (typeof document !== 'undefined' && (document.hidden || document.visibilityState !== 'visible')) return false;
  const now = Date.now();
  if (now - FOREGROUND_REFRESH.lastAt < 1000) { FOREGROUND_REFRESH.skipped += 1; return false; }
  FOREGROUND_REFRESH.lastAt = now;
  FOREGROUND_REFRESH.lastAtIso = new Date(now).toISOString();
  FOREGROUND_REFRESH.count += 1;
  FOREGROUND_REFRESH.lastTrigger = String(trigger || '');
  LIVE_WATCH.ticks += 1;
  LIVE_WATCH.lastCheckAt = now;
  // 1) 실시간 점수·시계·배지 즉시 재조회(no-store · 응답 순서 가드로 늦은 옛 응답은 폐기)
  Promise.resolve(loadLiveMatches(true, { silent: true })).catch(() => {});
  // 2) 현재 열려 있는 라이브 경기 상세도 TTL 을 기다리지 않고 강제 재조회
  const r = ui.route || parseRoute();
  if (r.name === 'match' && r.id && MATCH_MAP[r.id]) {
    const m = MATCH_MAP[r.id];
    if (m && m.real) {
      ensureMatchDetail(r.id, { force: true });
      FOREGROUND_REFRESH.detailRefreshes += 1;
    }
  }
  // 3) 홈 실시간 해설 티커·경고·퇴장 딱지도 함께(12초 throttle 내부)
  try { refreshLiveCasts(); } catch (err) { /* ignore */ }
  // 4) 복귀 즉시 현재 화면을 다시 그려 오래된 값이 남지 않게 한다(스크롤 유지 · 경기방 입력 중이면 상세 도착 시 재렌더)
  try {
    if (!ui.sheet && ['home', 'schedule', 'my', 'standings'].includes(r.name)) {
      const top = viewEl.scrollTop;
      render();
      viewEl.scrollTop = top;
      requestAnimationFrame(() => { viewEl.scrollTop = top; });
    }
  } catch (err) { /* ignore */ }
  return true;
}
function startLiveWatch() {
  if (!LIVE_WATCH.visBound && typeof document !== 'undefined') {
    LIVE_WATCH.visBound = true;
    FOREGROUND_REFRESH.lastAt = Date.now(); // 시작 직후 중복 호출 방지(1초 throttle)
    // 탭/앱으로 돌아오면 기다리지 않고 즉시 갱신(숨김 동안 쌓인 지연 없음)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || document.visibilityState !== 'visible') return;
      if (LIVE_WATCH.timer) { clearTimeout(LIVE_WATCH.timer); LIVE_WATCH.timer = 0; }
      refreshOnForeground('visibilitychange');
      scheduleLiveWatch();
    });
    // v3.3.38 — 뒤로가기 캐시(bfcache) 복원·창 포커스 복귀도 즉시 갱신
    window.addEventListener('pageshow', (ev) => {
      refreshOnForeground((ev && ev.persisted) ? 'pageshow-bfcache' : 'pageshow');
      if (LIVE_WATCH.timer) { clearTimeout(LIVE_WATCH.timer); LIVE_WATCH.timer = 0; }
      scheduleLiveWatch();
    });
    window.addEventListener('focus', () => { refreshOnForeground('focus'); });
    // 화면(탭)을 옮기면 라이브 화면이면 5초 · 아니면 30초로 주기를 다시 계산한다
    window.addEventListener('hashchange', rescheduleLiveWatch);
  }
  if (LIVE_WATCH.timer) return;
  scheduleLiveWatch();
}
function rescheduleLiveWatch() {
  if (!LIVE_WATCH.timer) return;
  const want = liveWatchIntervalMs();
  if (want !== LIVE_WATCH.intervalMs) {
    clearTimeout(LIVE_WATCH.timer);
    LIVE_WATCH.timer = 0;
    scheduleLiveWatch();
  }
}
function stopLiveWatch() {
  if (LIVE_WATCH.timer) {
    clearTimeout(LIVE_WATCH.timer);
    LIVE_WATCH.timer = 0;
  }
}
async function livePollNow() {
  LIVE_WATCH.lastCheckAt = Date.now();
  const ok = await loadLiveMatches(true, { silent: true });
  return ok;
}

// v2.8.2 — 알림함 본문에서 제목과 겹치는 부분을 덜어 낸다 (제목·본문 중복 정리)
function notifBodyText(n) {
  const title = String((n && n.title) || '').trim();
  const body = String((n && n.body) || '').trim();
  if (!body) return '';
  let out = title ? body.split(title).join(' ') : body;
  // 제목에 스코어(2 : 1)가 있으면 본문에 같은 스코어가 또 나와도 덜어 낸다
  const sc = title.match(/\d+\s*:\s*\d+/);
  if (sc) out = out.split(sc[0]).join(' ');
  out = out.replace(/\s*·\s*(?=·|$)/g, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s·:—-]+|[\s·:—-]+$/g, '').trim();
  if (!out || out === title) return '';
  return out;
}
function updateHeaderBadge() {
  if (ui.route) renderAppbar(ui.route);
}

// -----------------------------------------------------------------------------
// 6. 공통 UI 조각
// -----------------------------------------------------------------------------
function statusBadge(st) {
  if (st === 'live') return `<span class="pill pill-live"><i class="dot"></i>LIVE</span>`;
  if (st === 'finished') return `<span class="pill pill-end">종료</span>`;
  return `<span class="pill pill-up">예정</span>`;
}
function bellSubbed(matchId) {
  return state.subscribedMatches.includes(matchId);
}
function bellButton(matchId, cls = '', testid = '') {
  const on = bellSubbed(matchId);
  const m = MATCH_MAP[matchId];
  // v2.6.0 — 알림 종은 예정 경기에서만 켤 수 있다 (LIVE·종료 경기에는 표시하지 않음)
  if (!m || m.status !== 'upcoming') return '';
  const label = `${TEAMS[m.homeId].name} 대 ${TEAMS[m.awayId].name} 알림 ${on ? '끄기' : '켜기'}`;
  return `<button class="bell-btn ${cls} ${on ? 'on' : ''}" type="button" data-act="toggle-bell" data-match="${matchId}" aria-pressed="${on}" aria-label="${esc(label)}" ${testid ? `data-testid="${testid}"` : ''}>${ico(on ? 'bellFill' : 'bell', 18)}</button>`;
}

// v2.7.0 — 카드 오른쪽 레일용 짧은 LIVE 시계 표기 (배구 '3세트 · 18 : 20' → '3세트 18:20')
function railClock(m, snap) {
  const c = String((snap && snap.clock) || '');
  if (m && m.sport === 'volleyball') return c.replace(/\s*·\s*/, ' ').replace(/\s*:\s*/, ':');
  return c;
}
function matchCard(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const st = effectiveStatus(m);
  let rail = '';
  let scores = { home: '', away: '' };
  if (st === 'live') {
    const snap = liveSnapshot(m);
    // v2.7.0 — LIVE 시계·종료 배지·알림 종이 모두 카드 오른쪽 같은 세로 위치(가운데)에 온다
    rail = `<div class="mcard-rail"><span class="mcard-rail-chip live" data-testid="mcard-rail-${m.id}"><i class="dot"></i><span>${esc(railClock(m, snap))}</span></span></div>`;
    scores = { home: snap.home, away: snap.away };
  } else if (st === 'finished') {
    rail = `<div class="mcard-rail"><span class="mcard-rail-chip end" data-testid="mcard-rail-${m.id}">종료</span></div>`;
    const sc = m.status === 'finished' ? m.result.score : liveSnapshot(m);
    scores = { home: sc.home, away: sc.away };
  } else {
    rail = `<div class="mcard-rail">${bellButton(m.id, 'mcard-bell', `bell-${m.id}`)}</div>`;
  }
  const winH = st !== 'upcoming' && scores.home !== '' && Number(scores.home) > Number(scores.away);
  const winA = st !== 'upcoming' && scores.away !== '' && Number(scores.away) > Number(scores.home);
  // v2.7.0 — 예정 경기 시간은 하단에 한 번만 표기 (카드 위·아래 중복 제거)
  //   LIVE·종료 카드는 날짜가 오늘이 아니면(어제·이런 날) 날짜를 덧붙인다.
  const dayDiff = dayDiffOf(m.kickoff);
  const foot = st === 'upcoming' ? `${m.venue} · ${fmtKickoff(m.kickoff)}` : dayDiff !== 0 ? `${m.venue} · ${fmtDay(m.kickoff)}` : m.venue;
  return `<article class="mcard" data-status="${st}" data-match="${m.id}" data-testid="match-card">
    <a class="mcard-main" href="${matchHref(m.id, 'schedule')}" data-testid="match-link-${m.id}">
      <div class="mcard-top"><span class="mcard-league">${leagueLabelHtml(m)}</span></div>
      <div class="mcard-row">
        <span class="m-emblem">${emblem(m.homeId, 26)}</span><span class="m-name ${winH ? 'win' : ''}">${esc(h.name)}</span><span class="m-score">${scores.home}</span>
      </div>
      <div class="mcard-row">
        <span class="m-emblem">${emblem(m.awayId, 26)}</span><span class="m-name ${winA ? 'win' : ''}">${esc(a.name)}</span><span class="m-score">${scores.away}</span>
      </div>
      <div class="mcard-foot">${esc(foot)}</div>
    </a>
    ${rail}
  </article>`;
}

function chipRow(act, items, current, extraCls = '', testidPrefix = '') {
  return `<div class="chips ${extraCls}">${items
    .map((it) => `<button class="chip ${current === it.value ? 'active' : ''}" type="button" data-act="${act}" data-value="${esc(it.value)}" aria-pressed="${current === it.value}"${testidPrefix ? ` data-testid="${esc(testidPrefix)}-${esc(it.value)}"` : ''}>${esc(it.label)}</button>`)
    .join('')}</div>`;
}

function schedLeagueItems(sport) {
  const list = LEAGUES_META.filter((l) => sport === 'all' || l.sport === sport);
  return [{ value: 'all', label: '전체' }, ...list.map((l) => ({ value: l.id, label: l.name }))];
}

function sportChipItems(withAll = true) {
  const arr = SPORTS.map((s) => ({ value: s.id, label: s.name }));
  return withAll ? [{ value: 'all', label: '전체' }, ...arr] : arr;
}

const TABS = [
  { id: 'home', label: '홈', icon: 'home', href: '#/home' },
  { id: 'schedule', label: '일정·상세', icon: 'calendar', href: '#/schedule' },
  { id: 'news', label: '뉴스', icon: 'news', href: '#/news' },
  { id: 'my', label: 'MY', icon: 'user', href: '#/my' },
];

// -----------------------------------------------------------------------------
// 7. 홈 — 에디토리얼 대문 (Front Door · 시안 A)
// -----------------------------------------------------------------------------
const SLIDE_ACCENT = {
  'fbl-incheon-fcseoul': '경인 더비 · 무고사 결승골',
  'kbl-seoulsk-wonjudb': 'KBL 정규리그 · 3쿼터 승부처',
  'vol-heungkuk-hyundaie': 'V리그 여자부 · 3세트 접전',
  'kbo-lg-doosan': 'KBO 리그 · 7회말 승부처',
  'fbl-ulsan-jeonbuk': 'K리그1 29라운드 · 문수 홈 2연승 도전',
  'fbl-bayern-dortmund': '분데스리가 · 김민재 클린시트 도전',
  'fbl-tottenham-arsenal': 'EPL 북런던 더비 · 손흥민 선발 예상',
  'fbl-realmadrid-barcelona': '라리가 엘클라시코 · 산티아고 베르나베우',
  'fbl-atletico-athletic': '라리가 · 상위권 맞대결',
  'fbl-inter-acmilan': '세리에A 밀라노 더비 · 산 시로',
  'fbl-napoli-juventus': '세리에A · 나폴리 홈 2연승 도전',
  'fbl-psg-marseille': '리그1 · 이강인 선발 예상',
  'fbl-lyon-monaco': '리그1 · 리옹 홈 승리',
};

function slideAccent(m) {
  if (m && m.real) {
    // v3.2.5 — 영문 원문(leagueRaw)을 화면에 노출하지 않는다: 한글 리그명 (+국가 또는 라운드)
    const lg = String(m.leagueName || '');
    const cc = String(m.country || '');
    const rd = String(m.round || '');
    const parts = [lg];
    if (cc && cc !== '월드' && !lg.includes(cc)) parts.push(cc);
    else if (rd && rd !== lg) parts.push(rd);
    return parts.filter(Boolean).join(' · ');
  }
  const d = [m.venue, m.round].filter((x) => x && String(x).trim()).join(' · ');
  return SLIDE_ACCENT[m.id] || d || m.leagueName || '';
}
// v3.1.0 — 리그명(+라운드). 실데이터는 라운드가 비어 있을 수 있어 구분점을 조건부로 넣는다
function leagueLine(m) {
  if (!m) return '';
  return m.round ? `${m.leagueName} · ${m.round}` : m.leagueName || '';
}
// v3.1.1 — 리그 로고(16px) · 국가 국기(14px). 실패하면 깔끔하게 사라진다(onerror remove)
function leagueLogoImg(m) {
  if (!m) return '';
  const url = m.leagueLogo || LEAGUE_LOGOS[m.leagueId] || '';
  if (!url || !/^https:\/\//.test(url)) return '';
  return `<img class="league-logo" src="${esc(url)}" alt="" width="16" height="16" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-testid="league-logo-${esc(m.id || m.leagueId || '')}" onerror="this.remove()">`;
}
function leagueLabelHtml(m) {
  if (!m) return '';
  return `${leagueLogoImg(m)}${esc(leagueLine(m))}`;
}
function countryFlagImg(m, cls = 'country-flag') {
  const url = m && m.countryFlag ? String(m.countryFlag) : '';
  if (!url || !/^https:\/\//.test(url)) return '';
  return `<img class="${esc(cls)}" src="${esc(url)}" alt="" width="15" height="11" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`;
}
function realUpdatedText(m) {
  // v3.1.2 — 화면에 출처·갱신 시각 문구를 표시하지 않는다
  return '';
}

function livePillLabel(m, snap) {
  // v3.3.17 — 히어로 카드 진행 배지: 하프타임이면 '하프타임'
  if (isHalftimeMatch(m, snap)) return HALFTIME_LABEL;
  const clock = snap.clock || '';
  if (m.sport === 'football') {
    const c = String(clock).trim();
    if (c && /'$/.test(c)) return `LIVE ${c}`; // "77'" · "45'+9'"
    const min = parseInt(c, 10);
    return Number.isFinite(min) ? `LIVE ${min}'` : 'LIVE';
  }
  if (m.sport === 'volleyball') return `LIVE ${clock.split('·')[0].trim()}`;
  return `LIVE ${clock}`;
}

// v2.8.2 — 회원별 관심 경기(알림 종으로 저장한 경기)·관심팀 경기를 히어로 카드 맨 앞에 우선 배치
function heroInterestOf(m) {
  if (!m) return '';
  if ((state.subscribedMatches || []).includes(m.id)) return 'sub';
  if (state.favoriteTeamId && (m.homeId === state.favoriteTeamId || m.awayId === state.favoriteTeamId)) return 'team';
  return '';
}
function bigMatchSlides() {
  const favId = state.favoriteTeamId;
  const live = MATCHES.filter((m) => effectiveStatus(m) === 'live');
  const ups = MATCHES.filter((m) => effectiveStatus(m) === 'upcoming').sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));
  // v2.8.2 — 관심 경기는 LIVE → 임박순으로 정렬해 앞자리부터
  const stOrder = (m) => (effectiveStatus(m) === 'live' ? 0 : effectiveStatus(m) === 'upcoming' ? 1 : 2);
  const subs = (state.subscribedMatches || [])
    .map((id) => MATCH_MAP[id])
    .filter(Boolean)
    .sort((a, b) => stOrder(a) - stOrder(b) || new Date(a.kickoff) - new Date(b.kickoff));
  const favLive = live.filter((m) => m.homeId === favId || m.awayId === favId);
  const favUp = ups.filter((m) => m.homeId === favId || m.awayId === favId);
  const picks = [];
  const max = subs.length ? 5 : 4;
  const push = (m) => {
    if (m && !picks.includes(m) && picks.length < max) picks.push(m);
  };
  subs.forEach(push);
  [...favLive, ...favUp].forEach(push);
  live.forEach(push);
  ups.filter((m) => ['epl', 'laliga', 'bundesliga', 'seriea', 'ligue1'].includes(m.leagueId)).forEach(push);
  ups.forEach(push);
  return picks;
}

// v2.8.2 — 히어로 카드 위치 기억(재접속해도 보던 카드 유지 · 관심경기 목록이 바뀌면 0번부터)
const HERO_IDX_KEY = 'teamlook.hero.v1';
function heroSlidesKey(slides) {
  return (slides || bigMatchSlides()).map((m) => m.id).join(',');
}
function readHeroIdx(key) {
  try {
    const v = JSON.parse(sessionStorage.getItem(HERO_IDX_KEY) || 'null');
    const i = v && v.key === key ? Number(v.idx) : 0;
    return Number.isFinite(i) && i > 0 ? Math.floor(i) : 0;
  } catch (err) {
    return 0;
  }
}
function writeHeroIdx(key, idx) {
  try {
    sessionStorage.setItem(HERO_IDX_KEY, JSON.stringify({ key, idx: Math.max(0, Math.floor(Number(idx) || 0)) }));
  } catch (err) {
    /* sessionStorage 를 못 쓰는 환경은 위치 기억 생략 */
  }
}

// v2.8.3 — 히어로 카드 '관심' 배지를 누르면 게임방으로 들어가 버리던 버그 수정
//   · 관심 배지 자체를 클릭 버튼으로 만들고(누르면 그 자리에서 해제/안내), 관심 없는 예정 경기에는 작은 종(관심 추가) 버튼을 둔다.
//   · 버튼이 링크 안에 중첩되지 않도록 카드 본문만 안쪽 <a class="fd-slide-link">로 옮기고,
//     링크의 ::after 가 카드 전체를 덮어(스트레치드 링크) 빈 곳을 누르면 지금처럼 경기방으로 간다.
function heroInterestLabel(m, interest) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const title = `${h.name} 대 ${a.name}`;
  if (interest === 'sub') return `${title} 관심 경기에서 해제`;
  if (interest === 'team') {
    const t = TEAMS[state.favoriteTeamId];
    return `${title} 관심 표시 안내 · ${t ? t.name : '관심팀'} 관심팀`;
  }
  return title;
}

function heroSlideHtml(m, idx) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const st = effectiveStatus(m);
  const interest = heroInterestOf(m);
  let pill = '';
  let center = '';
  let cta = '경기방 입장';
  if (st === 'live') {
    const snap = liveSnapshot(m);
    pill = `<span class="fd-live-pill"><i class="dot"></i>${esc(livePillLabel(m, snap))}</span>`;
    center = `<div class="fd-score" data-testid="hero-score">${scoreMarkup(snap.home, snap.away)}</div>`;
  } else if (st === 'upcoming') {
    pill = `<span class="fd-time-pill">${esc(fmtKickoff(m.kickoff))}</span>`;
    center = `<div class="fd-score fd-score-time" data-testid="hero-time">${esc(fmtTime(m.kickoff))}</div>`;
    cta = '전력 프리뷰 보기';
  } else {
    const sc = m.status === 'finished' ? m.result.score : liveSnapshot(m);
    pill = `<span class="fd-time-pill">종료</span>`;
    center = `<div class="fd-score" data-testid="hero-score">${scoreMarkup(sc.home, sc.away)}</div>`;
    cta = '결과 리포트 보기';
  }
  // v2.8.3 — 관심(알림 종으로 추가한 경기 / 관심팀 경기)은 '관심 ×' 토글 버튼, 일반 예정 경기는 작은 종(관심 추가) 버튼
  let toggle = '';
  if (interest) {
    toggle = `<button class="fd-interest-btn" type="button" data-act="hero-interest-toggle" data-match="${m.id}" data-interest="${interest}" aria-pressed="true" aria-label="${esc(heroInterestLabel(m, interest))}" data-testid="hero-interest-${idx}"><span class="fd-interest" data-interest="${interest}">관심${ico('close', 11)}</span></button>`;
  } else if (m.status === 'upcoming') {
    toggle = `<button class="fd-hero-bell" type="button" data-act="toggle-bell" data-match="${m.id}" aria-pressed="false" aria-label="${esc(h.name)} 대 ${esc(a.name)} 관심 경기 추가" data-testid="hero-bell-${idx}">${ico('bell', 16)}</button>`;
  }
  return `<div class="fd-slide ${st === 'live' ? 'is-live' : ''}" data-testid="hero-slide-${idx}" data-match="${m.id}" data-interest="${interest}">
    <div class="fd-slide-top">
      ${toggle}
      ${pill}
    </div>
    <a class="fd-slide-link" href="#/match/${m.id}" data-testid="hero-link-${idx}" aria-label="${esc(h.name)} 대 ${esc(a.name)} 경기방 열기">
      <div class="fd-slide-teams">
        <span class="fd-emblem">${emblem(m.homeId, 42)}</span>
        <strong class="fd-slide-title">${esc(h.short)} vs ${esc(a.short)}</strong>
        <span class="fd-emblem">${emblem(m.awayId, 42)}</span>
      </div>
      ${center}
      <div class="fd-slide-sub">${esc(slideAccent(m))}</div>
      <span class="fd-slide-cta" data-testid="${idx === 0 ? 'hero-enter' : `hero-enter-${idx}`}">${cta} ${ico('chevron', 16)}</span>
    </a>
  </div>`;
}

function installBannerHtml() {
  if (state.installDismissed || isStandalone()) return '';
  return `<div class="install-banner" data-testid="install-banner">
    <img class="ib-icon ib-icon-img" src="./icons/icon-192.png?v=3.3.64" width="36" height="36" alt="" draggable="false" data-testid="banner-icon">
    <div class="ib-text"><strong>TEAMLOOK SPORTS 앱으로 설치</strong><span>홈 화면에 추가하면 앱처럼 열려요</span></div>
    <button class="ib-btn" type="button" data-act="pwa-install" data-testid="banner-install">설치</button>
    <button class="ib-close" type="button" data-act="dismiss-install" aria-label="설치 배너 닫기" data-testid="banner-dismiss">${ico('close', 15)}</button>
  </div>`;
}

function newsMiniCard(n) {
  return `<button class="news-mini" type="button" data-act="open-news" data-id="${esc(n.id)}" data-testid="home-news-${esc(n.id)}">
    <span class="news-meta"><span class="news-sport">${esc(sportLabel(n.sport))}</span>${n.source ? `<span class="news-source" data-testid="home-news-source-${esc(n.id)}">출처 · ${esc(n.source)}</span>` : ''}<span class="news-time">· ${esc(newsTime(n))}</span></span>
    <strong>${esc(n.title)}</strong>
  </button>`;
}

function homeQuickGrid() {
  const today = (m) => dayDiffOf(m.kickoff) === 0;
  const cats = SPORTS.map((s) => {
    const ofSport = MATCHES.filter((m) => m.sport === s.id && today(m));
    const liveN = ofSport.filter((m) => effectiveStatus(m) === 'live').length;
    const upN = ofSport.filter((m) => effectiveStatus(m) === 'upcoming').length;
    return `<button class="fd-cat" type="button" data-act="home-cat" data-sport="${s.id}" data-testid="home-cat-${s.id}">
      <span class="fd-cat-ico">${sportIcon(s.id, 24)}</span>
      <span class="fd-cat-body"><strong>${esc(s.name)}</strong><span class="fd-cat-sub">${liveN ? `<b class="fd-live-txt">LIVE ${liveN}</b> · ` : ''}예정 ${upN}</span></span>
    </button>`;
  }).join('');
  return `<div class="fd-grid" data-testid="home-categories">${cats}</div>
  <div class="fd-shortcuts" data-testid="home-shortcuts">
    <button class="fd-shortcut" type="button" data-act="home-live-all" data-testid="home-live-all">${ico('live', 15)} LIVE 전체</button>
    <a class="fd-shortcut" href="#/standings" data-testid="home-standings-chip">${ico('sort', 15)} 순위표</a>
    <button class="fd-shortcut" type="button" data-act="open-koreans" data-testid="home-koreans-chip">${ico('globe', 15)} 코리안리거</button>
  </div>`;
}

function hotRooms() {
  return MATCHES.filter((m) => effectiveStatus(m) === 'live')
    .map((m) => {
      const sim = simStore[m.id];
      const users = sim ? sim.chatCount : (m.live && m.live.baseChatCount) || 0;
      return { m, users };
    })
    .sort((a, b) => b.users - a.users);
}

function homeHotRooms() {
  const rooms = hotRooms().slice(0, 3);
  const cards = rooms
    .map(({ m, users }, i) => {
      const h = TEAMS[m.homeId];
      const a = TEAMS[m.awayId];
      return `<a class="fd-hot" href="#/match/${m.id}" data-testid="hot-room-${i + 1}">
        <span class="fd-hot-rank">${i + 1}</span>
        <span class="fd-hot-line"><strong>${esc(h.short)} vs ${esc(a.short)}</strong><span class="fd-hot-sub"><i class="dot live-dot"></i>${users}명 응원 중 <em>·</em> ${esc(SPORT_NAME[m.sport])}</span></span>
        ${ico('chevron', 17)}
      </a>`;
    })
    .join('');
  return `<section class="fd-section" data-testid="home-hot-rooms">
    <div class="fd-sec-head"><h2>지금 뜨거운 응원방</h2><button class="more-link" type="button" data-act="open-hotrooms" data-testid="home-hotrooms-more">전체 보기 ${ico('chevron', 14)}</button></div>
    <div class="fd-hot-list">${cards || '<div class="empty-card">지금 진행 중인 응원방이 없어요.</div>'}</div>
    <p class="fd-sec-note">응원톡 참여 수 기준 · LIVE 경기방만 집계</p>
  </section>`;
}

function koreanLegionnaires() {
  return MATCHES.filter((m) => m.focusPlayer && m.focusPlayer.name && effectiveStatus(m) === 'upcoming').sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));
}

// v2.6.0 — 코리안리거 전체 목록: focusPlayer 경기(5) + 추가 선수(KOREAN_EXTRA)
function koreanPlayerList() {
  const base = koreanLegionnaires().map((m) => ({
    name: m.focusPlayer.name,
    note: m.focusPlayer.note,
    sport: m.sport,
    matchId: m.id,
    teamId: m.focusPlayer.teamId || '',
    line: `${m.leagueName} · ${TEAMS[m.homeId].short} vs ${TEAMS[m.awayId].short} · ${fmtKickoff(m.kickoff)}`,
  }));
  const extra = (KOREAN_EXTRA || []).map((k) => {
    const t = k.teamId && TEAMS[k.teamId] ? TEAMS[k.teamId] : null;
    return {
      name: k.name,
      note: k.note,
      sport: k.sport,
      matchId: null,
      teamId: k.teamId || '',
      teamName: k.teamName || '',
      line: t ? `${LEAGUE_NAME[t.leagueId] || ''} · ${t.name} · 예정 경기 없음` : `소속팀 ${k.teamName || ''} · 리그 준비 중`,
    };
  });
  return [...base, ...extra];
}

function homeKoreans() {
  const list = koreanLegionnaires();
  const allToday = list.length > 0 && list.every((m) => dayDiffOf(m.kickoff) === 0);
  const title = allToday ? '오늘의 코리안리거' : '다가오는 코리안리거';
  const cards = list
    .map((m) => {
      const fp = m.focusPlayer;
      return `<a class="fd-kr" href="#/match/${m.id}" data-testid="korean-${esc(fp.name)}">
        <span class="fd-kr-avatar">${esc(String(fp.name).charAt(0))}</span>
        <span class="fd-kr-body"><strong>${esc(fp.name)}</strong><span>${esc(fmtKickoff(m.kickoff))} · ${esc(TEAMS[m.homeId].short)} vs ${esc(TEAMS[m.awayId].short)}</span></span>
      </a>`;
    })
    .join('');
  return `<section class="fd-section" data-testid="home-koreans">
    <div class="fd-sec-head"><h2>${esc(title)}</h2><button class="more-link" type="button" data-act="open-koreans" data-testid="home-koreans-more">전체 보기 ${ico('chevron', 14)}</button></div>
    <div class="fd-kr-row">${cards || '<div class="empty-card">예정된 코리안리거 경기가 없어요.</div>'}</div>
  </section>`;
}

// -----------------------------------------------------------------------------
// 7-b. v2.9.0 — 홈 압축 피드 (시안: teamlook_feed_mockup_v2)
//   오프화이트(#F7F8FA) · 딥네이비(#10213A) · 얇은 헤어라인 · 그라데이션/광고/오즈 표기 0
//   · 기존 히어로 캐러셀(fd-carousel) · 2×2 종목 카드(fd-grid) · 뜨거운 응원방(fd-hot)은
//     원복·재활용을 위해 위 모듈(bigMatchSlides · heroSlideHtml · homeQuickGrid · homeHotRooms · setupCarousel)에
//     그대로 남겨 두고 renderHome()에서만 부르지 않는다.
//   · 표시 대상: 진행 중(모든 LIVE) + 예정(오늘, dayDiff 0) + 종료(오늘 종료 + 어제 종료).
//     종목 탭 숫자는 이 표시 대상 전체 기준(종료 포함, 필터 칩·리그 선택과 무관)으로 집계한다.
//   · 관심 = 알림 종으로 직접 구독(state.subscribedMatches) 또는 관심팀(state.favoriteTeamId) 경기.
// -----------------------------------------------------------------------------
const FEED_TABS = ['all', 'interest', 'football', 'basketball', 'volleyball', 'baseball', 'hockey'];
const FEED_FILTERS = ['all', 'major', 'interest'];
let FEED_ALL_LEAGUES = LEAGUES_META.map((l) => l.id);

function feedUi() {
  const u = state.ui || {};
  return {
    tab: FEED_TABS.includes(u.feedSport) ? u.feedSport : 'all',
    filter: FEED_FILTERS.includes(u.feedFilter) ? u.feedFilter : 'all',
    leagues: Array.isArray(u.feedLeagues) ? FEED_ALL_LEAGUES.filter((id) => u.feedLeagues.includes(id)) : [],
    sound: u.feedSound === true,
    simple: u.feedSimple === true,
    collapsed: Array.isArray(u.feedCollapsed) ? u.feedCollapsed.filter((k) => typeof k === 'string') : [],
    date: feedDateValue(),
  };
}
function feedSoundOn() {
  return !!(state.ui && state.ui.feedSound === true);
}
// v3.2.6 — 홈 날짜 이동 바: 'today' 또는 'YYYY-MM-DD' (과거 날짜 아카이브 보기)
function feedDateValue() {
  const v = ui.feedDate;
  return v && /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : 'today';
}
function feedSimpleOn() {
  return !!(state.ui && state.ui.feedSimple === true);
}
function feedLeagueKey(st, leagueId) {
  return `${st}|${leagueId}`;
}
function feedLeagueCollapsed(st, leagueId) {
  const list = state.ui && Array.isArray(state.ui.feedCollapsed) ? state.ui.feedCollapsed : [];
  return list.includes(feedLeagueKey(st, leagueId));
}
// v3.2.6 — 종료 경기 상태 배지: 축구는 홈승/무/홈패, 농구·배구·야구는 홈승/원정승 (v3.3.14: 배구·농구·야구는 무승부가 없어 동점이어도 '무' 배지 금지)
function feedResultBadge(m) {
  const sc = m.status === 'finished' && m.result ? m.result.score : liveSnapshot(m);
  if (!sc) return '';
  const hv = Number(sc.home);
  const av = Number(sc.away);
  if (!Number.isFinite(hv) || !Number.isFinite(av)) return '';
  if (hv === av) return m.sport === 'football' ? '무' : '';
  if (m.sport === 'football') return hv > av ? '홈승' : '홈패';
  return hv > av ? '홈승' : '원정승';
}
// v3.3.14 — 진행 중(live) 농구·배구 카드: [큰 점수] [가운데 배지] [큰 점수] 한 줄
//   · 배구: 큰 숫자 = 현재 세트 점수(live.anchorSet) · 배지 = '1세트' · 아래 줄 '세트 0 : 0'
//   · 농구: 큰 숫자 = 점수 · 배지 = '1Q 2:42' (남은 시간 없으면 '1Q') · 앞서는 쪽 숫자 강조
function liveSetInfoOf(m) {
  const a = (m && m.live && m.live.anchorSet) || null;
  if (!a) return { setNo: 1, home: 0, away: 0 };
  return { setNo: Number(a.setNo) || 1, home: Number(a.home) || 0, away: Number(a.away) || 0 };
}
function basketballBadgeClock(m) {
  let s = String((m && m.realClock) || '').trim();
  if (isHalftimeClockText(s)) return HALFTIME_LABEL; // v3.3.17 — 하프타임(하프타임 · HT · 2Q 0:00 · 2쿼터 종료)
  if (!s) return '';
  // '1쿼터 5:16' → '1Q 5:16' · '연장 3:20' → 'OT 3:20' · '1쿼터 진행' → '1Q'
  s = s.replace(/^(\d+)\s*쿼터/, '$1Q').replace(/^연장\s*(\d+)/, 'OT$1').replace(/^연장/, 'OT');
  s = s.replace(/\s*진행$/, '').trim();
  return s;
}
function liveScoreBadgeText(m) {
  if (m.sport === 'volleyball') return `${liveSetInfoOf(m).setNo}세트`;
  if (m.sport === 'basketball') return basketballBadgeClock(m) || 'LIVE';
  return '';
}
// v3.3.17 — 간단 모드 축구 진행 시간 배지: "64'" · "45'+6'" · 하프타임
function footballClockBadge(m, snap) {
  if (isHalftimeMatch(m, snap)) return HALFTIME_LABEL;
  const rc = String((m && m.realClock) || '').trim();
  if (rc) return rc;
  const min = parseInt(String((snap && snap.clock) || ''), 10);
  return Number.isFinite(min) ? `${min}'` : 'LIVE';
}
// v3.3.42 — 배구 홈 카드 세트 승수: 텍스트('세트 1 : 1') 대신 빨간 점(●)을 딴 세트 수만큼 나란히
// v3.3.43 — 점을 엠블럼 위에서 떼어 팀명 열 맨 위 일반 흐름으로 옮김(엠블럼·팀명·순위 겹침 0) · 점 0개인 쪽도 빈 자리만 둬 양 팀 높이 유지
//   · 진행 중 = live.anchorScore(세트 승수) · 종료 = result.score(세트 승수)
function vbSetsOf(m) {
  if (!m || m.sport !== 'volleyball') return { home: 0, away: 0 };
  const st = effectiveStatus(m);
  const sim = simStore[m.id];
  const a = st === 'finished'
    ? ((m.result && m.result.score) || (sim && sim.score) || {})
    : ((m.live && m.live.anchorScore) || (sim && sim.score) || (m.result && m.result.score) || {});
  return { home: Math.max(0, Math.floor(Number(a.home) || 0)), away: Math.max(0, Math.floor(Number(a.away) || 0)) };
}
function vbSetDotsHtml(m, side) {
  if (!m || m.sport !== 'volleyball') return '';
  const st = effectiveStatus(m);
  if (st !== 'live' && st !== 'finished') return '';
  const sets = vbSetsOf(m);
  const n = side === 'away' ? sets.away : sets.home;
  if (!n) return `<span class="vb-dots ${side} is-empty" data-testid="vb-dots-${side}-${esc(m.id)}" data-side="${side}" data-count="0" aria-hidden="true"></span>`;
  const show = Math.min(n, 4);
  const team = (TEAMS[side === 'away' ? m.awayId : m.homeId] || {}).short || '';
  let dots = '';
  for (let i = 0; i < show; i++) dots += '<i class="vb-dot" aria-hidden="true"></i>';
  return `<span class="vb-dots ${side}" data-testid="vb-dots-${side}-${esc(m.id)}" data-side="${side}" data-count="${n}" role="img" aria-label="${esc(team)} ${n}세트 획득">${dots}</span>`;
}
function liveBigScoreHtml(m, snap) {
  const vb = m.sport === 'volleyball';
  const info = vb ? liveSetInfoOf(m) : null;
  const hv = Number(vb ? info.home : (snap && snap.home));
  const av = Number(vb ? info.away : (snap && snap.away));
  const leadH = hv > av;
  const leadA = av > hv;
  const badge = liveScoreBadgeText(m);
  return `<span class="live-line" data-testid="live-line-${m.id}"><span class="live-line-num${leadH ? ' is-lead' : ''}" data-testid="live-num-home-${m.id}">${esc(hv)}</span><span class="live-line-badge" data-testid="live-badge-${m.id}">${esc(badge)}</span><span class="live-line-num${leadA ? ' is-lead' : ''}" data-testid="live-num-away-${m.id}">${esc(av)}</span></span>`;
}
// 날짜을 기준 풀(아카이브 날짜는 종료 기록만 정직하게 표시)
function archivePool(dateKey) {
  const fin = archiveFinishedOf(dateKey);
  return { live: [], upcoming: [], finished: fin, all: fin };
}
// v3.3.59 — 오늘 이후 날짜(내일·D+2…)는 아카이브가 아니라 MATCHES(예정 일정)에서 꺼낸다
function feedDateHasMatches(dateKey) {
  for (const m of MATCHES) {
    if (m && m.kickoff && kstDateKey(new Date(m.kickoff)) === dateKey) return true;
  }
  return false;
}
function futureFeedPool(dateKey) {
  const live = [], upcoming = [], finished = [];
  for (const m of MATCHES) {
    if (!m || !m.kickoff || kstDateKey(new Date(m.kickoff)) !== dateKey) continue;
    const st = effectiveStatus(m);
    (st === 'live' ? live : st === 'upcoming' ? upcoming : finished).push(m);
  }
  return { live, upcoming, finished, all: [...live, ...upcoming, ...finished] };
}

// 오늘 경기(진행 중·예정) + 최근 종료(오늘·어제) — 홈 피드의 표시 대상 전체
function feedPool() {
  const live = [];
  const upcoming = [];
  const finished = [];
  for (const m of MATCHES) {
    const st = effectiveStatus(m);
    if (st === 'live') live.push(m);
    else if (st === 'upcoming') {
      if (dayDiffOf(m.kickoff) === 0) upcoming.push(m);
    } else if (st === 'finished') {
      const dd = dayDiffOf(m.kickoff);
      if (dd === 0 || dd === -1) finished.push(m);
    }
  }
  return { live, upcoming, finished, all: [...live, ...upcoming, ...finished] };
}

// 주요경기 기준: 지금 진행 중(LIVE) + 데이터의 빅매치(SLIDE_ACCENT · 실데이터는 major 리그) + 관심 경기
function feedIsMajor(m) {
  return effectiveStatus(m) === 'live' || !!SLIDE_ACCENT[m.id] || !!m.realMajor || !!heroInterestOf(m);
}
function feedTabMatch(m, tab) {
  if (tab === 'all') return true;
  if (tab === 'interest') return !!heroInterestOf(m);
  return m.sport === tab;
}
function feedChipMatch(m, filter) {
  if (filter === 'major') return feedIsMajor(m);
  if (filter === 'interest') return !!heroInterestOf(m);
  return true;
}
function feedTabCounts(pool) {
  const counts = { all: pool.all.length, interest: 0, football: 0, basketball: 0, volleyball: 0, baseball: 0, hockey: 0 };
  for (const m of pool.all) {
    if (heroInterestOf(m)) counts.interest += 1;
    if (typeof counts[m.sport] === 'number') counts[m.sport] += 1;
  }
  return counts;
}
function feedVisibleList(fu, pool) {
  const base = pool.all.filter(
    (m) =>
      feedTabMatch(m, fu.tab) &&
      feedChipMatch(m, fu.filter) &&
      (!fu.leagues.length || fu.leagues.includes(m.leagueId))
  );
  return {
    live: base.filter((m) => effectiveStatus(m) === 'live'),
    upcoming: base.filter((m) => effectiveStatus(m) === 'upcoming'),
    finished: base.filter((m) => effectiveStatus(m) === 'finished'),
  };
}
function feedInterestRank(m) {
  const k = heroInterestOf(m);
  return k === 'sub' ? 0 : k === 'team' ? 1 : 2;
}
// 진행 중 — 관심 경기 최상단, 이후 시작이 빠른 순
function feedSortLive(arr) {
  return arr.slice().sort((a, b) => feedInterestRank(a) - feedInterestRank(b) || new Date(a.kickoff) - new Date(b.kickoff) || String(a.id).localeCompare(String(b.id)));
}
// 예정 — 관심 경기 최상단, 이후 킥오프 시간순
function feedSortUpcoming(arr) {
  return arr.slice().sort((a, b) => feedInterestRank(a) - feedInterestRank(b) || new Date(a.kickoff) - new Date(b.kickoff) || String(a.id).localeCompare(String(b.id)));
}
// 종료 — 오늘 종료 먼저, 이후 관심 경기 최상단 · 최근 시작 순
function feedSortFinished(arr) {
  const dayRank = (m) => (dayDiffOf(m.kickoff) === 0 ? 0 : 1);
  return arr.slice().sort((a, b) => dayRank(a) - dayRank(b) || feedInterestRank(a) - feedInterestRank(b) || new Date(b.kickoff) - new Date(a.kickoff) || String(a.id).localeCompare(String(b.id)));
}

// 경기방 참여자 수 — LIVE 시뮬레이션이 있으면 현재 수, 없으면 기존 경기방 기본 참여 수
function liveChatCount(m) {
  const sim = simStore[m.id];
  if (sim) return Number(sim.chatCount) || 0;
  return (m.live && Number(m.live.baseChatCount)) || 0;
}

// 순위표 데이터에서 팀 순위 매칭 — 없으면 빈 문자열(생략)
function feedRankText(teamId) {
  const t = TEAMS[teamId];
  if (!t) return '';
  const sum = teamStandingSummary(t);
  return sum && sum.rank ? `(${sum.rank}위)` : '';
}

// v3.0.5 — 홈 피드 카드 상단 2줄 구조: 1줄째는 리그명(+관심)과 상태 태그, 2줄째 바로 아래에 공식 한 줄을 카드 가로 정중앙에 전체 폭으로 표시
// v3.0.6 — 1줄째 상태 태그([중계중]/[예정]/[중계 마감])를 오른쪽 끝에서 카드 가로 정중앙으로 이동
//          (.feed-top 3열 그리드: 왼쪽 칸 벨+리그명(+관심) · 가운데 칸 상태 태그 · 오른쪽 칸 빈 스페이서 → 아래 해설·점수와 한 줄로 일직선)
// v3.0.7 — 진행 중 카드 2줄째를 "경기 시계 문구"("7회말 진행"·"3쿼터 진행"·"3세트 진행")에서
//          해당 경기 [AI 중계] 챗봇의 가장 최신 멘트 한 줄로 교체 (아래 빨간 시계 배지와 겹치는 문구 완전 제거 · 유저 응원톡 0건)
//   · 진행 중: 빨간 [중계중]   + 최신 [AI 중계] 공식 멘트 한 줄 (예: "64' 무고사 (도움 제르소)" · "칼앤서니 타운스, 자유투를 차분하게 성공합니다.")
//   · 예정:    네이비 [예정]   + "29라운드 · 17:07 시작" (태그와 '예정' 중복 제거)
//   · 종료:    빨간 [중계 마감] + 공식 한 줄 하이라이트 ("누구의 활약으로 승리" · 점수 알약 '종료'와 중복 문구 없음)
function feedStatusTag(st) {
  if (st === 'live') return { cls: 'live', text: '[중계중]' };
  if (st === 'upcoming') return { cls: 'up', text: '[예정]' };
  return { cls: 'end', text: '[중계 마감]' };
}

function feedTalkLine(m) {
  const st = effectiveStatus(m);
  if (m.real) return feedRealTalkLine(m, st);
  if (st === 'live') return feedLiveAiLine(m);
  if (st === 'upcoming') {
    const t = fmtTime(m.kickoff);
    return `${m.round ? `${m.round} · ` : ''}${t} 시작`;
  }
  return feedFinishLine(m);
}
// v3.1.0 — 실데이터 카드 2줄째: 점수표와 중복되지 않는 실제 정보만
//   · 진행 중: 경기장·국가   · 예정: 라운드·날짜·시각   · 종료: 승자 한 줄(스코어는 점수판과 중복이라 뺌)
function feedRealTalkLine(m, st) {
  if (st === 'live') return [m.venue, m.country].filter(Boolean).join(' · ') || m.leagueName || '';
  // v3.3.59 — 예정 카드: 가운데 큰 시각과 겹치지 않게 둘째 줄은 라운드·날짜만 (시각 중복 제거)
  if (st === 'upcoming') return `${m.round ? `${m.round} · ` : ''}${fmtDate(m.kickoff)}`;
  // v3.2.6 — 종료 카드는 가운데 홈승/무/홈패 배지로 결과를 보여 주므로 둘째 줄은 장소·국가(없으면 리그명)로
  return [m.venue, m.country].filter(Boolean).join(' · ') || m.round || m.leagueName || '';
}

// v3.0.7 — 진행 중 경기 2줄째: 해당 경기 [AI 중계] 챗봇의 가장 최신 멘트 한 줄
//   · 시뮬레이션(ensureSim)의 'ai' 피드에서 가장 최근 1건 → 아직 없으면(배구 시작 직후 등) 최근 이벤트로 만든 AI 중계 첫 멘트
//   · 유저 응원톡(kind 'fan'·'me')은 절대 쓰지 않는다 — kind 'ai' 공식 멘트만
//   · 경기 시계 문구("7회말 진행"·"3쿼터 진행"·"3세트 진행")는 아래 빨간 시계 배지와 겹쳐 완전 제거
function feedLiveAiLine(m) {
  const sim = simStore[m.id] || ensureSim(m);
  if (!sim) return '';
  for (let i = sim.feed.length - 1; i >= 0; i--) {
    const it = sim.feed[i];
    if (it && it.kind === 'ai') {
      const line = feedAiLineFromItem(m, sim, it);
      if (line) return line;
    }
  }
  const ev = sim.events.length ? sim.events[sim.events.length - 1] : null;
  if (ev) {
    const line = feedAiLineFromItem(m, sim, { text: sportCommentary(sim.clockType, ev, sim.ctx()), ev });
    if (line) return line;
  }
  return '';
}

// [AI 중계] 피드 1건 → 홈 카드 2줄째용 짧은 한 줄 (360px 1.25배 글자에서도 잘리지 않는 길이)
function feedAiLineFromItem(m, sim, item) {
  const ev = item && item.ev ? item.ev : null;
  if (ev && (ev.type === 'FullTime' || ev.type === EVENT.FULL)) {
    const h = TEAMS[m.homeId];
    const a = TEAMS[m.awayId];
    const sc = sim && sim.score ? `${sim.score.home}-${sim.score.away}` : '';
    return `경기 종료 · ${h ? h.short : ''} ${sc} ${a ? a.short : ''}`.replace(/\s+/g, ' ').trim();
  }
  if (m.sport === 'football' && ev) {
    const fl = feedFootballAiLine(m, sim, ev);
    if (fl) return fl;
  }
  return feedAiShortText(item && item.text);
}

// 축구 [AI 중계] → 공식 이벤트 한 줄: "64' 무고사 (도움 제르소)" · "26' 오스마르 옐로카드" · "57' VAR · 득점 취소" · "12' 흐름 정리 · 점유율 53-47"
function feedFootballAiLine(m, sim, ev) {
  const min = minuteLabel(ev);
  const player = ev.player || '';
  const assist = ev.assist || '';
  const sc = sim && sim.score ? `${sim.score.home}-${sim.score.away}` : '';
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const hs = h ? h.short : '';
  const as = a ? a.short : '';
  const prefix = min ? `${min} ` : '';
  if (ev.type === EVENT.GOAL) {
    if (ev.detail === 'own') return `${prefix}${player} (자책골)`;
    if (ev.detail === 'penalty') return `${prefix}${player} (페널티킥)`;
    if (ev.detail === 'missed_penalty') return `${prefix}${player} (PK 실축)`;
    return assist ? `${prefix}${player} (도움 ${assist})` : `${prefix}${player}`;
  }
  if (ev.type === EVENT.CARD) {
    if (ev.detail === 'second_yellow') return `${prefix}${player} 경고 누적 퇴장`;
    if (ev.detail === 'red') return `${prefix}${player} 레드카드`;
    return `${prefix}${player} 옐로카드`;
  }
  if (ev.type === EVENT.SUBST) return assist ? `${prefix}${player} 교체 투입` : `${prefix}${player} 교체`;
  if (ev.type === EVENT.VAR) {
    const map = { goal_cancelled: '득점 취소', goal_confirmed: '득점 인정', penalty_confirmed: '페널티킥 선언', penalty_cancelled: '페널티킥 취소', check: '체크' };
    return `${prefix}VAR · ${map[ev.detail] || '체크'}`;
  }
  if (ev.type === EVENT.FLOW) {
    const p = ev.stats && ev.stats.possession ? ev.stats.possession : null;
    return p ? `${prefix}흐름 정리 · 점유율 ${p.home}-${p.away}` : `${prefix}흐름 정리`;
  }
  if (ev.type === EVENT.START) {
    if (ev.detail === 'second_half') return `후반 시작 · ${sc}`;
    return `킥오프! ${hs} vs ${as}`;
  }
  if (ev.type === EVENT.HALF) return `전반 종료 · ${sc}`;
  if (ev.type === EVENT.FULL) return `경기 종료 · ${hs} ${sc} ${as}`;
  return '';
}

// 농구·배구·야구 [AI 중계] 문장 → 홈 카드 2줄째용 짧은 한 줄
//   · 꼬리에 붙은 점수 나열("LAL 33 : 28 뉴욕" · "3세트 19-16" · "세트 스코어 …")은 카드 점수판과 겹쳐 떼어낸다 (표기 'N : M' → 'N-M')
//   · 쿼터·회·세트 종료 멘트는 점수를 짧게 붙여 남긴다 ("1쿼터 종료! LAL 30-26 뉴욕" · "3세트 종료! 인천 흥국생명 25-23")
//   · 두 문장 이상으로 길면 첫 문장만 ("제일런 브런슨의 2점슛 성공! 뉴욕 닉스 공격이 …" → "제일런 브런슨의 2점슛 성공!")
function feedAiShortText(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const tidy = (s) => s.replace(/(\d+)\s*:\s*(\d+)/g, '$1-$2');
  const setEnd = t.match(/^(\d+세트 종료!)\s*(.+?)이\s*(\d+-\d+)로/);
  if (setEnd) return `${setEnd[1]} ${setEnd[2]} ${setEnd[3]}`;
  let parts = t.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const isScoreTail = (s) => /^\d+세트\s+\d+-\d+$/.test(s) || /^세트 스코어/.test(s) || /\d+\s*:\s*\d+/.test(s);
  if (parts.length > 1 && isScoreTail(parts[parts.length - 1])) {
    if (/(종료|재개)!$/.test(parts[0]) && parts.length === 2) return tidy(parts.join(' '));
    parts = parts.slice(0, -1);
  }
  let line = tidy(parts.join(' '));
  if (line.length > 30 && parts.length > 1) line = tidy(parts[0]);
  return line;
}

// v3.0.7 — 시뮬레이션 중 새 [AI 중계] 멘트가 올라오면 홈 카드 2줄째도 즉시 최신 멘트로 교체한다
function syncHomeFeedAiLine(match) {
  if (!match || !ui.route || ui.route.name !== 'home') return false;
  const card = document.querySelector(`.feed-card[data-match="${match.id}"]`);
  if (!card || card.dataset.status !== 'live') return false;
  const el = card.querySelector('.feed-subline');
  if (!el) return false; // v3.3.52 — 간단(컴팩트) 카드·2줄째 없는 카드에서는 AI 한 줄을 다시 만들지 않는다(불필요한 시뮬레이터 재진입 방지)
  const next = feedLiveAiLine(match);
  if (!next || el.textContent === next) return false;
  el.textContent = next;
  return true;
}

// 종료 경기 상단 공식 한 줄 하이라이트 — keyPlayers(MVP·결승 기록)와 결과로 "누구의 활약으로 승리" 한 줄
function feedFinishLine(m) {
  try {
    const data = finishedData(m);
    const sc = data.score || {};
    const hg = Number(sc.home);
    const ag = Number(sc.away);
    if (!Number.isFinite(hg) || !Number.isFinite(ag)) return '';
    const h = TEAMS[m.homeId];
    const a = TEAMS[m.awayId];
    const kp = (Array.isArray(data.keyPlayers) ? data.keyPlayers : []).filter((p) => p && p.name && p.line);
    const clean = (s) => String(s || '').replace(/\d+'(?:\s*,\s*\d+')*\s*/g, '').replace(/\s+/g, ' ').trim();
    const hero = kp.find((p) => p.tag === 'MVP') || kp[0] || null;
    if (hg === ag) {
      const eq = kp.find((p) => /동점/.test(p.line));
      if (eq) return `${eq.name} ${clean(eq.line)}로 ${hg}-${ag} 무승부`;
      if (hero) return `${hero.name} ${clean(hero.line)} 활약 · ${hg}-${ag} 무승부`;
      return `${hg}-${ag} 무승부`;
    }
    const winner = hg > ag ? h : a;
    const dec = kp.find((p) => /결승/.test(p.line));
    const pick = hero || dec;
    if (!pick) return `${winner.short} 승리`;
    const line = clean(pick.line);
    if (!line) return `${winner.short} 승리`;
    if (/결승/.test(line) || /활약$/.test(line)) return `${pick.name} ${line}으로 승리`;
    return `${pick.name} ${line} 활약으로 승리`;
  } catch (err) {
    return '';
  }
}

// 상태 알약 — 진행 중: LIVE 64' / 4Q 02:14 / 4세트 18:16 / LIVE 7회말 · 예정: 예정 · 종료: 종료
function feedPillInfo(m, st, snap) {
  if (st === 'live') {
    // v3.3.17 — 하프타임이면 빨간 시간 배지에 '하프타임' (LIVE 45' 금지)
    if (isHalftimeMatch(m, snap)) return { cls: 'live ht', text: HALFTIME_LABEL };
    if (m.sport === 'football') {
      const c = String((snap && snap.clock) || '').trim();
      if (c && /'$/.test(c)) return { cls: 'live', text: `LIVE ${c}` }; // "77'" · "45'+9'"
      const min = parseInt(c, 10);
      return { cls: 'live', text: Number.isFinite(min) ? `LIVE ${min}'` : 'LIVE' };
    }
    if (m.sport === 'basketball') return { cls: 'live', text: (snap && snap.clock) || 'LIVE' };
    // v3.3.14 — 배구: 큰 숫자(현재 세트 점수) 옆 아래 줄에 세트 스코어를 작게 ('세트 0 : 0')
    if (m.sport === 'volleyball') return { cls: 'live vb-sets', text: `세트 ${snap ? snap.home : 0} : ${snap ? snap.away : 0}` };
    return { cls: 'live', text: `LIVE ${(snap && snap.clock) || ''}`.trim() };
  }
  if (st === 'upcoming') return { cls: 'up', text: '예정' };
  return { cls: 'end', text: '종료' };
}

function feedNameClass(name) {
  // v3.1.2 — 한글 팀명은 글자 폭이 넓어 글자 수(공백 제외)로 카드 글자 크기를 조절한다
  const g = Array.from(String(name || '').replace(/\s+/g, '')).length;
  if (g <= 4) return '';
  if (g === 5) return 'is-long';
  return 'is-xlong';
}

// v3.3.17 — 홈 스코어보드 카드: 축구 경고(노랑)·퇴장(빨강) 딱지 — 해당 팀 이름/순위 바로 아래
//   · 실제 ESPN 공식 집계(m.cards)만 · 0건인 쪽은 아무것도 그리지 않는다 · 딱지 1장이면 아이콘만, 2장 이상이면 아이콘+숫자
// v3.3.18 — 퇴장 시각(redMins)이 있으면 빨간 딱지 옆에 작은 빨간 글씨로 (예 20' 53') 표기
function teamCardsHtml(m, side) {
  if (!m || m.sport !== 'football') return '';
  const c = m.cards && m.cards[side];
  if (!c) return '';
  const y = Math.max(0, Math.floor(Number(c.y) || 0));
  const r = Math.max(0, Math.floor(Number(c.r) || 0));
  if (!y && !r) return '';
  const parts = [];
  if (r > 0) {
    parts.push(`<span class="tcard tcard-r" data-testid="tcard-red-${side}-${esc(m.id)}" data-count="${r}" aria-label="퇴장 ${r}명"><i class="tcard-ico" aria-hidden="true"></i>${r > 1 ? `<b>${r}</b>` : ''}</span>`);
    const redMins = Array.isArray(c.redMins) ? c.redMins.filter((x) => /^\d+'(?:\+\d+')?$/.test(String(x))) : [];
    if (redMins.length) parts.push(`<span class="tcard-mins" data-testid="tcard-red-mins-${side}-${esc(m.id)}" aria-label="퇴장 시각 ${esc(redMins.join(' '))}">${esc(redMins.join(' '))}</span>`);
  }
  if (y > 0) parts.push(`<span class="tcard tcard-y" data-testid="tcard-yellow-${side}-${esc(m.id)}" data-count="${y}" aria-label="경고 ${y}명"><i class="tcard-ico" aria-hidden="true"></i>${y > 1 ? `<b>${y}</b>` : ''}</span>`);
  return `<span class="team-cards" data-testid="team-cards-${side}-${esc(m.id)}">${parts.join('')}</span>`;
}

// v3.3.63 — 홈 카드·프리뷰 `참고 배당`(국내·해외) · 직전 대비 변동 화살표(상승 ▲ 초록 · 하락 ▼ 빨강)
//   · agency_info.json games[id].oddsRef 의 실제 값만 표시 · 없으면 '—' · 구매/베팅 링크 0
function oddsNumText(v) {
  const n = Number(v);
  if (v === null || v === undefined || !Number.isFinite(n) || n <= 0) return '';
  return n.toFixed(2);
}
function oddsArrowHtml(dir) {
  const d = dir === 'up' || dir === 'down' ? dir : '';
  return `<i class="od-arw${d ? ' is-' + d : ''}" aria-hidden="true">${d === 'up' ? '▲' : d === 'down' ? '▼' : ''}</i>`;
}
function oddsCellHtml(v, dir, cls, testid) {
  const num = oddsNumText(v);
  const d = dir === 'up' || dir === 'down' ? dir : 'none';
  // v3.3.64 — 다섯 자리 배당(11.50 등)은 칸 안에서 화살표와 겹치지 않게 글자를 한 단계 줄인다(is-wide)
  const wide = num.length >= 5 ? ' is-wide' : '';
  return `<span class="${cls}${num ? '' : ' is-none'}${wide}" data-dir="${d}"${testid ? ` data-testid="${esc(testid)}"` : ''}>${oddsArrowHtml(dir)}<b class="od-num">${num || '—'}</b></span>`;
}
function oddsSideOf(o, market, side) {
  const mb = o && o[market] && typeof o[market] === 'object' ? o[market] : null;
  if (!mb) return null;
  if (side === 'domestic') {
    if (market === 'main') return mb.domestic && typeof mb.domestic === 'object' ? mb.domestic : null;
    return { home: mb.home, draw: mb.draw, away: mb.away, under: mb.under, over: mb.over };
  }
  return mb.overseas && typeof mb.overseas === 'object' ? mb.overseas : null;
}
function oddsDeltaOf(o, market, side) {
  const mb = o && o[market] && typeof o[market] === 'object' ? o[market] : null;
  const dl = mb && mb.delta && typeof mb.delta === 'object' ? mb.delta[side] : null;
  return dl && typeof dl === 'object' ? dl : {};
}
function oddsHasValue(obj) {
  if (!obj || typeof obj !== 'object') return false;
  return ['home', 'draw', 'away', 'under', 'over'].some((k) => oddsNumText(obj[k]) !== '');
}
// v3.3.64 — 홈 카드 중앙 콤팩트 박스 배당표: 왼쪽 바깥 라벨(국내/해외 2줄) + 1px 테두리·칸선 박스(2행)
//   · 축구 3칸(승·무·패) · 농구·배구·하키·야구 2칸(홈·원정) · 상단 승·무·패 헤더 행 없음 · 값 없음은 '—' · 가짜 값 0
function feedOddsHtml(m) {
  const ag = agencyInfoOf(m);
  const o = ag && ag.oddsRef && typeof ag.oddsRef === 'object' ? ag.oddsRef : null;
  const is3 = m.sport === 'football';
  const cols = is3 ? 3 : 2;
  const keys = is3 ? ['home', 'draw', 'away'] : ['home', 'away'];
  const sideRow = (side) => {
    const src = oddsSideOf(o, 'main', side) || {};
    const dl = oddsDeltaOf(o, 'main', side);
    return `<div class="fo-row fo-${side}" data-testid="feed-odds-${side}-${esc(m.id)}">${keys.map((k) => oddsCellHtml(src[k], dl[k], 'fo-v', `feed-odds-${side}-${k}-${m.id}`)).join('')}</div>`;
  };
  return `<div class="feed-odds" data-testid="feed-odds-${esc(m.id)}" data-cols="${cols}" data-state="${o ? 'on' : 'empty'}"><span class="fo-lbs"><span class="fo-lb" data-testid="feed-odds-lb-domestic-${esc(m.id)}">국내</span><span class="fo-lb" data-testid="feed-odds-lb-overseas-${esc(m.id)}">해외</span></span><div class="fo-box" data-testid="feed-odds-box-${esc(m.id)}">${sideRow('domestic')}${sideRow('overseas')}</div></div>`;
}
function oddsLineText(line, kind, sport) {
  const n = Number(line);
  if (line === null || line === undefined || !Number.isFinite(n)) return '';
  if (kind === 'total') {
    const unit = sport === 'football' || sport === 'hockey' ? '골' : '점';
    return `기준선 ${n.toFixed(1)}${unit}`;
  }
  return `기준선 홈 ${n > 0 ? '+' : ''}${n.toFixed(1)}`;
}
function previewOddsBlockHtml(title, sub, m, o, market, keys, labels) {
  const dSrc = oddsSideOf(o, market, 'domestic') || {};
  const oSrc = oddsSideOf(o, market, 'overseas') || {};
  if (!oddsHasValue(dSrc) && !oddsHasValue(oSrc)) return '';
  const dDl = oddsDeltaOf(o, market, 'domestic');
  const oDl = oddsDeltaOf(o, market, 'overseas');
  const cols = keys.length;
  const head = `<div class="pvo-row pvo-head" aria-hidden="true"><span class="pvo-lb"></span>${labels.map((t) => `<span class="pvo-v pvo-col">${esc(t)}</span>`).join('')}</div>`;
  const row = (side, lb, src, dl) => `<div class="pvo-row pvo-${side}" data-testid="pv-odds-${market}-${side}"><span class="pvo-lb">${lb}</span>${keys.map((k) => oddsCellHtml(src[k], dl[k], 'pvo-v', `pv-odds-${market}-${side}-${k}`)).join('')}</div>`;
  return `<div class="pvo-block" data-testid="pv-odds-${market}" data-cols="${cols}">
    <div class="pvo-top"><strong class="pvo-name">${esc(title)}</strong>${sub ? `<span class="pvo-line">${esc(sub)}</span>` : ''}</div>
    <div class="pvo-grid" data-cols="${cols}">${head}${row('domestic', '국내', dSrc, dDl)}${row('overseas', '해외', oSrc, oDl)}</div>
  </div>`;
}
function previewOddsHtml(m) {
  const ag = agencyInfoOf(m);
  const o = ag && ag.oddsRef && typeof ag.oddsRef === 'object' ? ag.oddsRef : null;
  if (!o) return '';
  const is3 = m.sport === 'football';
  const blocks = [];
  const mainB = previewOddsBlockHtml((o.main && o.main.name) || (is3 ? '승무패' : '승패'), is3 ? '홈 · 무 · 원정' : '홈 · 원정', m, o, 'main', is3 ? ['home', 'draw', 'away'] : ['home', 'away'], is3 ? ['승', '무', '패'] : ['홈', '원정']);
  if (mainB) blocks.push(mainB);
  if (o.handicap && typeof o.handicap === 'object') {
    const hb = previewOddsBlockHtml('핸디캡', oddsLineText(o.handicap.line, 'handicap', m.sport), m, o, 'handicap', is3 ? ['home', 'draw', 'away'] : ['home', 'away'], is3 ? ['홈', '무', '원정'] : ['홈', '원정']);
    if (hb) blocks.push(hb);
  }
  if (o.total && typeof o.total === 'object') {
    const tb = previewOddsBlockHtml('언오버', oddsLineText(o.total.line, 'total', m.sport), m, o, 'total', ['under', 'over'], ['언더', '오버']);
    if (tb) blocks.push(tb);
  }
  if (!blocks.length) return '';
  return `<section class="card pv-card pv-odds" data-testid="pv-odds">
    <div class="card-head"><h2>참고 배당</h2><span class="sub">국내 · 해외</span></div>
    <div class="pvo-list">${blocks.join('')}</div>
  </section>`;
}
function feedCardHtml(m) {
  if (feedSimpleOn()) return feedCompactCardHtml(m);
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const st = effectiveStatus(m);
  const interest = heroInterestOf(m);
  const subbed = bellSubbed(m.id);
  const snap = st === 'live' ? liveSnapshot(m) : null;
  let centerMain = '';
  let finHome = false;
  let finAway = false;
  const liveLineSport = st === 'live' && (m.sport === 'basketball' || m.sport === 'volleyball');
  // v3.3.64 — 진행 중 카드(농구·배구 큰 점수 줄 제외): [홈점수] [LIVE 배지] [원정점수] 한 줄 — 참고 화면과 같은 중앙 점수 행
  const liveInline = st === 'live' && !liveLineSport;
  const pill = feedPillInfo(m, st, snap);
  // v3.3.38 — 농구(가운데 배지=시계) · 배구(배지=현재 세트, 큰 숫자=현재 세트 점수) 아래 회색 알약 숨김 · v3.3.59 예정 카드의 '예정' 알약 중복 제거 · v3.3.64 진행 중 인라인 배지(점수 사이)는 아래 알약을 그리지 않는다
  const hidePill = liveInline || (st === 'live' && (m.sport === 'basketball' || m.sport === 'volleyball')) || st === 'upcoming';
  if (st === 'live') {
    if (liveInline) {
      const lh = Number(snap.home);
      const la = Number(snap.away);
      finHome = Number.isFinite(lh) && Number.isFinite(la) && lh > la;
      finAway = Number.isFinite(lh) && Number.isFinite(la) && la > lh;
      centerMain = `<span class="feed-res-num${finHome ? ' is-win' : ''}" data-testid="feed-score-home-${m.id}">${esc(snap.home)}</span><span class="feed-pill ${pill.cls}" data-testid="feed-pill-${m.id}">${esc(pill.text)}</span><span class="feed-res-num${finAway ? ' is-win' : ''}" data-testid="feed-score-away-${m.id}">${esc(snap.away)}</span>`;
    } else {
      centerMain = liveBigScoreHtml(m, snap);
    }
  }
  else if (st === 'upcoming') centerMain = esc(fmtTime(m.kickoff));
  else {
    // v3.2.6 — 종료 카드: 승리 팀 점수 강조 + 가운데 상태 배지(홈승/무/홈패 · 농구·배구·야구는 홈승/원정승)
    const sc = m.status === 'finished' && m.result ? m.result.score : liveSnapshot(m);
    finHome = Number(sc.home) > Number(sc.away);
    finAway = Number(sc.away) > Number(sc.home);
    const rb = feedResultBadge(m);
    // v3.3.14 — 배지가 없는 종목(배구·농구 동점 등)은 빈 회색 박스를 만들지 않고 콜론만 둔다
    centerMain = `<span class="feed-res-num${finHome ? ' is-win' : finAway ? ' is-lose' : ''}" data-testid="feed-score-home-${m.id}">${esc(sc.home)}</span>${rb ? `<span class="feed-res-badge" data-testid="feed-res-badge-${m.id}">${esc(rb)}</span>` : `<span class="feed-res-sep feed-colon" data-testid="feed-res-badge-${m.id}"></span>`}<span class="feed-res-num${finAway ? ' is-win' : finHome ? ' is-lose' : ''}" data-testid="feed-score-away-${m.id}">${esc(sc.away)}</span>`;
  }
  const hr = feedRankText(m.homeId);
  const ar = feedRankText(m.awayId);
  const talk = feedTalkLine(m);
  const castHtml = st === 'live' ? liveCastHtml(m) : '';
  const tag = feedStatusTag(st);
  const bellLabel = `${h.name} 대 ${a.name} 관심 경기 ${subbed ? '해제' : '추가'} · 이 경기 알림`;
  // v3.3.59 — 종료 경기에는 관심 경기 알림 벨을 두지 않는다(이미 끝난 경기) · 관심 벨에는 상태 단서(aria-pressed·title·data-state)를 붙인다
  const bell = st === 'finished' ? '' : `<button class="feed-bell ${subbed ? 'on' : ''}" type="button" data-act="feed-bell" data-match="${m.id}" aria-pressed="${subbed}" data-state="${subbed ? 'on' : 'off'}" aria-label="${esc(bellLabel)}" title="${esc(subbed ? '관심 경기 해제 · 알림 끄기' : '관심 경기 추가 · 알림 켜기')}" data-testid="feed-bell-${m.id}">${ico(subbed ? 'bellFill' : 'bell', 19)}</button>`;
  const homeNameCls = `${feedNameClass(h.short)}${st === 'finished' ? (finHome ? ' is-win' : finAway ? ' is-lose' : '') : ''}`;
  const awayNameCls = `${feedNameClass(a.short)}${st === 'finished' ? (finAway ? ' is-win' : finHome ? ' is-lose' : '') : ''}`;
  const cardHome = teamCardsHtml(m, 'home');
  const cardAway = teamCardsHtml(m, 'away');
  // v3.3.0 — 응원 투표 · 응원방 접속자 제거 → 경기 정보 / 실시간 중계 / 경기 결과 링크만
  let foot = '';
  if (st === 'finished') {
    // v3.3.59 — 종료 카드는 첫 구간(1Q)만 잘라 보여 주던 요약 제거 (전체 구간은 '경기 결과' 상세의 구간별 점수표에서)
    foot = `<div class="feed-fin feed-fin-right"><a class="feed-room" href="${matchHref(m.id, 'home')}" data-testid="feed-room-${m.id}">경기 결과 ${ico('chevron', 14)}</a></div>`;
  } else {
    foot = `<a class="feed-room feed-room-right" href="${matchHref(m.id, 'home')}" data-testid="feed-room-${m.id}">${st === 'live' ? '실시간 중계' : '경기 정보'} ${ico('chevron', 14)}</a>`;
  }
  return `<article class="feed-card" data-real="${m.real ? '1' : '0'}" data-status="${st}" data-match="${m.id}" data-sport="${m.sport}" data-league="${m.leagueId}" data-interest="${interest}" data-testid="feed-card-${m.id}">
    <div class="feed-top"><span class="feed-top-left">${bell}${interest && st !== 'finished' ? '<span class="feed-int-tag" data-testid="feed-int-' + m.id + '">관심</span>' : ''}</span><span class="feed-tag ${tag.cls}" data-testid="feed-tag-${m.id}">${esc(tag.text)}</span></div>
    ${castHtml || (talk ? `<div class="feed-subline" data-testid="feed-talk-${m.id}">${esc(talk)}</div>` : '')}
    <a class="feed-main" href="${matchHref(m.id, 'home')}" aria-label="${esc(h.name)} 대 ${esc(a.name)} 경기방 열기" data-testid="feed-link-${m.id}">
      <div class="feed-team home"><span class="feed-emblem">${emblem(m.homeId, 34)}</span><div class="feed-team-txt">${vbSetDotsHtml(m, 'home')}<strong class="${homeNameCls}" title="${esc(h.name)}" data-testid="feed-team-home-${m.id}">${esc(h.short)}</strong>${(hr || cardHome) ? `<span class="feed-team-meta">${hr ? `<span data-testid="feed-rank-home-${m.id}">${esc(hr)}</span>` : ''}${cardHome}</span>` : ''}</div></div>
      <div class="feed-center"><div class="feed-score${st === 'upcoming' ? ' feed-score-time' : ''}${st === 'finished' ? ' feed-score-fin' : ''}${liveInline ? ' feed-score-inline' : ''}${liveLineSport ? ' feed-score-liveline' : ''}" data-testid="feed-score-${m.id}">${centerMain}</div>${st === 'finished' || hidePill ? '' : `<span class="feed-pill ${pill.cls}" data-testid="feed-pill-${m.id}">${esc(pill.text)}</span>`}${feedOddsHtml(m)}</div>
      <div class="feed-team away"><span class="feed-emblem">${emblem(m.awayId, 34)}</span><div class="feed-team-txt">${vbSetDotsHtml(m, 'away')}<strong class="${awayNameCls}" title="${esc(a.name)}" data-testid="feed-team-away-${m.id}">${esc(a.short)}</strong>${(ar || cardAway) ? `<span class="feed-team-meta">${ar ? `<span data-testid="feed-rank-away-${m.id}">${esc(ar)}</span>` : ''}${cardAway}</span>` : ''}</div></div>
    </a>
    <div class="feed-foot">${foot}</div>
  </article>`;
}

// v3.3.15 — 홈 진행 중 스코어보드 카드의 실시간 해설 티커(실제 문자 중계 최신 1건 · 허구 문구 금지)
//   · 점수판 위 텍스트 자리(기존 talk 줄)를 대신한다 — 1~2줄 클램프, 골/득점은 은은한 강조
//   · lastCast 없는 진행 중 경기(WKBL·KOVO 등)는 줄 자체를 그리지 않는다
const LIVE_CAST_GOAL_KINDS = { goal: 1, og: 1, pen: 1 };
function liveCastTeamPrefixes(m) {
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  return [h.name, h.short, a.name, a.short]
    .filter((x) => x && String(x).trim())
    .map((x) => String(x).trim())
    .concat([m.leagueName || ''])
    .filter(Boolean);
}
function liveCastText(m, x) {
  let t = String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  // '맨체스터 유나이티드 · 마커스 래시퍼드 …' 처럼 앞의 팀명은 카드에 이미 있으므로 떼어 낸다
  for (const p of liveCastTeamPrefixes(m)) {
    if (t.startsWith(p + ' · ')) { t = t.slice(p.length + 3).trim(); break; }
  }
  return t;
}
// v3.3.59 — 경기 시계·해설 시각에서 쿼터 번호를 읽는다: '3쿼터 2:28' → 3 · '4Q' → 4 · '연장 1:20' → 10
function feedQuarterNo(text) {
  const s = String(text || '');
  const m = /(\d+)\s*(?:Q|쿼터|Quarter)/i.exec(s);
  if (m) return parseInt(m[1], 10);
  if (/연장|OT/i.test(s)) return 10;
  return null;
}
function liveCastHtml(m) {
  const c = m && m.lastCast;
  if (!m || !c || !c.x) return '';
  const k = String(c.k || 'info');
  const goal = !!LIVE_CAST_GOAL_KINDS[k];
  const scoreLike = k === 'score' || k === 'three';
  const cls = goal ? ' is-goal' : (scoreLike ? ' is-score' : '');
  const t = String(c.t || '').trim();
  const text = liveCastText(m, c.x);
  if (!text) return '';
  // v3.3.59 — 해설 시각은 '해설' 딱지로 구분한다(중앙 시계는 경기 시계, 위 줄은 문자 중계 시각).
  //   · 해설이 지금 경기 시계보다 이전 쿼터에서 온 줄이면(쿼터 전환 직후 지난 쿼터 중계 폴백 등) '지난 쿼터 해설'로 표시해 혼동 0
  const cq = feedQuarterNo(t);
  const lq = feedQuarterNo(m.realClock || '');
  const stale = cq != null && lq != null && cq < lq;
  const kicker = stale ? '지난 쿼터 해설' : '해설';
  return `<div class="feed-cast${cls}${stale ? ' is-stale' : ''}" data-testid="feed-cast-${esc(m.id)}" data-kind="${esc(k)}" data-stale="${stale ? '1' : '0'}"><i class="feed-cast-dot" aria-hidden="true"></i><em class="feed-cast-kicker">${esc(kicker)}</em>${t ? `<b class="feed-cast-time">${esc(t)}</b>` : ''}<span class="feed-cast-text">${esc(text)}</span></div>`;
}

// v3.2.6 — 간단 모드 카드: 한 줄 컴팩트(홈팀 · 점수/시간 · 원정팀) — 탭하면 경기방으로 이동
function feedCompactCardHtml(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const st = effectiveStatus(m);
  const snap = st === 'live' ? liveSnapshot(m) : null;
  // v3.3.44 — 간단 모드 고정 열 그리드: 홈 점수는 오른쪽 정렬 · ':' 는 모든 행에서 같은 x · 원정 점수는 왼쪽 정렬 (1·2·3자리 동일)
  const scPair = (hv, av, hw, aw) => `<span class="fc-val home${hw ? ' is-win' : aw ? ' is-lose' : ''}">${esc(hv)}</span><span class="fc-colon">:</span><span class="fc-val away${aw ? ' is-win' : hw ? ' is-lose' : ''}">${esc(av)}</span>`;
  let mid = '';
  let midCls = '';
  if (st === 'live') {
    if (m.sport === 'volleyball') {
      const si = liveSetInfoOf(m);
      mid = scPair(si.home, si.away, si.home > si.away, si.away > si.home);
    } else {
      mid = scPair(snap.home, snap.away, false, false);
    }
    midCls = ' is-live';
  } else if (st === 'upcoming') {
    mid = `<span class="fc-time">${esc(fmtTime(m.kickoff))}</span>`;
    midCls = ' is-up';
  } else {
    const sc = m.status === 'finished' && m.result ? m.result.score : liveSnapshot(m);
    mid = scPair(sc.home, sc.away, Number(sc.home) > Number(sc.away), Number(sc.away) > Number(sc.home));
    midCls = ' is-fin';
  }
  const badge = st === 'finished' ? feedResultBadge(m) : (st === 'live' ? (m.sport === 'football' ? footballClockBadge(m, snap) : (m.sport === 'basketball' || m.sport === 'volleyball' ? liveScoreBadgeText(m) : '')) : '');
  // v3.3.52 — 대칭 3열[홈 1fr | 중앙 고정폭(시간·점수) | 원정 1fr] · 꺾쇠는 우측 끝 absolute · 배지는 점수 아래 가운데
  //   · 시간 '14:00' · 점수 ':' · 배지('2Q 10:59'·'홈승'·'3세트') 모두 카드 가로 정중앙 축 위에 선다
  return `<article class="feed-card feed-card-compact" data-real="${m.real ? '1' : '0'}" data-status="${st}" data-match="${m.id}" data-sport="${m.sport}" data-league="${m.leagueId}" data-testid="feed-card-${m.id}">
    <a class="fc-line" href="${matchHref(m.id, 'home')}" aria-label="${esc(h.name)} 대 ${esc(a.name)} 경기방 열기" data-testid="feed-link-${m.id}">
      <span class="fc-side home"><span class="fc-emblem">${emblem(m.homeId, 22)}</span><strong class="${feedNameClass(h.short)}" data-testid="feed-team-home-${m.id}">${esc(h.short)}</strong></span>
      <span class="fc-center"><span class="fc-mid${midCls}" data-testid="feed-score-${m.id}">${mid}</span><em class="fc-badge${badge ? '' : ' is-empty'}" data-testid="feed-res-badge-${m.id}"${badge ? '' : ' aria-hidden="true"'}>${badge ? esc(badge) : ''}</em></span>
      <span class="fc-side away"><strong class="${feedNameClass(a.short)}" data-testid="feed-team-away-${m.id}">${esc(a.short)}</strong><span class="fc-emblem">${emblem(m.awayId, 22)}</span></span>
      ${ico('chevron', 14, 'fc-chev')}
    </a>
  </article>`;
}

// v3.3.3 — 기본 포그라운드 알림음 「골 팡파르」(C5 → E5 → G5 → C6 상승 차임 · 오빠가 직접 듣고 고른 3번 골 팡파르)
//   · 1순위: sounds/goal-fanfare.mp3 (원본 3_fanfare.mp3 와 동일 파일)
//   · 폴백: 오디오 파일이 아직 언락 안 됐거나(제스처 전) · 오프라인 · 로드 실패면 같은 주파수·타이밍의 Web Audio 합성이 대신 울린다
const GOAL_FANFARE_URL = './sounds/goal-fanfare.mp3';
const GOAL_FANFARE_NOTES = [
  { freq: 523.25, at: 0.00, len: 0.45, amp: 0.75 }, // C5
  { freq: 659.25, at: 0.12, len: 0.45, amp: 0.80 }, // E5
  { freq: 783.99, at: 0.24, len: 0.55, amp: 0.85 }, // G5
  { freq: 1046.5, at: 0.36, len: 0.68, amp: 1.00 }, // C6
];
// v3.3.30 — 알림음 선택 (MY > 알림 설정 > 알림음) · 골 팡파르 설명에서 음표 표기 제거
//   · 1번 골 팡파르는 기존 그대로 sounds/goal-fanfare.mp3 + Web Audio 합성 폴백
//   · 나머지는 Web Audio 합성이라 0원 · 즉시 · 오프라인에서도 울린다
//   · v3.3.59 — 성우(음성) 알림음 3종 제거 · 벨소리만 유지 + 뚜렷이 구분되는 벨 2종 추가(총 6종)
//   · v3.3.40 — 각 알림음 설명을 모바일 1줄에 들어오는 짧은 한글로 통일
const ALERT_SOUNDS = [
  { id: 'fanfare', name: '골 팡파르', desc: '밝고 경쾌한 4음 팡파르' },
  { id: 'whistle', name: '휘슬', desc: '심판 휘슬 · 짧은 알림' },
  { id: 'chime', name: '깔끔한 차임벨', desc: '부드럽고 조용한 벨 2음' },
  { id: 'horn', name: '스타디움 호른', desc: '묵직한 경기장 호른' },
  { id: 'double_bell', name: '경쾌한 더블 벨', desc: '따르릉 두 번 · 가벼운 벨' },
  { id: 'crystal_chime', name: '맑은 크리스탈 차임', desc: '높고 맑은 유리 종 3음' },
];
const DEFAULT_ALERT_SOUND = 'fanfare';
function alertSoundId() {
  const id = state.ui && state.ui.feedSoundId;
  return ALERT_SOUNDS.some((s) => s.id === id) ? id : DEFAULT_ALERT_SOUND;
}
function alertSoundMeta(id) {
  const want = id || alertSoundId();
  return ALERT_SOUNDS.find((s) => s.id === want) || ALERT_SOUNDS[0];
}
const feedChime = { ctx: null, audio: null, audioOk: true, plays: 0, filePlays: 0, synthPlays: 0, lastSource: '', lastSound: '', lastError: '', unlocked: false };

function goalFanfareAudio() {
  if (feedChime.audio) return feedChime.audio;
  try {
    const el = new Audio(GOAL_FANFARE_URL);
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.addEventListener('error', () => {
      feedChime.audioOk = false;
      feedChime.lastError = 'audio-error';
    });
    feedChime.audio = el;
    return el;
  } catch (err) {
    feedChime.audioOk = false;
    feedChime.lastError = String((err && err.message) || err);
    return null;
  }
}

// 첫 사용자 제스처에서 Web Audio 잠금 해제 + mp3 미리 로드 (이후 폴링·실시간 변동 알림음도 바로 울리게)
function unlockGoalFanfare() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC && !feedChime.ctx) feedChime.ctx = new AC();
    const ctx = feedChime.ctx;
    if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume();
  } catch (err) { /* ignore */ }
  try { goalFanfareAudio(); } catch (err) { /* ignore */ }
  feedChime.unlocked = true;
}
['pointerdown', 'touchstart', 'keydown'].forEach((ev) => {
  document.addEventListener(ev, () => { if (!feedChime.unlocked) unlockGoalFanfare(); }, { capture: true, passive: true });
});

// v3.3.30 — 알림음 합성 공용 AudioContext (없으면 만들고, 잠겨 있으면 풀어 준다)
function ensureChimeCtx() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!feedChime.ctx) feedChime.ctx = new AC();
    const ctx = feedChime.ctx;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return ctx;
  } catch (err) {
    feedChime.lastError = String((err && err.message) || err);
    return null;
  }
}
// 폴백: 3_fanfare.mp3 와 같은 주파수(C5→E5→G5→C6)·타이밍·배음 구조를 Web Audio 로 합성
function playGoalFanfareSynth() {
  try {
    const ctx = ensureChimeCtx();
    if (!ctx) return false;
    const now = ctx.currentTime + 0.01;
    GOAL_FANFARE_NOTES.forEach((n) => {
      // 기본음 + 2배음(0.35) + 3배음(0.12) — mp3 원본과 같은 종소리 배음
      [[1, 1, 5.2], [2, 0.35, 7.0], [3, 0.12, 10.0]].forEach(([mult, pamp, decay]) => {
        const t0 = now + n.at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq * mult, t0);
        const peak = 0.2 * n.amp * pamp;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(peak, t0 + 0.008);
        gain.gain.setTargetAtTime(0.0001, t0 + 0.008, 1 / decay);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + n.len + 0.05);
      });
    });
    feedChime.synthPlays += 1;
    feedChime.lastSource = 'synth';
    feedChime.lastSound = 'fanfare';
    return true;
  } catch (err) {
    feedChime.lastError = String((err && err.message) || err);
    return false;
  }
}

// v3.3.30 — 휘슬: 심판 호각. 높은 사각파를 빠른 떨림(38Hz)으로 흔들어 2번 짧게 분다
function playWhistleSynth() {
  try {
    const ctx = ensureChimeCtx();
    if (!ctx) return false;
    const now = ctx.currentTime + 0.01;
    const blast = (at, dur) => {
      const t0 = now + at;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2880, t0);
      osc.frequency.linearRampToValueAtTime(2960, t0 + 0.03);
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(38, t0);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(90, t0);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
      gain.gain.setValueAtTime(0.14, t0 + Math.max(0.03, dur - 0.05));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      lfo.start(t0);
      osc.stop(t0 + dur + 0.03);
      lfo.stop(t0 + dur + 0.03);
    };
    blast(0, 0.16);
    blast(0.21, 0.24);
    feedChime.synthPlays += 1;
    feedChime.lastSource = 'synth';
    feedChime.lastSound = 'whistle';
    return true;
  } catch (err) {
    feedChime.lastError = String((err && err.message) || err);
    return false;
  }
}

// v3.3.30 — 깔끔한 차임벨: 부드러운 사인 벨 2음(G5 → C6) · 낮은 음량 · 긴 여운
const CHIME_BELL_NOTES = [
  { freq: 783.99, at: 0.00, len: 1.15, amp: 0.55 }, // G5
  { freq: 1046.5, at: 0.18, len: 1.35, amp: 0.62 }, // C6
];
function playChimeBellSynth() {
  try {
    const ctx = ensureChimeCtx();
    if (!ctx) return false;
    const now = ctx.currentTime + 0.01;
    CHIME_BELL_NOTES.forEach((n) => {
      [[1, 1, 3.2], [2, 0.22, 4.6], [3, 0.06, 6.5]].forEach(([mult, pamp, decay]) => {
        const t0 = now + n.at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq * mult, t0);
        const peak = 0.16 * n.amp * pamp;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(peak, t0 + 0.012);
        gain.gain.setTargetAtTime(0.0001, t0 + 0.012, 1 / decay);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + n.len + 0.05);
      });
    });
    feedChime.synthPlays += 1;
    feedChime.lastSource = 'synth';
    feedChime.lastSound = 'chime';
    return true;
  } catch (err) {
    feedChime.lastError = String((err && err.message) || err);
    return false;
  }
}

// v3.3.30 — 스타디움 호른: 낮은 톱니파를 로우패스로 눌러 0.7초 묵직하게 울리는 경기장 호른
function playStadiumHornSynth() {
  try {
    const ctx = ensureChimeCtx();
    if (!ctx) return false;
    const now = ctx.currentTime + 0.005;
    const dur = 0.72;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.linearRampToValueAtTime(900, now + dur);
    filter.Q.setValueAtTime(0.7, now);
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.2, now + 0.045);
    master.gain.setValueAtTime(0.2, now + 0.42);
    master.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    filter.connect(master);
    master.connect(ctx.destination);
    [[146.83, 0.6], [147.9, 0.4], [220, 0.25], [293.66, 0.3]].forEach(([fr, amp]) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fr, now);
      osc.frequency.linearRampToValueAtTime(fr * 0.985, now + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    });
    feedChime.synthPlays += 1;
    feedChime.lastSource = 'synth';
    feedChime.lastSound = 'horn';
    return true;
  } catch (err) {
    feedChime.lastError = String((err && err.message) || err);
    return false;
  }
}

// v3.3.59 — 경쾌한 더블 벨: 짧고 밝은 벨을 두 번 연달아(따르릉) · 종소리 배음(2.76배·5.4배)으로 또렷하게
function playDoubleBellSynth() {
  try {
    const ctx = ensureChimeCtx();
    if (!ctx) return false;
    const now = ctx.currentTime + 0.01;
    const strike = (at, freq, amp) => {
      [[1, 1, 7.5], [2.76, 0.4, 9.5], [5.4, 0.14, 12]].forEach(([mult, pamp, decay]) => {
        const t0 = now + at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * mult, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(amp * pamp, t0 + 0.004);
        gain.gain.setTargetAtTime(0.0001, t0 + 0.004, 1 / decay);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.85);
      });
    };
    strike(0, 1318.51, 0.2); // E6
    strike(0.22, 1567.98, 0.22); // G6 — 두 번째가 살짝 높게
    feedChime.synthPlays += 1;
    feedChime.lastSource = 'synth';
    feedChime.lastSound = 'double_bell';
    return true;
  } catch (err) {
    feedChime.lastError = String((err && err.message) || err);
    return false;
  }
}

// v3.3.59 — 맑은 크리스탈 차임: 높은 유리 종 소리가 C6 → E6 → G6 로 또르르 올라가는 3음
const CRYSTAL_CHIME_NOTES = [
  { freq: 1046.5, at: 0.00, len: 1.25, amp: 0.5 }, // C6
  { freq: 1318.51, at: 0.16, len: 1.3, amp: 0.52 }, // E6
  { freq: 1567.98, at: 0.32, len: 1.55, amp: 0.56 }, // G6
];
function playCrystalChimeSynth() {
  try {
    const ctx = ensureChimeCtx();
    if (!ctx) return false;
    const now = ctx.currentTime + 0.01;
    CRYSTAL_CHIME_NOTES.forEach((n) => {
      [[1, 1, 2.6], [2.0, 0.3, 3.6], [4.0, 0.1, 5.2]].forEach(([mult, pamp, decay]) => {
        const t0 = now + n.at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq * mult, t0);
        const peak = 0.15 * n.amp * pamp;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(peak, t0 + 0.006);
        gain.gain.setTargetAtTime(0.0001, t0 + 0.006, 1 / decay);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + n.len + 0.05);
      });
    });
    feedChime.synthPlays += 1;
    feedChime.lastSource = 'synth';
    feedChime.lastSound = 'crystal_chime';
    return true;
  } catch (err) {
    feedChime.lastError = String((err && err.message) || err);
    return false;
  }
}

// 골 팡파르 재생 — mp3 먼저, 실패하면(언락 전·오프라인·로드 실패) Web Audio 합성으로 폴백
function playFanfareChime() {
  const el = feedChime.audioOk ? goalFanfareAudio() : null;
  if (el) {
    try {
      el.pause();
      el.currentTime = 0;
      el.volume = 1;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          feedChime.filePlays += 1;
          feedChime.lastSource = 'file';
          feedChime.lastSound = 'fanfare';
        }).catch((err) => {
          feedChime.lastError = String((err && err.name) || err);
          playGoalFanfareSynth();
        });
      } else {
        feedChime.filePlays += 1;
        feedChime.lastSource = 'file';
        feedChime.lastSound = 'fanfare';
      }
      feedChime.plays += 1;
      return true;
    } catch (err) {
      feedChime.lastError = String((err && err.message) || err);
    }
  }
  if (playGoalFanfareSynth()) {
    feedChime.plays += 1;
    return true;
  }
  return false;
}

// v3.3.30 — 알림음 id 로 재생 (지정한 id 가 없으면 지금 선택한 알림음) · v3.3.59 성우(음성) 제거 후 벨소리 6종만
function playAlertSound(id) {
  const want = ALERT_SOUNDS.some((s) => s.id === id) ? id : alertSoundId();
  feedChime.lastSound = want;
  if (want === 'whistle') {
    const ok = playWhistleSynth();
    if (ok) feedChime.plays += 1;
    return ok;
  }
  if (want === 'chime') {
    const ok = playChimeBellSynth();
    if (ok) feedChime.plays += 1;
    return ok;
  }
  if (want === 'horn') {
    const ok = playStadiumHornSynth();
    if (ok) feedChime.plays += 1;
    return ok;
  }
  if (want === 'double_bell') {
    const ok = playDoubleBellSynth();
    if (ok) feedChime.plays += 1;
    return ok;
  }
  if (want === 'crystal_chime') {
    const ok = playCrystalChimeSynth();
    if (ok) feedChime.plays += 1;
    return ok;
  }
  return playFanfareChime();
}

// 지금 선택한 알림음을 재생 — 모든 알림(실시간 득점·시작·종료·30분 전·테스트)이 이 함수를 쓴다
function playFeedChime(ev) {
  return playAlertSound(alertSoundId(), ev);
}

// 같은 스크롤 위치를 유지한 채 다시 그리기 (종 토글·투표처럼 목록 맨 위로 튀면 안 되는 동작용)
function rerenderKeepScroll() {
  const top = viewEl.scrollTop;
  render();
  viewEl.scrollTop = top;
  requestAnimationFrame(() => {
    viewEl.scrollTop = top;
  });
}

// v3.0.8 — 경기방 탭 바 바로 아래에 패널 첫 카드가 오도록 스크롤 정렬 (live-tab · up-tab 공용)
function alignRoomPanelToTabs() {
  requestAnimationFrame(() => {
    const tabsEl = document.querySelector('#view .room-tabs');
    const panel = document.querySelector('#view .room-panels');
    if (!tabsEl || !panel) {
      viewEl.scrollTop = 0;
      return;
    }
    const tabsH = tabsEl.getBoundingClientRect().height;
    const offsetInView = panel.getBoundingClientRect().top - viewEl.getBoundingClientRect().top;
    viewEl.scrollTop = Math.max(0, Math.round(viewEl.scrollTop + offsetInView - tabsH));
  });
}

// 리그 선택 바텀 시트 — 현재 데이터의 전체 리그 체크/해제 · 전체 선택 · 적용
function feedLeagueSheetHtml() {
  const draft = Array.isArray(ui.feedLeagueDraft) ? ui.feedLeagueDraft : FEED_ALL_LEAGUES;
  const pool = feedPool();
  const cnt = (lid) => pool.all.filter((m) => m.leagueId === lid).length;
  const groups = SPORTS.map((sp) => {
    const ls = LEAGUES_META.filter((l) => l.sport === sp.id);
    return `<div class="lg-group"><div class="lg-sport">${esc(sp.name)}</div><div class="lg-opts">${ls
      .map((l) => {
        const on = draft.includes(l.id);
        return `<button class="lg-opt ${on ? 'on' : ''}" type="button" role="checkbox" aria-checked="${on}" data-act="feed-league-toggle" data-league="${l.id}" data-testid="league-opt-${l.id}"><span class="lg-check" aria-hidden="true">${on ? ico('check', 13) : ''}</span><span class="lg-name">${esc(l.name)}</span><em class="lg-n">${cnt(l.id)}</em></button>`;
      })
      .join('')}</div></div>`;
  }).join('');
  return `${sheetHead('리그 선택')}
    <div class="sheet-sub" data-testid="league-sheet-sub">체크한 리그 경기만 모아서 보여요 · <b data-testid="league-sel-count">${draft.length}</b>/${FEED_ALL_LEAGUES.length}개 선택</div>
    <div class="lg-tools"><button class="mini-btn navy" type="button" data-act="feed-league-all" data-testid="league-all">전체 선택</button><button class="mini-btn" type="button" data-act="feed-league-none" data-testid="league-none">선택 해제</button></div>
    <div class="lg-groups" data-testid="league-options">${groups}</div>
    <div class="sheet-actions">
      <button class="btn" type="button" data-act="close-sheet" data-testid="league-cancel">취소</button>
      <button class="btn navy" type="button" data-act="feed-league-apply" data-testid="league-apply">적용</button>
    </div>`;
}

// 응원 투표 시트 — 카드 하단 투표 막대/문구를 누르면 열린다 (기존 투표 상태 state.votes 연동)
function feedVoteSheetHtml(matchId) {
  const m = MATCH_MAP[matchId];
  if (!m) return '';
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const st = voteStats(m.id);
  const rawTotal = st.home + st.away;
  const total = rawTotal || 1;
  const hp = rawTotal ? Math.min(100, Math.max(0, Math.round((st.home / rawTotal) * 100))) : 50;
  const ap = rawTotal ? 100 - hp : 50;
  const picked = st.mine === 'home' ? h.short : st.mine === 'away' ? a.short : '';
  const noVotes = rawTotal === 0;
  return `${sheetHead('응원 투표')}
    <p class="sheet-desc">${esc(h.short)} vs ${esc(a.short)} · 누가 이길까요? 누른 팀을 한 번 더 누르면 취소돼요.</p>
    <div class="vote-btns">
      <button class="vote-btn home ${st.mine === 'home' ? 'picked' : ''}" type="button" data-act="feed-vote-cast" data-match="${m.id}" data-side="home" aria-pressed="${st.mine === 'home'}" data-testid="feed-vote-home">
        ${emblem(m.homeId, 26)}<span><strong>${esc(h.short)}</strong><em>${noVotes ? '홈' : `${hp}%`}</em></span>
      </button>
      <button class="vote-btn away ${st.mine === 'away' ? 'picked' : ''}" type="button" data-act="feed-vote-cast" data-match="${m.id}" data-side="away" aria-pressed="${st.mine === 'away'}" data-testid="feed-vote-away">
        ${emblem(m.awayId, 26)}<span><strong>${esc(a.short)}</strong><em>${noVotes ? '원정' : `${ap}%`}</em></span>
      </button>
    </div>
    <div class="vote-bars" aria-hidden="${noVotes ? 'true' : 'false'}"><div class="vote-bar home" style="width:${noVotes ? 0 : hp}%"></div><div class="vote-bar away" style="width:${noVotes ? 0 : ap}%"></div></div>
    <p class="vote-meta" data-testid="feed-vote-meta">${st.mine ? `현재 <b>${total}</b>표 · <b>${esc(picked)}</b>에 투표했어요` : (m.real ? '아직 표가 없어요 · 첫 표를 남겨 보세요' : `현재 <b>${total}</b>표 · 투표하면 내 표가 더해져요 (데모 집계)`)}</p>
    <div class="sheet-actions">
      <a class="btn navy" href="${matchHref(m.id, 'home')}" data-testid="feed-vote-room">경기방 가기</a>
      <button class="btn" type="button" data-act="close-sheet" data-testid="feed-vote-close">닫기</button>
    </div>`;
}

function feedEmptyHtml(fu, counts, pool) {
  // v3.1.0 — 실데이터 모드에서는 가짜 경기로 채우지 않고 실제 서비스형 빈 상태를 보여 준다
  if (LIVE_MATCHES.loaded) {
    if (fu.tab !== 'all' && fu.tab !== 'interest' && (counts[fu.tab] || 0) === 0) {
      return `<div class="empty-card feed-empty feed-empty-real" data-testid="feed-empty"><strong class="feed-empty-title" data-testid="feed-empty-title">오늘 예정된 경기가 없습니다</strong><span class="feed-empty-sub">${esc(SPORT_NAME[fu.tab] || '')} 경기는 오늘 실제 편성이 없어요. 다른 종목을 확인해 보세요.</span></div>`;
    }
    if (pool.all.length === 0) {
      return `<div class="empty-card feed-empty feed-empty-real" data-testid="feed-empty"><strong class="feed-empty-title" data-testid="feed-empty-title">오늘 예정된 경기가 없습니다</strong><span class="feed-empty-sub">오늘 편성된 실제 경기가 없어요. 잠시 뒤 다시 확인해 주세요.</span></div>`;
    }
    if (fu.tab === 'interest' && (counts.interest || 0) === 0) {
      return `<div class="empty-card feed-empty feed-empty-real" data-testid="feed-empty"><strong class="feed-empty-title" data-testid="feed-empty-title">관심 등록한 경기가 없습니다</strong><span class="feed-empty-sub">종목별 경기에서 종 아이콘을 눌러 관심 경기를 추가해 보세요.</span><button class="mini-btn navy feed-reset" type="button" data-act="feed-reset" data-testid="feed-reset">필터 초기화</button></div>`;
    }
  }
  return `<div class="empty-card feed-empty" data-testid="feed-empty">조건에 맞는 경기가 없어요. 필터를 바꿔 보세요.<button class="mini-btn navy feed-reset" type="button" data-act="feed-reset" data-testid="feed-reset">필터 초기화</button></div>`;
}

// v3.1.2 — 홈 압축 피드 리그별 묶음
//   · 상태 섹션(진행 중 / 예정 / 종료) 안에서 먼저 종목 순서(축구 → 농구 → 배구 → 야구)로 나누고(종목 헤더)
//     그 안에서 현재 필터에 남은 경기를 리그 단위로 묶는다(먼저 나온 리그 순서 유지)
//   · 각 리그 묶음 상단에 경계선 머리글(리그 로고 + 한글 리그명 + 우측 N경기)을 넣는다
//   · N경기는 그 종목·리그 묶음에 실제로 렌더되는 카드 수(= 현재 종목 탭 · 필터 · 리그선택 적용 후)와 같다
const FEED_SPORT_ORDER = ['football', 'basketball', 'volleyball', 'baseball', 'hockey'];

function feedSportGroups(list) {
  const map = new Map();
  for (const m of list || []) {
    const key = m.sport || 'other';
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(m);
  }
  const known = FEED_SPORT_ORDER.filter((sp) => map.has(sp));
  const rest = [...map.keys()].filter((sp) => !FEED_SPORT_ORDER.includes(sp));
  return [...known, ...rest].map((sp) => ({ sport: sp, name: SPORT_NAME[sp] || sp, matches: map.get(sp) }));
}

function feedLeagueGroups(list) {
  const order = [];
  const map = new Map();
  for (const m of list || []) {
    const key = m.leagueId || m.leagueName || '기타';
    let g = map.get(key);
    if (!g) {
      g = { leagueId: key, name: m.leagueName || '리그', logo: m.leagueLogo || LEAGUE_LOGOS[key] || '', flag: m.countryFlag || '', matches: [] };
      map.set(key, g);
      order.push(g);
    }
    if (!g.flag && m.countryFlag) g.flag = m.countryFlag;
    g.matches.push(m);
  }
  return order;
}

function feedSportHeadHtml(sg, st) {
  return `<div class="feed-sport-head" data-testid="feed-sport-head-${esc(st)}-${esc(sg.sport)}" data-sport="${esc(sg.sport)}" data-status="${esc(st)}" data-n="${sg.matches.length}">
      <span class="feed-sport-title">${sportIcon(sg.sport, 16)}<span class="feed-sport-name">${esc(sg.name)}</span></span>
      <em class="feed-sport-n" data-testid="feed-sport-n-${esc(st)}-${esc(sg.sport)}">${sg.matches.length}경기</em>
    </div>`;
}

// v3.2.6 — 리그 접기/펴기 헤더: [리그로고/국기] 리그명 (N) [⌃/⌄] + 우측 ↑(맨 위로)
// v3.3.28 — 오른쪽 화살표 옆 중복 종목 아이콘 제거 · 화살표(⌃/⌄·↑) 굵기 2.6 · 크기 20/18px 로 강화
function feedLeagueHeadHtml(g, st, sport) {
  const key = feedLeagueKey(st, g.leagueId);
  const collapsed = feedLeagueCollapsed(st, g.leagueId);
  const lurl = g.logo && /^https:\/\//.test(String(g.logo)) ? String(g.logo) : '';
  const furl = !lurl && g.flag && /^https:\/\//.test(String(g.flag)) ? String(g.flag) : '';
  const img = lurl || furl;
  const logo = img
    ? `<img class="league-logo" src="${esc(img)}" alt="" width="16" height="16" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-testid="feed-group-logo-${esc(st)}-${esc(g.leagueId)}" onerror="this.remove()">`
    : '';
  return `<div class="feed-lg-head${collapsed ? ' is-collapsed' : ''}" data-testid="feed-lg-head-${esc(st)}-${esc(g.leagueId)}" data-league="${esc(g.leagueId)}" data-status="${esc(st)}" data-n="${g.matches.length}" data-collapsed="${collapsed ? '1' : '0'}">
      <button class="feed-lg-toggle" type="button" data-act="feed-lg-toggle" data-key="${esc(key)}" aria-expanded="${collapsed ? 'false' : 'true'}" aria-label="${esc(g.name)} ${g.matches.length}경기 ${collapsed ? '펼치기' : '접기'}" data-testid="feed-lg-toggle-${esc(st)}-${esc(g.leagueId)}">
        <span class="feed-lg-title">${logo}<span class="feed-lg-name">${esc(g.name)}</span><em class="feed-lg-n" data-testid="feed-lg-n-${esc(st)}-${esc(g.leagueId)}">(${g.matches.length})</em></span>
        <span class="feed-lg-side">${ico('chevron', 20, collapsed ? 'feed-lg-chev' : 'feed-lg-chev is-open', '2.6')}</span>
      </button>
      <button class="feed-lg-top" type="button" data-act="scroll-top" aria-label="맨 위로" data-testid="feed-lg-top-${esc(st)}-${esc(g.leagueId)}">${ico('arrowUp', 18, '', '2.6')}</button>
    </div>`;
}

// v3.3.18 — 홈 최상단 '★ 관심 경기' 고정 묶음: 종(관심 경기) 켠 경기를 진행 중 → 예정(시간순) → 종료(최신순) 순서 그대로 한 줄로 잇는다
//   · 종목별 재그룹으로 순서가 섞이지 않게, 바로 앞 카드와 리그가 바뀔 때만 작은 리그 머리글을 붙인다
function feedPinnedHtml(list) {
  if (!list || !list.length) return '';
  const out = [];
  let lastKey = '';
  for (const m of list) {
    const key = `${effectiveStatus(m)}|${m.leagueId || m.leagueName || ''}`;
    if (key !== lastKey) {
      const sp = SPORT_NAME[m.sport] || '';
      out.push(`<div class="feed-pin-lg" data-testid="feed-pin-lg" data-league="${esc(m.leagueId || '')}"><span>${esc(m.leagueName || '리그')}</span>${sp ? `<em>${esc(sp)}</em>` : ''}</div>`);
      lastKey = key;
    }
    out.push(feedCardHtml(m));
  }
  return `<div class="feed-group feed-pin-group" data-testid="feed-group-pinned" data-status="pinned" data-n="${list.length}">${out.join('')}</div>`;
}

function feedGroupsHtml(list, st) {
  if (!list || !list.length) return '';
  return feedSportGroups(list)
    .map(
      (sg) => `<section class="feed-sport" data-testid="feed-sport-${esc(st)}-${esc(sg.sport)}" data-sport="${esc(sg.sport)}" data-status="${esc(st)}" data-n="${sg.matches.length}">
      ${feedSportHeadHtml(sg, st)}
      ${feedLeagueGroups(sg.matches)
        .map((g) => {
          const collapsed = feedLeagueCollapsed(st, g.leagueId);
          return `<div class="feed-group${collapsed ? ' is-collapsed' : ''}" data-testid="feed-group-${esc(st)}-${esc(g.leagueId)}" data-league="${esc(g.leagueId)}" data-sport="${esc(sg.sport)}" data-status="${esc(st)}" data-n="${g.matches.length}" data-collapsed="${collapsed ? '1' : '0'}">
        ${feedLeagueHeadHtml(g, st, sg.sport)}
        ${collapsed ? '' : g.matches.map(feedCardHtml).join('')}
      </div>`;
        })
        .join('')}
    </section>`
    )
    .join('');
}

// v3.2.6 — 상단 날짜 이동 바: [< 28] [오늘(12.29) 📅] [30 >] + 우측 [상세 ON/OFF] 토글
function feedDateBarHtml(fu, todayKey) {
  const viewKey = fu.date === 'today' ? todayKey : fu.date;
  const prevKey = shiftDateKey(viewKey, -1);
  const nextKey = shiftDateKey(viewKey, 1);
  const pp = dateKeyParts(prevKey);
  const np = dateKeyParts(nextKey);
  const vp = dateKeyParts(viewKey);
  const prevHas = prevKey === todayKey || ARCHIVES.dates.includes(prevKey) || !!archiveRecordOf(prevKey);
  // v3.3.59 — 다음 날 버튼: 과거 아카이브뿐 아니라 내일 이후 예정 일정(MATCHES)이 있는 날짜도 이동 가능
  const nextHas = nextKey === todayKey || ARCHIVES.dates.includes(nextKey) || !!archiveRecordOf(nextKey) || (nextKey > todayKey && (feedDateHasMatches(nextKey) || MATCHES.some((m) => dateKeyKst(m.kickoff) === nextKey)));
  const centerLabel = viewKey === todayKey ? `오늘(${vp.md})` : `${vp.md} (${vp.wd})`;
  // v3.3.52 — 오른쪽 '간단' 버튼 → 필 토글 스위치: 상세 ON(파란 트랙·노브 오른쪽 = 상세 카드) / 상세 OFF(슬레이트 트랙·노브 왼쪽 = 간단 카드)
  const detailOn = !fu.simple;
  return `<div class="feed-datebar" data-testid="feed-datebar" data-view-date="${esc(viewKey)}">
    <button class="fd-step fd-prev${prevHas ? '' : ' is-dim'}" type="button" data-act="feed-date-step" data-step="-1" aria-label="이전 날짜 ${esc(pp.md)}" data-testid="feed-date-prev"${prevHas ? '' : ' disabled'} aria-disabled="${prevHas ? 'false' : 'true'}">${ico('chevron', 15, 'fd-chev')}<span>${esc(pp.md)}</span></button>
    <button class="fd-today${viewKey === todayKey ? ' is-today' : ''}" type="button" data-act="feed-date" data-value="today" aria-label="오늘 경기 보기" data-testid="feed-date-today"><span>${esc(centerLabel)}</span>${ico('calendar', 15)}</button>
    <button class="fd-step fd-next${nextHas ? '' : ' is-dim'}" type="button" data-act="feed-date-step" data-step="1" aria-label="다음 날짜 ${esc(np.md)}" data-testid="feed-date-next"${nextHas ? '' : ' disabled'} aria-disabled="${nextHas ? 'false' : 'true'}"><span>${esc(np.md)}</span>${ico('chevron', 15)}</button>
    <button class="fd-toggle${detailOn ? ' on' : ''}" type="button" data-act="feed-simple" role="switch" aria-checked="${detailOn}" aria-label="상세 보기 ${detailOn ? '켜짐' : '꺼짐'} · 누르면 ${detailOn ? '간단 보기' : '상세 보기'}로 전환" data-testid="feed-simple" data-state="${detailOn ? 'on' : 'off'}"><span class="fdt-knob" aria-hidden="true"></span><span class="fdt-label" data-testid="feed-detail-label">${detailOn ? '상세 ON' : '상세 OFF'}</span></button>
  </div>`;
}

function renderHome() {
  const fu = feedUi();
  // v3.1.0 — 오늘 실데이터를 불러오는 동안에는 샘플 경기를 보여 주지 않는다 (잠김 없이 깔끔한 로딩 상태)
  if (!LIVE_MATCHES.loaded && !LIVE_MATCHES.error) {
    return `
      ${installBannerHtml()}
      <section class="feed-wrap" data-testid="home-feed-loading">
        <div class="feed-loading" data-testid="feed-loading" role="status"><i class="feed-spinner" aria-hidden="true"></i><span>오늘 경기 데이터를 불러오는 중이에요…</span></div>
      </section>
      <div class="home-footer">TEAMLOOK SPORTS · 오늘 경기 데이터를 불러오는 중</div>
    `;
  }
  const todayKey = kstDateKey();
  const viewDate = fu.date;
  const viewIsFuture = viewDate !== 'today' && /^\d{4}-\d{2}-\d{2}$/.test(viewDate) && viewDate > todayKey;
  const viewingArchive = viewDate !== 'today' && !viewIsFuture;
  const pool = viewIsFuture ? futureFeedPool(viewDate) : viewingArchive ? archivePool(viewDate) : feedPool();
  const counts = feedTabCounts(pool);
  const list = feedVisibleList(fu, pool);
  const liveEvery = feedSortLive(list.live);
  const upEvery = feedSortUpcoming(list.upcoming);
  const finEvery = feedSortFinished(list.finished);
  const roomTotal = liveEvery.reduce((acc, m) => acc + liveChatCount(m), 0);
  const tabDefs = [
    { id: 'all', label: '전체' },
    { id: 'interest', label: '관심', icon: 'star' },
    ...SPORTS.map((s) => ({ id: s.id, label: s.name, icon: s.id })),
  ];
  const tabsHtml = tabDefs
    .map((t) => {
      const active = fu.tab === t.id;
      const ic = t.icon === 'star' ? ico('star', 15) : t.icon ? sportIcon(t.icon, 16) : '';
      return `<button class="feed-tab ${active ? 'active' : ''}" type="button" role="tab" aria-selected="${active}" data-act="feed-tab" data-value="${t.id}" data-testid="feed-tab-${t.id}">${ic}<span>${esc(t.label)}</span> <b class="feed-tab-n" data-testid="feed-tab-count-${t.id}">${counts[t.id]}</b></button>`;
    })
    .join('');
  const chipDefs = [
    { id: 'all', label: '전체보기' },
    { id: 'major', label: '주요경기' },
    { id: 'interest', label: '관심만', star: true },
  ];
  const chipsHtml = chipDefs
    .map((c) => {
      const active = fu.filter === c.id;
      return `<button class="feed-chip ${active ? 'active' : ''}" type="button" data-act="feed-filter" data-value="${c.id}" aria-pressed="${active}" data-testid="feed-filter-${c.id}">${c.star ? ico('star', 13) : ''}${esc(c.label)}</button>`;
    })
    .join('');
  const leagueOn = fu.leagues.length > 0;
  const leagueChip = `<button class="feed-chip feed-chip-league ${leagueOn ? 'is-on' : ''}" type="button" data-act="feed-league-open" aria-haspopup="dialog" data-testid="feed-league-open">리그선택${leagueOn ? ` <b data-testid="feed-league-n">${fu.leagues.length}</b>` : ''} ${ico('chevron', 14, 'feed-chev-down')}</button>`;
  const soundOn = fu.sound;
  const soundBtn = `<button class="feed-sound ${soundOn ? 'on' : ''}" type="button" data-act="feed-sound" aria-pressed="${soundOn}" aria-label="알림음 ${soundOn ? '끄기' : '켜기'}" data-testid="feed-sound">${ico(soundOn ? 'soundOn' : 'soundOff', 16)}<span>알림음</span></button>`;

  // 오늘 화면 하단: 어제(12.28) 종료 경기 아카이브 섹션 — "밑으로 깔리게"
  const yKey = shiftDateKey(todayKey, -1);
  const yAll = archiveFinishedOf(yKey);
  const yList = yAll.filter(
    (m) => feedTabMatch(m, fu.tab) && feedChipMatch(m, fu.filter) && (!fu.leagues.length || fu.leagues.includes(m.leagueId))
  );
  const ySorted = feedSortFinished(yList);
  // v3.3.18 — 종(관심 경기)을 켠 경기는 진행 중·예정·종료와 상관없이 홈 피드 최상단 '★ 관심 경기' 고정 묶음으로
  //   · 아래 일반 묶음(진행 중·예정·종료·어제 결과)에서는 중복으로 그리지 않는다 · 종을 끄면 즉시 원래 섹션으로 돌아간다
  const subIdSet = new Set(Array.isArray(state.subscribedMatches) ? state.subscribedMatches : []);
  const pinSeen = new Set();
  // v3.3.62 — 종료된 관심 경기는 최상단 '★ 관심 경기' 고정에서 제외한다 (끈 벨도 없는데 위에 영구히 박히지 않게 · 아래 종료 섹션으로)
  const pinnedAll = viewingArchive ? [] : [...liveEvery, ...upEvery, ...finEvery, ...ySorted].filter((m) => {
    if (!m || !subIdSet.has(m.id) || pinSeen.has(m.id)) return false;
    if (effectiveStatus(m) === 'finished') return false;
    pinSeen.add(m.id);
    return true;
  });
  const pinnedList = [
    ...feedSortLive(pinnedAll.filter((m) => effectiveStatus(m) === 'live')),
    ...feedSortUpcoming(pinnedAll.filter((m) => effectiveStatus(m) === 'upcoming')),
    ...feedSortFinished(pinnedAll.filter((m) => effectiveStatus(m) === 'finished')),
  ];
  const pinnedIds = new Set(pinnedList.map((m) => m.id));
  const liveList = liveEvery.filter((m) => !pinnedIds.has(m.id));
  const upList = upEvery.filter((m) => !pinnedIds.has(m.id));
  const finList = finEvery.filter((m) => !pinnedIds.has(m.id));
  const yRest = ySorted.filter((m) => !pinnedIds.has(m.id));
  const ydp = dateKeyParts(yKey);
  const yesterdayHtml = !viewingArchive && !viewIsFuture && yRest.length
    ? `<div class="feed-sec-band feed-sec-archive" data-testid="feed-sec-yesterday"><span>어제 경기 결과 (${ydp.md})</span><em>${ydp.md} (${ydp.wd}) · ${yRest.length}경기</em><button class="feed-band-more" type="button" data-act="feed-date" data-value="${yKey}" data-testid="feed-yesterday-link">날짜로 보기 ${ico('chevron', 14)}</button></div>${feedGroupsHtml(yRest, 'archive')}`
    : '';

  let listHtml = '';
  let empty = false;
  let stripHtml = '';
  if (viewingArchive) {
    const rec = archiveRecordOf(viewDate);
    const dp = dateKeyParts(viewDate);
    const loading = !rec && (ARCHIVES.pending[viewDate] || ARCHIVES.dates.includes(viewDate));
    stripHtml = `<span class="feed-strip-live feed-strip-archive" data-testid="feed-live-count"><span>${esc(dp.md)} (${esc(dp.wd)}) · 종료 <b data-testid="feed-live-n">${finList.length}</b>경기</span></span><span class="feed-strip-room" data-testid="feed-archive-strip">최종 결과</span>`;
    if (!rec) {
      if (loading) {
        listHtml = `<div class="feed-loading feed-date-loading" data-testid="feed-date-loading" role="status"><i class="feed-spinner" aria-hidden="true"></i><span>${esc(dp.md)} 경기 기록을 불러오는 중이에요…</span></div>`;
      } else {
        empty = true;
        listHtml = `<div class="empty-card feed-empty feed-empty-real" data-testid="feed-date-empty"><strong class="feed-empty-title" data-testid="feed-empty-title">${esc(dp.md)} (${esc(dp.wd)}) 경기 기록이 없습니다</strong><span class="feed-empty-sub">이 날짜에는 저장된 경기 기록이 아직 없어요.</span><button class="mini-btn navy feed-reset" type="button" data-act="feed-date" data-value="today" data-testid="feed-date-back-today">오늘 경기 보기</button></div>`;
      }
    } else if (!finList.length) {
      empty = true;
      listHtml = (rec.matches || []).length
        ? `<div class="empty-card feed-empty feed-empty-real" data-testid="feed-empty"><strong class="feed-empty-title" data-testid="feed-empty-title">조건에 맞는 경기가 없습니다</strong><span class="feed-empty-sub">${esc(dp.md)} 종료 경기 중 현재 필터에 맞는 경기가 없어요.</span><button class="mini-btn navy feed-reset" type="button" data-act="feed-reset" data-testid="feed-reset">필터 초기화</button></div>`
        : `<div class="empty-card feed-empty feed-empty-real" data-testid="feed-empty"><strong class="feed-empty-title" data-testid="feed-empty-title">${esc(dp.md)} (${esc(dp.wd)}) 종료된 경기가 없습니다</strong></div>`;
    } else {
      // v3.2.6 — 아카이브 날짜 화면: 상단 strip 이 날짜·종료 경기 수를 이미 보여 주므로 중복 밴드 없이 그룹부터 바로
      listHtml = `${feedGroupsHtml(finList, 'archive')}`;
    }
  } else if (viewIsFuture) {
    // v3.3.59 — 내일 이후 날짜 보기: 아카이브가 아니라 그 날짜의 예정 일정을 보여 준다
    const dp = dateKeyParts(viewDate);
    stripHtml = `<span class="feed-strip-live feed-strip-archive" data-testid="feed-live-count"><span>${esc(dp.md)} (${esc(dp.wd)}) · 예정 <b data-testid="feed-live-n">${upList.length}</b>경기</span></span><span class="feed-strip-room" data-testid="feed-archive-strip">예정 경기</span>`;
    empty = !pinnedList.length && !liveList.length && !upList.length && !finList.length;
    listHtml = `${pinnedList.length ? `<div class="feed-sec-band feed-sec-pinned" data-testid="feed-sec-pinned"><span>★ 관심 경기</span><em>${pinnedList.length}경기</em></div>${feedPinnedHtml(pinnedList)}` : ''}
      ${feedGroupsHtml(liveList, 'live')}
      ${upList.length ? `<div class="feed-sec-band" data-testid="feed-sec-upcoming"><span>예정</span><em>${upList.length}경기</em></div>${feedGroupsHtml(upList, 'upcoming')}` : ''}
      ${finList.length ? `<div class="feed-sec-band" data-testid="feed-sec-finished"><span>종료</span><em>${finList.length}경기</em></div>${feedGroupsHtml(finList, 'finished')}` : ''}
      ${empty ? feedEmptyHtml(fu, counts, pool) : ''}`;
  } else {
    const finToday = finEvery.some((m) => dayDiffOf(m.kickoff) === 0);
    const finOld = finEvery.some((m) => dayDiffOf(m.kickoff) < 0);
    const finSub = finToday && finOld ? '오늘 · 어제' : finToday ? '오늘' : '어제 결과';
    empty = !pinnedList.length && !liveList.length && !upList.length && !finList.length;
    stripHtml = `<span class="feed-strip-live" data-testid="feed-live-count"><i class="feed-dot" aria-hidden="true"></i><span>진행 중 <b data-testid="feed-live-n">${liveEvery.length}</b>경기</span></span>`;
    listHtml = `${pinnedList.length ? `<div class="feed-sec-band feed-sec-pinned" data-testid="feed-sec-pinned"><span>★ 관심 경기</span><em>${pinnedList.length}경기</em></div>${feedPinnedHtml(pinnedList)}` : ''}
      ${feedGroupsHtml(liveList, 'live')}
      ${upList.length ? `<div class="feed-sec-band" data-testid="feed-sec-upcoming"><span>예정</span><em>${upList.length}경기</em></div>${feedGroupsHtml(upList, 'upcoming')}` : ''}
      ${finList.length ? `<div class="feed-sec-band" data-testid="feed-sec-finished"><span>종료</span><em>${finSub} · ${finList.length}경기</em></div>${feedGroupsHtml(finList, 'finished')}` : ''}
      ${yesterdayHtml}
      ${empty ? feedEmptyHtml(fu, counts, pool) : ''}`;
  }

  const feedHtml = `<section class="feed-wrap" data-testid="home-feed" data-feed-tab="${fu.tab}" data-feed-filter="${fu.filter}" data-feed-date="${viewingArchive || viewIsFuture ? esc(viewDate) : 'today'}" data-feed-simple="${fu.simple ? '1' : '0'}">
    <div class="feed-tabs" role="tablist" aria-label="종목별 경기" data-testid="feed-tabs">${tabsHtml}</div>
    ${feedDateBarHtml(fu, todayKey)}
    <div class="feed-filters" data-testid="feed-filters">
      <div class="feed-chips" data-testid="feed-chips">${chipsHtml}${leagueChip}</div>
      ${soundBtn}
    </div>
    <div class="feed-strip" data-testid="feed-strip">
      ${stripHtml}
    </div>
    <div class="feed-list" data-testid="feed-list">
      ${listHtml}
    </div>
  </section>`;
  const footText = LIVE_MATCHES.loaded
    ? `TEAMLOOK SPORTS · 뉴스·영상 실시간 업데이트`
    : LIVE_NEWS.loaded
      ? `TEAMLOOK SPORTS · 뉴스·영상 실시간 업데이트 · 경기 데이터는 데모`
      : `TEAMLOOK SPORTS · 데모 데이터`;
  // v3.1.0 — 실시간 경기 데이터 로드 실패 시에만 샘플로 폴백하고 안내 배너를 남긴다
  const fallbackBanner = !LIVE_MATCHES.loaded && LIVE_MATCHES.error
    ? `<div class="live-fallback" data-testid="live-fallback-notice" role="status">${ico('info', 14)}<span>최신 경기 데이터를 불러오지 못해 <b>임시 데이터</b>를 표시 중입니다. 당겨서 새로고침하거나 잠시 뒤 다시 열어 주세요.</span></div>`
    : '';
  // v2.9.1 — 홈 하단 '오늘의 코리안리거'(homeKoreans) · '최신 주요 소식'(home-news) 섹션 호출 중단.
  //   두 모듈(homeKoreans · newsMiniCard)은 원복·재활용을 위해 위에 그대로 남겨 두고 홈에서는 부르지 않는다.
  //   홈은 오늘 경기 압축 피드(진행 중 → 예정 → 종료) + v3.2.6 어제 경기 결과 아카이브(최근 7일)로 이어진다.
  return `
    ${installBannerHtml()}
    ${fallbackBanner}
    ${feedHtml}
    <div class="home-footer">${footText}</div>
  `;
}

// -----------------------------------------------------------------------------
// 8. 일정 / 순위표
// -----------------------------------------------------------------------------
// v2.6.0 — 선택한 날짜(어제·오늘·내일·전체)에 맞춘 헤더 라벨·요약 계산
// v3.2.2 — 일정 탭은 '앞으로 있을 예정 경기(upcoming)'만 보여 준다 (분석 · 승부 예상 중심 메뉴)
//   · 홈 탭은 지금처럼 진행 중·예정·종료 전체 스코어를 유지하고, 일정 탭만 예정 경기 전용으로 분리한다.
// v3.3.2 — 일정·상세 탭: 서버 상태가 아직 'upcoming'이어도 시작 시각이 이미 지난 경기는 자동 제외 (홈 탭에는 그대로 유지)
function schedUpcomingList() {
  const nowTs = Date.now();
  return MATCHES.filter((m) => effectiveStatus(m) === 'upcoming' && dayDiffOf(m.kickoff) >= 0 && new Date(m.kickoff).getTime() > nowTs);
}
// v3.3.30 — 일정 날짜 값 → 오늘로부터의 일수 (today=0, tomorrow=1, d2=2, d3=3 … dN=N, all=null)
function schedDayOffset(v) {
  if (v === 'all') return null;
  if (v === 'tomorrow') return 1;
  const m = /^d(\d+)$/.exec(String(v || ''));
  if (m) return parseInt(m[1], 10);
  return 0;
}
// v3.3.30 — 날짜 오프셋 → 저장 값 (0=today, 1=tomorrow, 2 이상=dN)
function schedDateValueOf(off) {
  if (off <= 0) return 'today';
  if (off === 1) return 'tomorrow';
  return `d${off}`;
}
// v3.3.30 — 실제 예정 경기가 1경기 이상 있는 날짜만 날짜 탭으로 보여 준다 (빈 날짜 탭 = 빈 페이지 금지)
//   · 오늘·내일·D+2·D+3 … 은 그 날짜에 예정 경기가 있을 때만 나타나고, 0경기인 날짜는 탭 자체를 숨긴다
//   · '전체' 탭은 예정 경기가 0경기여도 항상 남는다
function schedDateTabs() {
  const up = schedUpcomingList();
  const countByOff = new Map();
  for (const m of up) {
    const off = dayDiffOf(m.kickoff);
    if (off >= 0) countByOff.set(off, (countByOff.get(off) || 0) + 1);
  }
  const todayK = kstDateKey();
  const items = [...countByOff.keys()].sort((a, b) => a - b).map((off) => {
    const value = schedDateValueOf(off);
    const p = dateKeyParts(shiftDateKey(todayK, off));
    // v3.3.59 — 오늘·내일 칩에도 날짜 숫자 표기 (오늘 (1.02) · 내일 (1.03))
    if (off === 0) return { value, label: `오늘 (${p.md})`, count: countByOff.get(off), offset: off };
    if (off === 1) return { value, label: `내일 (${p.md})`, count: countByOff.get(off), offset: off };
    return { value, label: `${p.md} ${p.wd}`, count: countByOff.get(off), offset: off };
  });
  items.push({ value: 'all', label: '전체', count: up.length, offset: null });
  return items;
}
// v3.2.1 — 일정 날짜 자동 선택: 오늘 경기가 0건이고 다른 날짜에 실데이터가 있으면 가장 가까운 날짜를 표시
// v3.2.2 — 예정 경기 기준: 가장 가까운 예정 날짜 → 전체(예정) 순으로 자동 선택
// v3.3.30 — 예정 경기가 하나도 없으면 '전체'(항상 있는 탭)
function schedAutoValue() {
  const offs = schedUpcomingList().map((m) => dayDiffOf(m.kickoff)).filter((d) => d >= 0).sort((a, b) => a - b);
  return offs.length ? schedDateValueOf(offs[0]) : 'all';
}
function syncAutoSchedDate() {
  if (state.ui.schedDateAuto === false) return false;
  const want = schedAutoValue();
  if (state.ui.schedDate !== want) {
    state.ui.schedDate = want;
    saveState();
    return true;
  }
  return false;
}
// v3.3.30 — 지금 고른 날짜 탭이 데이터에서 사라졌으면(예정 경기 0) 빈 페이지를 남기지 않고 가장 가까운 유효 날짜로 옮긴다
function syncSchedDateVisible() {
  const curOff = schedDayOffset(state.ui.schedDate);
  if (curOff === null) return false; // '전체'는 항상 유효
  const has = schedUpcomingList().some((m) => dayDiffOf(m.kickoff) === curOff);
  if (has) return false;
  state.ui.schedDate = schedAutoValue();
  state.ui.schedDateAuto = true;
  saveState();
  return true;
}
function schedDateLabel(dateKey) {
  const off = schedDayOffset(dateKey);
  if (off === null) return { kicker: '다가오는 경기', date: '예정 경기 전체' };
  const p = dateKeyParts(shiftDateKey(kstDateKey(), off));
  const date = `${p.md} (${p.wd})`;
  if (off === 0) return { kicker: '오늘의 경기', date };
  if (off === 1) return { kicker: '내일의 경기', date };
  return { kicker: '다가오는 경기', date };
}
function schedBaseList(u) {
  const want = schedDayOffset(u.schedDate);
  return schedUpcomingList().filter((m) => {
    if (u.schedSport !== 'all' && m.sport !== u.schedSport) return false;
    if (u.schedLeague && u.schedLeague !== 'all' && m.leagueId !== u.schedLeague) return false;
    if (want !== null && dayDiffOf(m.kickoff) !== want) return false;
    return true;
  });
}

function renderSchedule() {
  const u = state.ui;
  syncAutoSchedDate();
  syncSchedDateVisible();
  const dateItems = schedDateTabs();
  const segDense = dateItems.length >= 6 ? ' seg-dense' : '';
  const list = schedBaseList(u).sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));
  const dl = schedDateLabel(u.schedDate);
  // v2.8.2 — 지금 목록에 실제로 보이는 리그 수 (필터와 무관한 전체 14개를 보여 주던 혼동 제거)
  const leagueShown = new Set(list.map((m) => m.leagueId)).size;
  const filtersDirty = u.schedDateAuto === false || u.schedSport !== 'all' || (u.schedLeague || 'all') !== 'all';
  const emptyMsg = schedUpcomingList().length
    ? '선택한 날짜·종목에 예정된 경기가 없습니다'
    : '예정된 경기가 없습니다';
  const emptyReset = filtersDirty
    ? `<button class="mini-btn navy feed-reset" type="button" data-act="sched-reset" data-testid="sched-empty-reset" style="margin-top:10px">필터 초기화</button>`
    : '';
  return `
    <section class="subhero" data-testid="sched-hero" data-sched-date="${esc(u.schedDate)}">
      <div class="subhero-top"><span class="subhero-kicker">예정 경기 · 프리뷰 &amp; 분석</span><span class="subhero-date" data-testid="sched-date-label">${esc(dl.date)}</span></div>
      <h2 class="subhero-title" data-testid="sched-kicker">${esc(dl.kicker)}</h2>
      <div class="subhero-stats" data-testid="sched-summary"><span class="sh-up">예정 <b data-testid="sched-sum-up">${list.length}</b>경기</span></div>
    </section>
    <div class="sched-head">
      <div class="seg-row${segDense}">${dateItems.map((d) => `<button class="seg ${u.schedDate === d.value ? 'active' : ''}" type="button" data-act="sched-date" data-value="${d.value}" aria-pressed="${u.schedDate === d.value}" data-testid="sched-date-${d.value}">${d.label}</button>`).join('')}</div>
      <div class="sched-filter-line"><span class="sched-filter-label">종목</span>${chipRow('sched-sport', sportChipItems(true), u.schedSport, '', 'sched-sport')}</div>
      <div class="sched-filter-line"><span class="sched-filter-label">리그</span>${chipRow('sched-league', schedLeagueItems(u.schedSport), u.schedLeague || 'all', 'league-chips sched-league-chips', 'sched-league')}</div>
      <div class="sched-filter-row">
        <span class="sched-uponly-note" data-testid="sched-uponly-note">${ico('info', 13)}<span>앞으로 열릴 예정 경기만 보여요</span></span>
        <a class="standings-link" href="#/standings" data-testid="standings-link">${ico('rank', 15)} 순위표</a>
      </div>
      <div class="sched-count-row"><div class="sched-count" data-testid="sched-count">경기 <b>${list.length}</b>개 · <b data-testid="sched-league-count">${leagueShown}</b>개 리그</div><button class="filter-reset ${filtersDirty ? 'is-dirty' : ''}" type="button" data-act="sched-reset" data-testid="sched-reset" ${filtersDirty ? '' : 'disabled'}>${ico('reset', 13)} 필터 초기화</button></div>
    </div>
    <div class="card-list sched-list" data-testid="sched-list">${list.length ? list.map(matchCard).join('') : `<div class="empty-card" data-testid="sched-empty">${LIVE_MATCHES.loaded ? emptyMsg : '조건에 맞는 경기가 없어요. 필터를 바꿔 보세요.'}${emptyReset}</div>`}</div>
  `;
}

// v2.6.0 — 순위표: 승률·승차 등 파생 값을 화면용으로 포맷
// v2.6.1 — 승차는 1위만 '-', 나머지는 항상 소수점 1자리(+3.5 · +9.0 · +12.5 …)로 통일해 자릿수 들쭉날쭉함 제거
// v2.7.0 — 승률은 앞자리 0 포함(0.609) · 득실/세트득실은 양수에 +( +24 / -11 ) · 팀명 띄어쓰기 통일
// v2.8.0 — 배구 승-패(wl = "15-5") · 세트득실률(sr = 1.828, 소수점 3자리) 표시 추가
function standingCellText(key, row) {
  if (key === 'wl') return `${row.w}-${row.l}`;
  const v = row[key];
  if (v === null || v === undefined || v === '') return '-'; // v3.3.2 — 공개 순위표에 없는 값(예: KBO 득점·실점)은 '-'로 표시
  if (key === 'pct' || key === 'sr') return Number(v).toFixed(3);
  if (key === 'gb') {
    const n = Math.round((Number(v) || 0) * 10) / 10;
    if (Math.abs(n) < 0.05) return '-';
    return `${n > 0 ? '+' : ''}${n.toFixed(1)}`;
  }
  if (key === 'gd' || key === 'sd') {
    const n = Math.round(Number(v) || 0);
    return `${n > 0 ? '+' : ''}${n}`;
  }
  return String(v);
}

// v2.7.0 — 순위표 팀명 띄어쓰기 통일: 한글↔영문 경계에 칸을 넣고, 붙여 쓴 시·구단 이름은 나눈다
const TEAM_SHORT_SPACED = {
  수원FC: '수원 FC', 서울E: '서울 E', AC밀란: 'AC 밀란', OK저축은행: 'OK 저축은행', KB손해보험: 'KB 손해보험',
  GS칼텍스: 'GS 칼텍스', IBK기업은행: 'IBK 기업은행', 수원삼성: '수원 삼성', 충남아산: '충남 아산', 충북청주: '충북 청주',
};
function standingsTeamShort(teamId) {
  const t = TEAMS[teamId];
  const raw = t ? t.short : String(teamId || '');
  if (TEAM_SHORT_SPACED[raw]) return TEAM_SHORT_SPACED[raw];
  return raw.replace(/([가-힣])([A-Za-z0-9])/g, '$1 $2').replace(/([A-Za-z0-9])([가-힣])/g, '$1 $2').replace(/\s+/g, ' ').trim();
}

// v2.8.0 — 순위표 표 모델: 15개 표(축구 7 · 농구 4[KBL·WKBL·NBA 동부·NBA 서부] · 배구 2 · 야구 2)
const STANDINGS_SPORT_OF_TAB = Object.fromEntries(STANDINGS_SPORTS.flatMap((s) => s.leagues.map((id) => [id, s.sport])));
function normalizeStandingsTab(id) {
  if (id === 'nba') return 'nba_east'; // v2.7 이하 저장값 → 동부
  return STANDINGS_TAB_META[id] ? id : 'kleague1';
}
// v3.3.1 — 스플릿 리그(파이널 A/B 등) 순위표 정리: API-Sports 는 group 별로 rank 를 1부터 다시 매겨 준다.
//   · K리그1처럼 같은 rank 가 여러 group 에 중복되면 group(API 응답 순서)별로 묶어 전체 순위를 1..N 연속으로 다시 매긴다.
//   · MLB처럼 group 표기가 섞여도 rank 가 1..N 로 유일·연속이면 분할하지 않고 단일 표를 그대로 둔다.
function standingsGroupLabel(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/championship\s*round/i.test(s)) return '파이널 A';
  if (/relegation\s*round/i.test(s)) return '파이널 B';
  const i = s.indexOf(':');
  return (i >= 0 ? s.slice(i + 1) : s).trim();
}
function normalizeRealStandingsRows(lg) {
  const src = Array.isArray(lg && lg.rows) ? lg.rows.filter(Boolean) : [];
  if (!src.length) return { rows: [], groups: [] };
  const seen = new Set();
  let dup = false;
  for (const r of src) {
    const k = Number(r.rank) || 0;
    if (k > 0 && seen.has(k)) dup = true;
    if (k > 0) seen.add(k);
  }
  const byGroup = new Map();
  for (const r of src) {
    const key = String(r.group || '');
    if (!byGroup.has(key)) byGroup.set(key, []);
    byGroup.get(key).push({ ...r });
  }
  if (!dup || byGroup.size < 2) {
    const rows = src
      .map((r, i) => ({ ...r, groupRank: Number(r.rank) || i + 1, rank: Number(r.rank) || i + 1 }))
      .sort((a, b) => a.rank - b.rank);
    return { rows, groups: [] };
  }
  const rows = [];
  const groups = [];
  for (const [key, list] of byGroup) {
    const sorted = list.slice().sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));
    const from = rows.length + 1;
    for (const r of sorted) {
      const groupRank = Number(r.rank) || (rows.length - from + 2);
      rows.push({ ...r, group: key, groupRank, rank: rows.length + 1, groupLabel: standingsGroupLabel(key) });
    }
    const label = standingsGroupLabel(key) || key || `그룹 ${groups.length + 1}`;
    groups.push({ key, label, from, to: rows.length });
  }
  return { rows, groups };
}

// v3.3.0 — 공식 API-Sports /standings 실데이터(있으면 실데이터, 없으면 null → 가짜 숫자 대신 정직한 안내)
function realStandingsData(tabId) {
  const st = LIVE_MATCHES.standings;
  if (!st || !st.leagues || typeof st.leagues !== 'object') return null;
  const lg = st.leagues[tabId];
  if (!lg || !Array.isArray(lg.rows) || !lg.rows.length) return null;
  return lg;
}
function realStandingsTable(tabId) {
  const lg = realStandingsData(tabId);
  if (!lg) return null;
  const sport = lg.sport || STANDINGS_SPORT_OF_TAB[tabId] || 'football';
  for (const r of lg.rows) {
    if (r && r.teamId && !TEAMS[r.teamId]) {
      registerRealTeam({ id: r.teamId, name: r.name || r.short || '', short: r.short || r.name || '', logo: r.logo || '', sport, leagueId: tabId });
    }
  }
  // v3.3.12 — NBA 동·서부는 STANDINGS.nba 열(승률 라벨)을 쓰고, 없는 표는 같은 종목의 열 정의를 빌린다
  const base = STANDINGS[tabId] || (tabId === 'nba_east' || tabId === 'nba_west' ? STANDINGS.nba : null) || Object.values(STANDINGS).find((x) => x && x.sport === sport) || STANDINGS.kleague1;
  const meta = STANDINGS_TAB_META[tabId] || { label: base.name || tabId };
  const season = String(lg.season_label || (lg.season != null ? `${lg.season} 시즌` : ''));
  const norm = normalizeRealStandingsRows(lg);
  return {
    ...base, id: tabId, leagueId: tabId, name: meta.label || base.name, sport,
    rows: norm.rows, groups: norm.groups, real: true,
    note: `공식 순위표 · ${season || '시즌 정보 없음'}${norm.groups.length ? ` · ${norm.groups.map((g) => `${g.label} ${g.from}~${g.to}위`).join(' / ')}` : ''} · ${lg.updated_at ? fmtDateWithYear(lg.updated_at) : ''} 갱신`,
    seasonOverride: season,
  };
}
// v3.3.0 — 실데이터 순위표에서 팀 한 팀의 순위 행 찾기 (15개 표 전체 검색)
// v3.3.1 — 표시용 정규화(스플릿 연속 순위)를 거친 행으로 찾는다.
function realStandingOfTeam(teamId) {
  const st = LIVE_MATCHES.standings;
  if (!st || !st.leagues || typeof st.leagues !== 'object') return null;
  const t = TEAMS[teamId];
  const tName = t ? String(t.name || '').trim() : '';
  const tShort = t ? String(t.short || '').trim() : '';
  let byName = null;
  for (const id of Object.keys(st.leagues)) {
    const lg = st.leagues[id];
    if (!lg || !Array.isArray(lg.rows)) continue;
    const norm = normalizeRealStandingsRows(lg);
    let idx = norm.rows.findIndex((r) => r && r.teamId === teamId);
    if (idx >= 0) return { tabId: id, lg, row: norm.rows[idx], rank: norm.rows[idx].rank || idx + 1, total: norm.rows.length };
    // v3.3.2 — 새 공개 순위표의 팀 id 와 경기 팀 id 가 달라도 같은 종목·같은 한글 팀명(또는 유일한 짧은 이름)이면 연결
    if (t && (!lg.sport || lg.sport === t.sport)) {
      if (tName) idx = norm.rows.findIndex((r) => r && String(r.name || '').trim() === tName);
      if (idx < 0 && tShort && tShort.length >= 2) {
        const hits = norm.rows.map((r, i) => ((r && String(r.short || '').trim() === tShort) ? i : -1)).filter((i) => i >= 0);
        if (hits.length === 1) idx = hits[0];
      }
      if (idx >= 0 && !byName) byName = { tabId: id, lg, row: norm.rows[idx], rank: norm.rows[idx].rank || idx + 1, total: norm.rows.length };
    }
  }
  return byName;
}
function standingsTable(tabId) {
  const id = normalizeStandingsTab(tabId);
  const rt = realStandingsTable(id);
  if (rt) return rt;
  if (id === 'nba_east' || id === 'nba_west') {
    const lg = STANDINGS.nba;
    const conf = id === 'nba_east' ? 'east' : 'west';
    const rows = lg.rows
      .filter((r) => r.conf === conf)
      .slice()
      .sort((a, b) => (b.pct - a.pct) || (b.w - a.w) || (b.gd - a.gd));
    // 승차(gb)는 컨퍼런스 1위 기준으로 다시 계산 (전체 16팀 표 기준 값은 컨퍼런스 안에서 어긋난다)
    const lead = rows[0];
    const fixed = rows.map((r) => ({ ...r, gb: ((lead.w - r.w) + (r.l - lead.l)) / 2 }));
    return {
      ...lg, id, name: STANDINGS_TAB_META[id].label, sport: lg.sport, rows: fixed,
      note: `모의 데이터 · 2026-27 정규시즌 참고 · ${conf === 'east' ? '동부' : '서부'} 컨퍼런스`,
    };
  }
  // v3.3.26 — NHL 동부/서부: 실데이터가 없으면(오프라인 데모) 빈 줄 대신 안내만 — 지어낸 순위 숫자 0
  if (id === 'nhl_east' || id === 'nhl_west') {
    const lg = STANDINGS.nhl;
    return { ...lg, id, name: STANDINGS_TAB_META[id].label, sport: lg.sport, rows: [], note: '공식 순위표 · NHL 동부/서부 콘퍼런스' };
  }
  const lg = STANDINGS[id] || STANDINGS.kleague1;
  return { ...lg, id, name: STANDINGS_TAB_META[id] ? STANDINGS_TAB_META[id].label : lg.name };
}

// v2.8.0 — 기본 보기 / 상세(전체 열) 보기
//   v3.3.12 기본: 축구 순위·팀·경기·승·무·패·승점 / 농구·야구 순위·팀·경기·승·패·승률
//         배구 순위·팀·경기·승·패·승점 · 360px/375px 폰에서 가로 스크롤 없이 전부 보인다
function standingViewColumns(tbl, mode) {
  const all = tbl.columns || [];
  const byKey = Object.fromEntries(all.map((c) => [c.key, c]));
  const keys = STANDING_BASIC_COLS[tbl.sport] || [];
  const basic = keys.map((k) => (k === 'wl' ? { ...(STANDING_BASIC_EXTRA.wl || { key: 'wl', label: '승-패' }) } : { ...(byKey[k] || { key: k, label: k }) }));
  // v3.3.59 — 상세 보기에서도 기본 보기의 공통 열(순위·팀·경기·승·무·패·승점 등)을 앞쪽에 같은 순서로 두어
  //   기본↔상세 전환 시 숫자 x좌표가 흔들리지 않는다 · 상세 전용 열(득점·실점·득실 등)은 뒤에 붙는다
  if (mode === 'detail') {
    const used = new Set(basic.map((c) => c.key));
    return basic.concat(all.filter((c) => !used.has(c.key)).map((c) => ({ ...c })));
  }
  return basic;
}

// v2.8.2 — 순위표 열 폭(px): 기본·상세 공통. 순위 34 · 팀 104 는 두 보기 모두 고정(전환해도 시선 흔들림 0)
//   숫자 열은 '라벨 + 화살표 한 줄'이 칸 안에 들어가는 최소 폭. 상세 보기는 이 폭 그대로 두고 오른쪽 숫자 열만 가로 스크롤.
const ST_RANK_W = 34;
const ST_TEAM_W = 104;
const ST_COL_W = { p: 36, w: 28, d: 28, l: 28, pts: 34, pct: 48, gb: 40, wl: 46, sr: 68, gf: 34, ga: 34, gd: 36, sd: 54 };
function standingColWidth(col) {
  const key = col && col.key ? col.key : col;
  const base = ST_COL_W[key] || 34;
  // 라벨 + 화살표 슬롯(6px) + 간격·좌우 패딩(8px)이 한 줄에 들어가는 최소 폭 이상 (예: '득실차' → 45px · '세트득실률' → 67px)
  const label = String((col && col.label) || '');
  const need = Math.ceil(label.length * 10.5) + 14;
  return Math.max(base, need);
}
// v2.7.0 — 순위표 머리글 정렬 화살표: 라벨 옆 인라인 고정 슬롯 (활성 ▲/▼, 비활성은 같은 자리 빈 슬롯 → 머리글 높이·기준선 일치)
function standSortInd(active, dir) {
  return active ? `<span class="st-sort-ind">${dir === 'asc' ? '▲' : '▼'}</span>` : `<span class="st-sort-ind is-empty" aria-hidden="true">▲</span>`;
}
function standingSortValue(row, key) {
  if (key === 'wl') return (Number(row.w) || 0) * 100 - (Number(row.l) || 0);
  return row[key];
}
function sortStandingRows(rows, sort) {
  const list = rows.slice();
  if (!sort || !sort.key || sort.key === 'rank') return list.sort((a, b) => a.rank - b.rank);
  const mul = sort.dir === 'asc' ? 1 : -1;
  return list.sort((a, b) => {
    const va = standingSortValue(a, sort.key);
    const vb = standingSortValue(b, sort.key);
    if (typeof va === 'number' && typeof vb === 'number') {
      if (va !== vb) return (va - vb) * mul;
      return a.rank - b.rank;
    }
    return String(va).localeCompare(String(vb), 'ko') * mul;
  });
}

// v2.8.0 — 진출·플레이오프·강등 구간: 표의 공식 순위 기준
function standingZoneOf(tabId, rank) {
  const zones = STANDING_ZONES[tabId] || [];
  return zones.find((z) => rank >= z.from && rank <= z.to) || null;
}

// v2.8.2 — 지표별 최고(레드)/최저(블루) 자동 강조
//   · 경기(p)·순위·무승부(d) 제외 (무승부는 우열이 아님)
//   · 낮을수록 좋은 열(패·실점·승차)은 반전해서 '적은 쪽 = 최고(레드)'
//   · 3팀 이상 동률이면 그쪽 강조를 생략한다 (1~2팀 동률까지 허용 → 알록달록한 과다 강조 방지)
const STANDING_LOWER_BETTER = new Set(['l', 'ga', 'gb']);
const STANDING_HL_SKIP = new Set(['p', 'rank', 'd']);
function standingHighlights(tbl, cols) {
  const out = {};
  for (const c of cols) {
    const metric = c.key === 'wl' ? 'w' : c.key;
    if (STANDING_HL_SKIP.has(metric)) continue;
    const vals = tbl.rows.map((r) => ({ id: r.teamId, v: r[metric] == null || r[metric] === '' ? NaN : Number(r[metric]) })); // v3.3.2 — 없는 값은 최고/최저 계산에서 제외
    if (!vals.length || vals.some((x) => !Number.isFinite(x.v))) continue;
    const nums = vals.map((x) => x.v);
    const hi = Math.max(...nums);
    const lo = Math.min(...nums);
    if (hi === lo) continue;
    const lower = STANDING_LOWER_BETTER.has(metric);
    const best = lower ? lo : hi;
    const worst = lower ? hi : lo;
    const bestSet = new Set(vals.filter((x) => x.v === best).map((x) => x.id));
    const worstSet = new Set(vals.filter((x) => x.v === worst).map((x) => x.id));
    const max = bestSet.size <= 2 ? bestSet : new Set();
    const min = worstSet.size <= 2 ? worstSet : new Set();
    if (!max.size && !min.size) continue;
    out[c.key] = { max, min };
  }
  return out;
}

// v2.8.2 — 팀 팝업(팀 정보 시트)용 현재 순위 · 경기 · 승/무/패 · 승점(승률·세트득실률) · 최근 폼 요약
function teamStandingSummary(t) {
  if (!t) return null;
  // v3.3.0 — 공식 순위표에 이 팀이 있으면 그 순위를 먼저 쓴다
  const rt = realStandingOfTeam(t.id);
  if (rt) {
    const row = rt.row;
    const stats = [{ label: '경기', value: row.p }];
    if (t.sport === 'football') stats.push({ label: '승', value: row.w }, { label: '무', value: row.d }, { label: '패', value: row.l }, { label: '승점', value: row.pts });
    else if (t.sport === 'volleyball') stats.push({ label: '승', value: row.w }, { label: '패', value: row.l }, { label: '승점', value: row.pts }, { label: '세트득실률', value: standingCellText('sr', row) });
    else if (t.sport === 'hockey') stats.push({ label: '승', value: row.w }, { label: '패', value: row.l }, { label: '연장패', value: row.otl }, { label: '승점', value: row.pts });
    else stats.push({ label: '승', value: row.w }, { label: '패', value: row.l }, { label: '승률', value: standingCellText('pct', row) });
    return { rank: rt.rank, total: rt.total, zone: standingZoneOf(rt.tabId, rt.rank), stats, form: [], real: true, season: rt.lg.season_label || '' };
  }
  const lg = STANDINGS[t.leagueId];
  if (!lg) return null;
  let tableId = t.leagueId;
  let rows = lg.rows;
  if (t.leagueId === 'nba') {
    const conf = (lg.rows.find((r) => r.teamId === t.id) || {}).conf;
    tableId = conf === 'west' ? 'nba_west' : 'nba_east';
    rows = standingsTable(tableId).rows;
  }
  const idx = rows.findIndex((r) => r.teamId === t.id);
  if (idx < 0) return null;
  const row = rows[idx];
  const rank = idx + 1;
  const stats = [{ label: '경기', value: row.p }];
  if (t.sport === 'football') {
    stats.push({ label: '승', value: row.w }, { label: '무', value: row.d }, { label: '패', value: row.l }, { label: '승점', value: row.pts });
  } else if (t.sport === 'volleyball') {
    stats.push({ label: '승', value: row.w }, { label: '패', value: row.l }, { label: '승점', value: row.pts }, { label: '세트득실률', value: standingCellText('sr', row) });
  } else if (t.sport === 'hockey') {
    stats.push({ label: '승', value: row.w }, { label: '패', value: row.l }, { label: '연장패', value: row.otl }, { label: '승점', value: row.pts });
  } else {
    stats.push({ label: '승', value: row.w }, { label: '패', value: row.l }, { label: '승률', value: standingCellText('pct', row) });
  }
  const fins = (TEAM_MATCHES[t.id] || [])
    .filter((m) => effectiveStatus(m) === 'finished' && m.result && m.result.score)
    .sort((a, b) => new Date(b.kickoff) - new Date(a.kickoff))
    .slice(0, 5);
  const form = fins.map((m) => {
    const isHome = m.homeId === t.id;
    const mine = isHome ? m.result.score.home : m.result.score.away;
    const theirs = isHome ? m.result.score.away : m.result.score.home;
    return mine > theirs ? 'w' : mine < theirs ? 'l' : 'd';
  });
  return {
    rank, total: rows.length, zone: standingZoneOf(tableId, rank), stats, form,
    wins: form.filter((x) => x === 'w').length, draws: form.filter((x) => x === 'd').length, loses: form.filter((x) => x === 'l').length,
  };
}

function renderStandings() {
  const tabId = normalizeStandingsTab(state.ui.standingsLeague);
  const realMode = !!LIVE_MATCHES.loaded;
  const realTbl = realMode ? realStandingsTable(tabId) : null;
  const sport = (STANDINGS_SPORT_OF_TAB[tabId] || 'football');
  const sportDef0 = STANDINGS_SPORTS.find((x) => x.sport === sport) || STANDINGS_SPORTS[0];
  const meta0 = STANDINGS_TAB_META[tabId] || { label: tabId };
  if (realMode && !realTbl) {
    // v3.3.0 — 실데이터 모드에서 아직 공식 순위표가 없는 리그: 지어낸 숫자 대신 정직한 안내
    const sportTabs0 = STANDINGS_SPORTS.map((x) => `<button class="seg ${sport === x.sport ? 'active' : ''}" type="button" data-act="standings-sport" data-sport="${x.sport}" aria-pressed="${sport === x.sport}" data-testid="standings-sport-${x.sport}">${esc(x.label)}</button>`).join('');
    const leagueChips0 = sportDef0.leagues.map((id) => `<button class="chip ${tabId === id ? 'active' : ''}" type="button" data-act="standings-league" data-league="${id}" aria-pressed="${tabId === id}" data-testid="league-tab-${id}">${esc(STANDINGS_TAB_META[id].label)}</button>`).join('');
    const why = '공식 순위표 데이터를 아직 받지 못했어요. 다음 자동 갱신에서 다시 시도합니다.';
    return `
    <section class="subhero" data-testid="standings-hero">
      <div class="subhero-top"><span class="subhero-kicker">${esc(sportDef0.label)} · ${esc(meta0.label || '')}</span></div>
      <h2 class="subhero-title">순위표</h2>
      <div class="subhero-stats" data-testid="standings-summary"><span>공식 순위표</span><span>데이터 준비 중</span></div>
    </section>
    <div class="seg-row stand-sport-tabs" role="tablist" aria-label="종목 선택" data-testid="standings-sport-tabs">${sportTabs0}</div>
    <div class="chips league-chips" data-testid="standings-league-chips">${leagueChips0}</div>
    <div class="stand-card stand-empty-card" data-testid="stand-empty">
      <div class="stand-empty-ico" aria-hidden="true">${ico('rank', 26)}</div>
      <strong data-testid="stand-empty-title">${esc(meta0.label || '')} 공식 순위표가 아직 없어요</strong>
      <p data-testid="stand-empty-desc">${esc(why)}</p>
    </div>
    <p class="stand-note" data-testid="stand-note"><span class="sn-line sn-meta">가짜 순위 숫자는 표시하지 않습니다.</span></p>`;
  }
  const tbl = realMode ? realTbl : standingsTable(tabId);
  // v3.3.59 — 히어로 개수는 탭 수(20)가 아니라 지금 실제로 표가 있는 순위표 수
  const realTableCount = realMode
    ? Object.values((LIVE_MATCHES.standings && LIVE_MATCHES.standings.leagues) || {}).filter((lg) => lg && Array.isArray(lg.rows) && lg.rows.length).length
    : STANDINGS_TAB_ORDER.length;
  const sport2 = tbl.sport;
  const mode = state.ui.standingsMode === 'detail' ? 'detail' : 'basic';
  const sort = state.standingsSort[tabId] || { key: 'rank', dir: 'asc' };
  const base = tbl.rows.map((r, i) => ({ ...r, rank: r.rank || i + 1 }));
  const rows = sortStandingRows(base, sort);
  const cols = standingViewColumns(tbl, mode).map((c) => ({ ...c, w: standingColWidth(c) }));
  const hlMap = standingHighlights(tbl, cols);
  const zones = STANDING_ZONES[tabId] || [];
  const meta = STANDINGS_TAB_META[tabId] || { label: tbl.name, season: '' };
  if (tbl.seasonOverride) meta.season = tbl.seasonOverride;
  const sportDef = STANDINGS_SPORTS.find((s) => s.sport === sport2) || STANDINGS_SPORTS[0];
  const asOf = tbl.real ? '공식 순위표' : `${NOW0.getMonth() + 1}.${NOW0.getDate()}`;
  const offrank = sort.key !== 'rank';

  const sportTabs = STANDINGS_SPORTS.map((s) => `<button class="seg ${sport2 === s.sport ? 'active' : ''}" type="button" data-act="standings-sport" data-sport="${s.sport}" aria-pressed="${sport2 === s.sport}" data-testid="standings-sport-${s.sport}">${esc(s.label)}</button>`).join('');
  const leagueChips = sportDef.leagues.map((id) => `<button class="chip ${tabId === id ? 'active' : ''}" type="button" data-act="standings-league" data-league="${id}" aria-pressed="${tabId === id}" data-testid="league-tab-${id}">${esc(STANDINGS_TAB_META[id].label)}</button>`).join('');

  // v2.8.2 — 순위 34 · 팀 104 고정 + 숫자 열은 최소 폭을 바탕으로 남는 폭만 비례 확장.
  //   상세 보기는 min-width 가 카드보다 넓어져 숫자 열만 오른쪽으로 가로 스크롤(순위·팀은 sticky 고정).
  // v3.3.59 — 기본↔상세 전환 시 열 폭·숫자 x좌표 고정: 모든 열을 고정 px 폭으로 두고 남는 폭은 맨 끝 빈 열(1fr)이 흡수
  const minTotal = ST_RANK_W + ST_TEAM_W + cols.reduce((s, c) => s + c.w, 0);
  const gridStyle = `--st-rank-w: ${ST_RANK_W}px; --cols: ${ST_RANK_W}px ${ST_TEAM_W}px ${cols.map((c) => `${c.w}px`).join(' ')} minmax(0, 1fr); min-width: ${minTotal}px;`;

  const sortCol = cols.find((c) => c.key === sort.key);
  const sortLabel = sort.key === 'rank' ? '공식 순위' : (sortCol ? sortCol.label : sort.key === 'wl' ? '승-패' : sort.key);
  const sortDirLabel = sort.dir === 'asc' ? '낮은 순' : '높은 순';
  const lgNote = tbl.note || (tbl.real ? '공식 순위표' : '데모 데이터');

  const legendItems = zones
    .map((z) => `<span class="legend-item" data-zone="${z.tone}" data-testid="legend-zone-${z.tone}-${z.from}"><i class="legend-dot" aria-hidden="true"></i>${esc(z.label)}</span>`)
    .join('');
  const hlLegend = `<span class="legend-item legend-hl" data-testid="legend-hl"><span class="hl-key"><i class="hl-swatch hl-max" aria-hidden="true"></i><b class="legend-hl-max">최고</b><i class="hl-swatch hl-min" aria-hidden="true"></i><b class="legend-hl-min">최저</b></span><span class="hl-sub">패·실점·승차는 적은 쪽이 최고</span></span>`;

  return `
    <section class="subhero" data-testid="standings-hero">
      <div class="subhero-top"><span class="subhero-kicker">${esc(sportDef.label)} · ${esc(meta.label)}</span></div>
      <h2 class="subhero-title">순위표</h2>
      <div class="subhero-stats" data-testid="standings-summary"><span>순위표 <b data-testid="standings-league-count">${realTableCount}</b>개</span><span>${tbl.real ? '공식 순위표' : '데모 데이터'}</span></div>
    </section>
    <div class="seg-row stand-sport-tabs" role="tablist" aria-label="종목 선택" data-testid="standings-sport-tabs">${sportTabs}</div>
    <div class="chips league-chips" data-testid="standings-league-chips">${leagueChips}</div>
    <div class="stand-card" data-testid="stand-card" data-mode="${mode}">
      <div class="stand-meta" data-testid="stand-meta-row">
        <span class="stand-season" data-testid="stand-season">${esc(meta.season)}</span>
        <span class="stand-asof" data-testid="stand-asof">기준 ${esc(asOf)}</span>
      </div>
      <!-- v3.3.59 — 기본/상세 토글·범례를 표 위로(긴 표도 스크롤 전에 바로 보이게) -->
      <div class="stand-pager" data-testid="stand-pager">
        <div class="seg-row seg-inline stand-mode" role="group" aria-label="보기 전환">
          <button class="seg ${mode === 'basic' ? 'active' : ''}" type="button" data-act="standings-mode" data-mode="basic" aria-pressed="${mode === 'basic'}" data-testid="stand-mode-basic">기본</button>
          <button class="seg ${mode === 'detail' ? 'active' : ''}" type="button" data-act="standings-mode" data-mode="detail" aria-pressed="${mode === 'detail'}" data-testid="stand-mode-detail">상세</button>
        </div>
      </div>
      <div class="stand-legend" data-testid="stand-legend" aria-label="구간 범례">${legendItems}${hlLegend}</div>
      <div class="stand-scroll-wrap">
        <div class="stand-scroll" data-testid="stand-scroll">
          <div class="stand-table mode-${mode}${offrank ? ' is-offrank' : ''}" style="${gridStyle}" data-testid="standings-table" data-league="${esc(tabId)}" data-mode="${mode}" data-sort-key="${esc(sort.key)}" data-sort-dir="${esc(sort.dir)}" data-groups="${tbl.groups ? tbl.groups.length : 0}">
            <div class="st-row st-head" role="row">
              <button class="st-cell st-th rank ${sort.key === 'rank' ? 'active' : ''}" type="button" data-act="sort-standings" data-key="rank" aria-label="순위로 정렬" data-testid="sort-rank"><span class="st-th-label">순위</span>${standSortInd(sort.key === 'rank', sort.dir)}</button>
              <span class="st-cell st-th team"><span class="st-th-label">팀</span></span>
              ${cols.map((c) => `<button class="st-cell st-th num ${sort.key === c.key ? 'active' : ''}" type="button" data-act="sort-standings" data-key="${c.key}" aria-label="${esc(c.label + josaRo(c.label))} 정렬" data-testid="sort-${c.key}"><span class="st-th-label">${esc(c.label)}</span>${standSortInd(sort.key === c.key, sort.dir)}</button>`).join('')}
            </div>
            ${rows.map((r) => {
              const zone = standingZoneOf(tabId, r.rank);
              const zCls = zone ? ` zone-${zone.tone}` : '';
              const zAttr = zone ? ` data-zone="${zone.tone}"` : '';
              // v3.3.1 — 스플릿 리그(파이널 A/B) 그룹 헤더: 기본 '순위' 정렬일 때만 그룹 첫 행 앞에 붙인다
              const grp = !offrank && tbl.groups && tbl.groups.length ? tbl.groups.find((g) => g.from === r.rank) : null;
              const groupHead = grp ? `<div class="st-group-head" role="row" data-group="${esc(grp.key)}" data-testid="st-group-head-${grp.from}"><span class="st-group-name">${esc(grp.label)}</span><span class="st-group-range">${grp.from}~${grp.to}위</span></div>` : '';
              const numCells = cols.map((c) => {
                const hl = hlMap[c.key];
                const cls = ['st-cell', 'num'];
                if (c.key === 'pct' || c.key === 'gb') cls.push('is-new');
                let hlAttr = '';
                if (hl && hl.max.has(r.teamId)) { cls.push('is-max'); hlAttr = ' data-hl="max"'; }
                else if (hl && hl.min.has(r.teamId)) { cls.push('is-min'); hlAttr = ' data-hl="min"'; }
                return `<span class="${cls.join(' ')}" data-col="${c.key}"${hlAttr}>${esc(standingCellText(c.key, r))}</span>`;
              }).join('');
              return `${groupHead}<div class="st-row st-click${zCls}"${zAttr} role="button" tabindex="0" data-act="open-team-sheet" data-team="${r.teamId}"${r.groupRank ? ` data-group-rank="${r.groupRank}"` : ''} aria-label="${esc(TEAMS[r.teamId].name)} 팀 정보 보기" data-testid="st-row-${r.teamId}">
            <span class="st-cell rank"><span class="st-rank-n">${r.rank}</span></span>
            <span class="st-cell team">${emblem(r.teamId, 18)}<span class="st-team-name">${esc(standingsTeamShort(r.teamId))}</span></span>
            ${numCells}
          </div>`;
            }).join('')}
          </div>
        </div>
        <span class="stand-fade" aria-hidden="true"></span>
      </div>
    </div>
    <p class="stand-note" data-testid="stand-note"><span class="sn-line">열 제목을 누르면 정렬돼요 · 팀 행을 누르면 팀 정보가 열려요</span><br><span class="sn-line">현재 정렬: <b data-testid="stand-sort-state">${esc(sortLabel)} ${sort.dir === 'asc' ? '▲' : '▼'} ${sortDirLabel}${sort.key === 'rank' ? ' (1위부터)' : ''}${offrank ? ' · 구간 띠 숨김' : ''}</b></span><br><span class="sn-line sn-meta" data-testid="stand-note-meta">${esc(lgNote)}</span>${mode === 'detail' ? '<br><span class="sn-line sn-hint" data-testid="stand-scroll-hint">상세 보기는 순위·팀 칸을 고정한 채 숫자 열만 옆으로 밀어 볼 수 있어요</span>' : ''}</p>
  `;
}

// -----------------------------------------------------------------------------
// 9. 뉴스 · 영상
// -----------------------------------------------------------------------------
function courtArt(sport) {
  const c = 'fill="none" stroke="#ffffff" stroke-opacity=".42" stroke-width="1.6"';
  if (sport === 'football')
    return `<svg class="court" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="14" y="14" width="292" height="152" ${c}/><line x1="160" y1="14" x2="160" y2="166" ${c}/><circle cx="160" cy="90" r="26" ${c}/><rect x="14" y="48" width="40" height="84" ${c}/><rect x="266" y="48" width="40" height="84" ${c}/></svg>`;
  if (sport === 'basketball')
    return `<svg class="court" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="14" y="14" width="292" height="152" ${c}/><line x1="160" y1="14" x2="160" y2="166" ${c}/><circle cx="160" cy="90" r="22" ${c}/><path d="M14 52h56v76H14" ${c}/><path d="M306 52h-56v76h56" ${c}/><circle cx="46" cy="90" r="10" ${c}/><circle cx="274" cy="90" r="10" ${c}/></svg>`;
  if (sport === 'volleyball')
    return `<svg class="court" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="14" y="24" width="292" height="132" ${c}/><line x1="160" y1="10" x2="160" y2="170" stroke="#ffffff" stroke-opacity=".85" stroke-width="2.4"/><path d="M120 24v132M200 24v132" ${c} stroke-dasharray="5 6"/><circle cx="86" cy="90" r="3" fill="#fff"/><circle cx="234" cy="90" r="3" fill="#fff"/></svg>`;
  return `<svg class="court" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M160 26 250 90 160 154 70 90Z" ${c}/><circle cx="160" cy="90" r="14" ${c}/><path d="M14 168h292" ${c}/></svg>`;
}

function newsItemTs(n) {
  if (n && n.publishedAt) {
    const t = new Date(n.publishedAt).getTime();
    if (Number.isFinite(t)) return t;
  }
  if (n && Number.isFinite(n.minutesAgo)) return NOW0.getTime() - n.minutesAgo * 60000;
  if (n && n.date) {
    const t = new Date(n.date).getTime();
    if (Number.isFinite(t)) return t;
  }
  return 0;
}
function sortNewest(list) {
  return [...list].sort((a, b) => newsItemTs(b) - newsItemTs(a));
}
function newsForSport(sport) {
  return sortNewest(NEWS.filter((n) => n.sport === sport));
}
function hlForSport(sport) {
  return dedupeNewsList(sortNewest(HIGHLIGHTS.filter((h) => h.sport === sport)));
}
function newsTabCount(tab, sport) {
  const sportOk = (x) => sport === 'all' || x.sport === sport;
  const n = tab === 'highlight' ? 0 : NEWS.filter(sportOk).length;
  const h = tab === 'news' ? 0 : HIGHLIGHTS.filter(sportOk).length;
  return n + h;
}

// v2.6.0 — 종목 섹션에 실제로 그려지는 기사·하이라이트 목록(전체 보기 미리보기 컷 포함)
function newsCatLists(cat, tab, excludeId = null) {
  const newsAll = newsForSport(cat.id);
  const hlAll = hlForSport(cat.id);
  if (tab === 'highlight') return { news: [], hl: hlAll.slice(0, 2), total: hlAll.length };
  const newsPick = excludeId ? newsAll.filter((n) => n.id !== excludeId) : newsAll;
  if (tab === 'news') return { news: newsPick.slice(0, 4), hl: [], total: newsAll.length };
  const hlPreview = hlAll.slice(0, 1);
  return { news: newsPick.slice(0, 4 - hlPreview.length), hl: hlPreview, total: newsAll.length + hlAll.length };
}
function newsOverviewCounts(tab) {
  // (v2.7.0 쓰지 않음 — 모든 건수 표시는 newsTabCount 전체 건수 기준으로 통일)
  const counts = {};
  let all = 0;
  for (const cat of NEWS_CATS) {
    counts[cat.id] = newsTabCount(tab, cat.id);
    all += counts[cat.id];
  }
  counts.all = all;
  return counts;
}
// v2.6.0 — 하이라이트 모달 안에서 바로 재생할 수 있게 유튜브 영상 ID를 뽑는다
function youtubeIdOf(url) {
  const m = String(url || '').match(/(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/)([\w-]{11})/);
  return m ? m[1] : '';
}

function highlightCard(h) {
  if (h.live) {
    return `<button class="hl-card hl-live" type="button" data-act="open-highlight" data-id="${esc(h.id)}" data-testid="highlight-${esc(h.id)}" data-sport="${esc(h.sport)}" data-kind="highlight">
      <div class="hl-thumb hl-${esc(h.sport)}">
        ${courtArt(h.sport)}
        ${h.thumb ? `<img class="hl-thumb-img" src="${esc(h.thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-testid="hl-thumb-${esc(h.id)}">` : ''}
        <span class="hl-badge">하이라이트</span>
        <span class="hl-play">${ico('play', 20)}</span>
      </div>
      <div class="hl-body">
        <span class="hl-league hl-source" data-testid="hl-source-${esc(h.id)}">공식 채널 · ${esc(h.channel)}</span>
        <strong class="hl-title">${esc(h.title)}</strong>
        <span class="hl-meta"><span class="hl-time">${esc(newsTime(h))}</span> · YouTube</span>
      </div>
    </button>`;
  }
  return `<button class="hl-card" type="button" data-act="open-highlight" data-id="${h.id}" data-testid="highlight-${h.id}" data-sport="${esc(h.sport)}" data-kind="highlight">
    <div class="hl-thumb hl-${h.sport}">
      ${courtArt(h.sport)}
      <span class="hl-badge">하이라이트</span>
      <span class="hl-dur">${esc(h.duration)}</span>
      <span class="hl-play">${ico('play', 20)}</span>
    </div>
    <div class="hl-body">
      <span class="hl-league">${esc(h.leagueName)} · ${esc(h.channel)}</span>
      <strong class="hl-title">${esc(h.title)}</strong>
      <span class="hl-meta">${fmtDate(h.date)} · ${esc(TEAMS[h.homeId].name)} vs ${esc(TEAMS[h.awayId].name)}</span>
    </div>
  </button>`;
}

// v2.5.1 — 뉴스 매거진 카드: 대표 사진(og:image URL) + 종목별 로컬 폴백(외부 차단 0%)
//   · 사진 파일을 저장소에 복제하지 않고 언론사가 공개한 og:image 주소만 <img>로 참조한다.
//   · 외부 사진이 없거나 로드 실패(차단·만료)하면 상자 바탕의 종목별 기본 이미지가 그대로 보인다.
const NEWS_FALLBACK_SPORTS = ['football', 'basketball', 'volleyball', 'baseball', 'world'];
function newsFallbackKey(sport) {
  return NEWS_FALLBACK_SPORTS.includes(sport) ? sport : 'football';
}
// v3.3.59 — 언론사 메타/로고 이미지(thumb_meta.png 등)는 기사 사진이 아니므로 걸러 종목 폴백을 쓴다
const NEWS_META_IMG_RE = /thumb[_-]?meta|(?:^|[_.\-])(?:logo|icon|favicon|sprite|blank|spacer|noimage|default)(?:[_.\-]|\.)|(?:^|[_.\-])og[_-]?default/i;
function newsImageUrl(n) {
  const u = n && typeof n.image === 'string' ? n.image.trim() : '';
  if (!/^https:\/\//.test(u)) return '';
  const base = u.split('?')[0].split('#')[0].split('/').pop() || '';
  if (NEWS_META_IMG_RE.test(base)) return '';
  return u;
}
function newsThumbHtml(n, variant) {
  const fb = newsFallbackKey(n.sport);
  const img = newsImageUrl(n);
  const cls = variant === 'main' ? 'news-thumb news-main-thumb' : 'news-thumb news-row-thumb';
  const badge = variant === 'main' ? `<span class="news-badge">${esc(sportLabel(n.sport))}</span>` : '';
  return `<div class="${cls} nb-${fb}" data-testid="news-thumb-${esc(n.id)}" data-fallback="${fb}">${img ? `<img class="news-img" src="${esc(img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-testid="news-img-${esc(n.id)}">` : ''}${badge}</div>`;
}
function newsMainCard(n) {
  const lines = newsSummaryLines(n);
  const lead = lines.length ? `<p class="news-lead">${esc(lines[0])}</p>` : '';
  return `<button class="news-card news-main" type="button" data-act="open-news" data-id="${esc(n.id)}" data-testid="news-main-${esc(n.id)}" data-sport="${esc(n.sport)}" data-kind="news">
    ${newsThumbHtml(n, 'main')}
    <div class="news-main-body">
      <div class="news-meta">${n.source ? `<span class="news-source" data-testid="news-source-${esc(n.id)}">출처 · ${esc(n.source)}</span>` : ''}<span class="news-time">· ${esc(newsTime(n))}</span></div>
      <strong class="news-main-title">${esc(n.title)}</strong>
      ${lead}
      <span class="news-more">${n.live ? '원문 기사 보기' : '3줄 요약 · 원문 보기'} ${ico('chevron', 14)}</span>
    </div>
  </button>`;
}
function newsRowCard(n) {
  return `<button class="news-card news-row" type="button" data-act="open-news" data-id="${esc(n.id)}" data-testid="news-${esc(n.id)}" data-sport="${esc(n.sport)}" data-kind="news">
    <div class="news-row-body">
      <div class="news-meta">${n.source ? `<span class="news-source" data-testid="news-source-${esc(n.id)}">출처 · ${esc(n.source)}</span>` : ''}<span class="news-time">· ${esc(newsTime(n))}</span></div>
      <strong class="news-title">${esc(n.title)}</strong>
    </div>
    ${newsThumbHtml(n, 'row')}
  </button>`;
}

function newsLiveBarHtml() {
  const counts = LIVE_NEWS.counts || computeLiveCounts();
  if (LIVE_NEWS.loaded) {
    return `<div class="live-bar" data-testid="news-live-bar"><span class="live-dot"></span><span><b>실시간 업데이트</b> · ${esc(pubRelTime(LIVE_NEWS.updatedAt) || '방금 전')} · 뉴스 <b data-testid="news-live-count">${counts.news}</b> / 하이라이트 <b data-testid="highlight-live-count">${counts.highlight}</b></span></div>`;
  }
  const label = LIVE_NEWS.error ? '오프라인 데모 모드' : '실시간 연결 중…';
  return `<div class="live-bar is-fallback" data-testid="news-live-bar"><span class="live-dot"></span><span><b>${esc(label)}</b> · 뉴스 <b data-testid="news-live-count">${counts.news}</b> / 하이라이트 <b data-testid="highlight-live-count">${counts.highlight}</b></span></div>`;
}

// v2.7.0 — 뉴스 칩·섹션 숫자는 모두 '실제 전체 건수' 한 가지 기준으로 통일
//   (전체 = 뉴스+하이라이트, 뉴스 = 기사만, 하이라이트 = 영상만 · 화면에 미리보기로 보이는 카드 수와 구분)
function newsCatChips(current, tab) {
  const cats = [{ id: 'all', name: '전체' }, ...NEWS_CATS];
  return `<div class="chips news-cat-chips" data-testid="news-cat-chips">${cats
    .map((c) => {
      const cnt = newsTabCount(tab, c.id);
      // v3.3.59 — 0건 칩(예: 하이라이트 해외 0)은 누를 수 없는 빈 화면으로 이어지지 않게 숨긴다(현재 선택 칩은 유지)
      if (c.id !== 'all' && cnt === 0 && current !== c.id) return '';
      return `<button class="chip news-chip ${current === c.id ? 'active' : ''}" type="button" data-act="news-sport" data-value="${c.id}" aria-pressed="${current === c.id}" data-testid="news-sport-${c.id}">${esc(c.name)} <b class="chip-count" data-count-for="${c.id}">${cnt}</b></button>`;
    })
    .join('')}</div>`;
}

function newsCatHead(cat, visible, total) {
  const more = total > visible ? `<button class="more-link" type="button" data-act="news-more" data-value="${cat.id}" data-testid="news-cat-more-${cat.id}">전체 보기 ${ico('chevron', 14)}</button>` : '';
  return `<div class="cat-head">
    <div class="cat-title"><h2>${esc(cat.name)} <span class="cat-sub">· ${esc(cat.sub)}</span></h2><span class="cat-total" data-testid="news-cat-total-${cat.id}">전체 ${total}건</span></div>
    ${more}
  </div>`;
}

function newsEmptyText(cat, tab) {
  if (cat.id === 'world' && tab === 'highlight') return '해외 리그 공식 하이라이트 채널은 준비 중이에요. 해외 뉴스에서 최신 소식을 확인하세요.';
  if (tab === 'highlight') return '이 종목의 하이라이트가 없어요.';
  return '이 종목의 뉴스가 없어요.';
}

function renderNewsCatSection(cat, tab, excludeId = null) {
  const lists = newsCatLists(cat, tab, excludeId);
  const visible = lists.news.length + lists.hl.length;
  const open = `<section class="news-section news-cat-section" data-testid="news-cat-${cat.id}" data-cat="${cat.id}">`;
  const empty = `${open}${newsCatHead(cat, 0, 0)}<div class="empty-card" data-testid="news-empty-${cat.id}">${esc(newsEmptyText(cat, tab))}</div></section>`;
  if (!visible) return empty;
  if (tab === 'highlight') return `${open}${newsCatHead(cat, visible, lists.total)}<div class="hl-grid">${lists.hl.map(highlightCard).join('')}</div></section>`;
  if (tab === 'news') return `${open}${newsCatHead(cat, visible, lists.total)}<div class="news-list">${lists.news.map(newsRowCard).join('')}</div></section>`;
  // 보조 탭 '전체' → 종목별 최신 3건(썸네일 행) + 하이라이트 1건 미리보기 (전체 보기에서 전체 목록)
  return `${open}${newsCatHead(cat, visible, lists.total)}<div class="news-cat-list">${lists.news.map(newsRowCard).join('')}${lists.hl.map(highlightCard).join('')}</div></section>`;
}

function renderNewsSportView(cat, tab) {
  const newsAll = newsForSport(cat.id);
  const hlAll = hlForSport(cat.id);
  const back = `<div class="news-sport-head"><button class="cat-back" type="button" data-act="news-sport" data-value="all" data-testid="news-sport-back">${ico('back', 15)} 전체 종목</button><span class="cat-crumb">${esc(cat.name)} <b>· ${esc(cat.sub)}</b></span></div>`;
  if (tab === 'highlight') {
    return `${back}<section class="news-section" data-testid="news-highlights"><div class="section-head"><h2>${esc(cat.name)} 공식 하이라이트 <span class="count">${hlAll.length}</span></h2></div>${hlAll.length ? `<div class="hl-grid">${hlAll.map(highlightCard).join('')}</div>` : `<div class="empty-card" data-testid="news-empty">${esc(newsEmptyText(cat, tab))}</div>`}</section>`;
  }
  // 종목 탭 상단 첫 기사 = 큰 메인 매거진 카드(16:9), 나머지 = 썸네일 리스트
  const hero = newsAll.length ? `<div class="news-top" data-testid="news-top-${esc(cat.id)}">${newsMainCard(newsAll[0])}</div>` : '';
  if (tab === 'news') {
    if (!newsAll.length) return `${back}<section class="news-section" data-testid="news-list"><div class="section-head"><h2>${esc(cat.name)} 뉴스 <span class="count">0</span></h2></div><div class="empty-card" data-testid="news-empty">${esc(newsEmptyText(cat, tab))}</div></section>`;
    const rows = newsAll.slice(1);
    return `${back}<section class="news-section" data-testid="news-list"><div class="section-head"><h2>${esc(cat.name)} 뉴스 <span class="count">${newsAll.length}</span></h2></div>${hero}${rows.length ? `<div class="news-list">${rows.map(newsRowCard).join('')}</div>` : ''}</section>`;
  }
  // 종목 탭 + 보조 탭 '전체' → 첫 기사는 메인 카드, 나머지 기사·하이라이트는 최신순 리스트
  if (!newsAll.length && !hlAll.length) {
    return `${back}<section class="news-section" data-testid="news-mixed"><div class="section-head"><h2>${esc(cat.name)} 뉴스·하이라이트 <span class="count">0</span></h2></div><div class="empty-card" data-testid="news-empty">${esc(newsEmptyText(cat, tab))}</div></section>`;
  }
  const rest = sortNewest([...newsAll.slice(1), ...hlAll]);
  const list = `${hero}${rest.length ? `<div class="news-list news-mixed">${rest.map((x) => (x.kind === 'highlight' ? highlightCard(x) : newsRowCard(x))).join('')}</div>` : ''}`;
  return `${back}<section class="news-section" data-testid="news-mixed"><div class="section-head"><h2>${esc(cat.name)} 뉴스·하이라이트 <span class="count">${newsAll.length + hlAll.length}</span></h2></div>${list}</section>`;
}

function renderNewsBody(sport, tab) {
  if (sport === 'all') {
    // 전체 탭 상단 = 가장 최신 기사 1장을 큰 메인 매거진 카드로
    const top = tab === 'highlight' ? null : sortNewest(NEWS)[0];
    const hero = top
      ? `<section class="news-section news-top-section" data-testid="news-top"><div class="news-top-head"><span class="news-top-kicker">오늘의 헤드라인</span><span class="news-top-line"></span></div>${newsMainCard(top)}</section>`
      : '';
    return hero + NEWS_CATS.map((cat) => renderNewsCatSection(cat, tab, top ? top.id : null)).join('');
  }
  const cat = NEWS_CATS.find((c) => c.id === sport) || NEWS_CATS[0];
  return renderNewsSportView(cat, tab);
}

function renderNews() {
  const u = state.ui;
  const sport = NEWS_CATS.some((c) => c.id === u.newsSport) ? u.newsSport : 'all';
  const tab = ['all', 'news', 'highlight'].includes(u.newsTab) ? u.newsTab : 'all';
  const tabs = [
    { value: 'all', label: '뉴스+영상' },
    { value: 'news', label: '뉴스' },
    { value: 'highlight', label: '하이라이트' },
  ];
  const body = renderNewsBody(sport, tab);
  // v2.7.0 — 칩 숫자 = 지금 고른 탭(전체/뉴스/하이라이트)의 실제 전체 건수. 안내 문구는 넣지 않고
  //   화면에는 칩 숫자·섹션의 '전체 N건'·상단 실시간 바가 모두 같은 전체 건수 기준으로 맞는다.
  return `
    <section class="subhero" data-testid="news-hero">
      <div class="subhero-top"><span class="subhero-kicker">TEAMLOOK 편집부</span><span class="subhero-date">${esc(fmtDate(new Date().toISOString()))}</span></div>
      <h2 class="subhero-title">뉴스 · 영상</h2>
      ${newsLiveBarHtml()}
    </section>
    ${newsCatChips(sport, tab)}
    <div class="seg-row seg-3" data-testid="news-type-tabs">${tabs.map((t) => `<button class="seg ${tab === t.value ? 'active' : ''}" type="button" data-act="news-tab" data-value="${t.value}" aria-pressed="${tab === t.value}" data-testid="news-tab-${t.value}">${t.label}</button>`).join('')}</div>
    ${body}
    <p class="news-credit" data-testid="news-credit">기사 제목·링크 및 공식 영상의 저작권은 각 언론사와 공식 채널에 있습니다. Google 뉴스 RSS 및 공식 YouTube RSS를 통해 자동 수집됩니다.</p>
  `;
}

// -----------------------------------------------------------------------------
// 10. MY
// -----------------------------------------------------------------------------
function notifPermissionText() {
  if (typeof Notification === 'undefined') return '지원 안 함';
  if (Notification.permission === 'granted') return '허용됨';
  if (Notification.permission === 'denied') return '차단됨';
  return '허용 전';
}
function pwaStatusText() {
  if (isStandalone()) return '이미 앱으로 설치되어 있어요';
  return '홈 화면에 추가해 앱처럼 사용할 수 있어요';
}

// v3.3.30 — MY 관심 종목·팀 고르기: 종목 → 리그(남녀 구분) → 팀 묶음 · 샘플/실데이터 중복 이름 합치기 · 저장된 관심팀 유지
const MY_FAV_LEAGUE_SPECS = [
  { key: 'kleague1', sport: 'football', label: 'K리그1' },
  { key: 'kleague2', sport: 'football', label: 'K리그2' },
  { key: 'epl', sport: 'football', label: 'EPL' },
  { key: 'laliga', sport: 'football', label: '라리가' },
  { key: 'bundesliga', sport: 'football', label: '분데스리가' },
  { key: 'seriea', sport: 'football', label: '세리에A' },
  { key: 'ligue1', sport: 'football', label: '리그1' },
  { key: 'kbl', sport: 'basketball', label: 'KBL (남)' },
  { key: 'wkbl', sport: 'basketball', label: 'WKBL (여)' },
  { key: 'nba', sport: 'basketball', label: 'NBA' },
  { key: 'vleague_m', sport: 'volleyball', label: 'V리그 남자부' },
  { key: 'vleague_w', sport: 'volleyball', label: 'V리그 여자부' },
  { key: 'kbo', sport: 'baseball', label: 'KBO' },
  { key: 'mlb', sport: 'baseball', label: 'MLB' },
  { key: 'npb', sport: 'baseball', label: 'NPB' },
  { key: 'nhl', sport: 'hockey', label: 'NHL' },
];
// 배구 실데이터 리그 id(api-vbl-l151 남자부 · l152 여자부)를 샘플과 같은 리그 칸으로 묶는다
const MY_FAV_LEAGUE_ALIAS = { 'api-vbl-l151': 'vleague_m', 'api-vbl-l152': 'vleague_w' };
function myFavLeagueKeyOf(team) {
  const lid = String((team && team.leagueId) || '');
  return MY_FAV_LEAGUE_ALIAS[lid] || lid || `api-${(team && team.sport) || ''}`;
}
function myFavTeamNorm(name) {
  return String(name || '').toLowerCase().replace(/\s+/g, '');
}
// 같은 리그 안에서 샘플 팀과 실데이터 팀이 같은 구단인지 (이름·약칭 비교)
function sameMyFavTeam(a, b) {
  const an = myFavTeamNorm(a && a.name), bn = myFavTeamNorm(b && b.name);
  const as = myFavTeamNorm(a && a.short), bs = myFavTeamNorm(b && b.short);
  if (an && bn && an === bn) return true;
  if (an && bn && Math.min(an.length, bn.length) >= 3 && (an.startsWith(bn) || bn.startsWith(an))) return true;
  if (as && bs && as.length >= 2 && as === bs) return true;
  if (an && bs && bs.length >= 3 && an.includes(bs)) return true;
  if (bn && as && as.length >= 3 && bn.includes(as)) return true;
  return false;
}
function buildMyFavGroups() {
  const byLeague = new Map();
  for (const team of Object.values(TEAMS)) {
    if (!team || !team.id || !team.sport) continue;
    const key = myFavLeagueKeyOf(team);
    if (!byLeague.has(key)) byLeague.set(key, { key, sport: team.sport, teams: [] });
    byLeague.get(key).teams.push(team);
  }
  const known = MY_FAV_LEAGUE_SPECS.map((s) => ({ ...s, meta: byLeague.get(s.key) }));
  const extraKeys = [...byLeague.keys()].filter((k) => !MY_FAV_LEAGUE_SPECS.some((s) => s.key === k));
  const leagues = known.concat(extraKeys.map((key) => {
    const g = byLeague.get(key);
    const meta = LEAGUES_META.find((l) => l.id === key);
    return { key, sport: g.sport, label: String((meta && meta.name) || LEAGUE_NAME[key] || key), meta: g };
  }));
  const favId = state.favoriteTeamId;
  const groups = [];
  for (const lg of leagues) {
    if (!lg.meta || !lg.meta.teams.length) continue;
    const clusters = [];
    for (const team of lg.meta.teams) {
      let hit = null;
      for (const c of clusters) {
        if (c.some((other) => sameMyFavTeam(team, other))) { hit = c; break; }
      }
      if (hit) hit.push(team);
      else clusters.push([team]);
    }
    const teams = clusters.map((c) => {
      const favMember = c.find((x) => x.id === favId);
      // 공식 로고가 있는 실데이터 팀을 대표로 쓰고(이름·엠블럼), 저장된 관심팀 id 는 그대로 보존한다
      const primary = c.find((x) => x.logo) || c.slice().sort((a, b) => String(b.name || '').length - String(a.name || '').length)[0] || c[0];
      return { id: favMember ? favMember.id : primary.id, primaryId: primary.id, name: primary.name, sport: primary.sport, leagueKey: lg.key, aliases: c.map((x) => x.id), selected: !!favMember };
    });
    teams.sort((a, b) => (a.selected !== b.selected ? (a.selected ? -1 : 1) : String(a.name).localeCompare(String(b.name), 'ko')));
    groups.push({ key: lg.key, sport: lg.sport, label: lg.label, teams, selectedCount: teams.filter((x) => x.selected).length });
  }
  return groups;
}
// 검색어로 팀 이름을 걸러 낸다 (접힌 리그도 검색 중에는 펼쳐 보여 준다 · 렌더 없이 DOM 만 갱신)
function applyMyFavFilter() {
  const box = document.querySelector('[data-testid="my-fav-list"]');
  if (!box) return;
  const none = document.querySelector('[data-testid="my-fav-none"]');
  const input = document.getElementById('myFavSearch');
  const raw = input ? input.value : String(state.ui.myFavQuery || '');
  const q = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
  let shownTotal = 0;
  box.classList.toggle('is-searching', !!q);
  box.querySelectorAll('.my-fav-league').forEach((grp) => {
    let shown = 0;
    grp.querySelectorAll('.team-opt').forEach((b) => {
      const hay = String(b.getAttribute('data-name') || '').toLowerCase().replace(/\s+/g, '');
      const ok = !q || hay.includes(q);
      b.hidden = !ok;
      if (ok) shown += 1;
    });
    grp.hidden = !!q && shown === 0;
    const hit = grp.querySelector('.my-fav-league-hits');
    if (hit) hit.textContent = q ? `${shown}팀 찾음` : '';
    shownTotal += shown;
  });
  box.querySelectorAll('.my-fav-sport-sec').forEach((sec) => {
    const liveGroups = Array.from(sec.querySelectorAll('.my-fav-league')).filter((g) => !g.hidden).length;
    sec.hidden = !!q && liveGroups === 0;
  });
  if (none) none.hidden = !q || shownTotal > 0;
}

function renderMy() {
  // v3.3.59 — 관심팀 미선택 허용(신규 게스트 기본값 없음) · 이미 고른 사용자는 그대로
  const hasFav = !!(state.favoriteTeamId && TEAMS[state.favoriteTeamId]);
  const t = hasFav ? TEAMS[state.favoriteTeamId] : null;
  const nick = state.nickname || '게스트';
  const initial = nick.trim().charAt(0) || '?';
  const myChatCount = Object.values(state.myChats).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
  const fs = FONT_SCALE[state.fontSize] ? state.fontSize : 'normal';
  const theme = state.theme === 'light' ? 'light' : 'dark';
  const notifSupported = typeof Notification !== 'undefined';
  // v3.3.30 — MY 관심 종목·팀: 종목 → 리그(남녀 구분) → 팀 묶음 · 검색 · 접기/펴기
  const favGroupsAll = buildMyFavGroups();
  const myFavSport = ['all', ...SPORTS.map((s) => s.id)].includes(state.ui.myFavSport) ? state.ui.myFavSport : 'all';
  const myFavLeagueCandidates = favGroupsAll.filter((g) => myFavSport === 'all' || g.sport === myFavSport);
  const myFavLeague = state.ui.myFavLeague && (state.ui.myFavLeague === 'all' || myFavLeagueCandidates.some((g) => g.key === state.ui.myFavLeague)) ? state.ui.myFavLeague : 'all';
  const myFavQuery = String(state.ui.myFavQuery || '');
  const favKeyOfSelected = (favGroupsAll.find((g) => g.teams.some((x) => x.selected)) || {}).key || '';
  const myFavSportChips = [{ value: 'all', label: '전체' }, ...SPORTS.map((s) => ({ value: s.id, label: s.name }))];
  const myFavLeagueChips = [{ value: 'all', label: '전체 리그' }, ...myFavLeagueCandidates.map((g) => ({ value: g.key, label: g.label }))];
  const myFavVisibleGroups = favGroupsAll.filter((g) => (myFavSport === 'all' || g.sport === myFavSport) && (myFavLeague === 'all' || g.key === myFavLeague));
  const myFavOpenMap = state.ui.myFavOpen && typeof state.ui.myFavOpen === 'object' ? state.ui.myFavOpen : {};
  const myFavOpenOf = (g) => {
    if (Object.prototype.hasOwnProperty.call(myFavOpenMap, g.key)) return myFavOpenMap[g.key] !== false;
    if (myFavLeague !== 'all' || myFavSport !== 'all') return true;
    return favKeyOfSelected === g.key;
  };
  const myFavTeamBtn = (x) => `<button class="team-opt ${x.selected ? 'active' : ''}" type="button" data-act="choose-team" data-team="${x.id}" data-name="${esc(x.name)}" aria-pressed="${x.selected}" data-testid="team-opt-${x.id}">${emblem(x.primaryId, 24)}<span>${esc(x.name)}</span>${x.selected ? ico('check', 15) : ''}</button>`;
  const myFavLeagueHtml = (g) => {
    const open = myFavOpenOf(g);
    const sel = g.selectedCount ? ` (선택 ${g.selectedCount})` : '';
    return `<div class="my-fav-league${open ? ' is-open' : ''}" data-league-key="${g.key}" data-sport="${g.sport}" data-testid="my-fav-league-${g.key}">
      <button class="my-fav-league-head" type="button" data-act="my-fav-league-toggle" data-league="${g.key}" aria-expanded="${open}" data-testid="my-fav-league-toggle-${g.key}">
        ${ico('chevron', 14, 'my-fav-chev')}
        <span class="my-fav-league-name">${esc(g.label)}</span>
        <span class="my-fav-league-meta" data-testid="my-fav-league-count-${g.key}">${g.teams.length}팀${sel}</span>
        <span class="my-fav-league-hits" data-testid="my-fav-league-hits-${g.key}"></span>
      </button>
      <div class="team-grid my-fav-teams" data-testid="my-fav-teams-${g.key}"${open ? '' : ' hidden'}>${g.teams.map(myFavTeamBtn).join('')}</div>
    </div>`;
  };
  const myFavListHtml = myFavSport === 'all' && myFavLeague === 'all'
    ? SPORTS.map((sp) => {
      const gs = myFavVisibleGroups.filter((g) => g.sport === sp.id);
      if (!gs.length) return '';
      const nTeams = gs.reduce((n, g) => n + g.teams.length, 0);
      return `<section class="my-fav-sport-sec" data-sport="${sp.id}" data-testid="my-fav-sport-sec-${sp.id}">
        <div class="my-fav-sport-head"><span class="my-fav-sport-name">${esc(sp.name)}</span><span class="my-fav-sport-meta">${gs.length}개 리그 · ${nTeams}팀</span></div>
        ${gs.map(myFavLeagueHtml).join('')}
      </section>`;
    }).join('')
    : myFavVisibleGroups.map(myFavLeagueHtml).join('');
  // v3.3.30 — 알림음 4종 선택 상태 (MY > 알림 설정 > 알림음)
  const alertSel = alertSoundId();
  const alertMeta = alertSoundMeta(alertSel);
  const alertOnNow = feedSoundOn();
  const alertOptionsHtml = ALERT_SOUNDS.map((s) => {
    const active = s.id === alertSel;
    return `<div class="sound-opt${active ? ' is-active' : ''}" data-testid="sound-opt-${s.id}">
      <button class="sound-opt-main" type="button" data-act="sound-select" data-value="${s.id}" aria-pressed="${active}" data-testid="sound-select-${s.id}">
        <span class="sound-radio" aria-hidden="true">${active ? ico('check', 12) : ''}</span>
        <span class="sound-opt-text"><strong>${esc(s.name)}${active ? ` <em class="sound-now" data-testid="sound-now">선택됨</em>` : ''}</strong><span>${esc(s.desc)}</span></span>
      </button>
      <button class="sound-listen" type="button" data-act="sound-preview" data-value="${s.id}" aria-label="${esc(s.name)} 미리 듣기" data-testid="sound-preview-${s.id}"${alertOnNow ? '' : ' disabled aria-disabled="true"'} title="${alertOnNow ? `${esc(s.name)} 미리 듣기` : '알림음을 켜면 미리 들을 수 있어요'}">${ico('soundOn', 14)}<span>미리 듣기</span></button>
    </div>`;
  }).join('');
  // v3.2.8 — 폰 백그라운드 알림(Web Push) 패널 상태
  const pushOk = pushSupported();
  const pushOn = pushConfiguredOn();
  const pushSubCount = state.subscribedMatches.length;
  const pushNoteText = pushSubCount
    ? `관심 경기 ${pushSubCount}개 · 종 아이콘으로 추가한 경기의 시작 30분 전·시작·주요 이벤트·종료를 잠금화면으로 보내드려요`
    : '경기 카드의 종 아이콘을 눌러 관심 경기를 추가하면 시작 30분 전·시작·주요 이벤트·종료를 잠금화면으로 보내드려요';
  const pushLastTest = state.push && state.push.lastTestAt
    ? ` · 마지막 테스트 ${fmtTime(new Date(state.push.lastTestAt).toISOString())}${state.push.lastTestResult === 'fail' ? ' 실패' : ''}`
    : '';
  const pushStateKey = pushUiState();
  const pushPermNow = pushPermission();
  // v3.3.59 — 권한 차단·미지원이면 백그라운드 알림 스위치/테스트 버튼을 비활성화하고 알림 항목 태그를 정리(모순 제거)
  const pushBlockedNow = pushStateKey === 'blocked';
  const pushDisabledNow = pushStateKey === 'blocked' || pushStateKey === 'unsupported';
  let pushCtaHtml = '';
  if (pushStateKey === 'needs-connect') {
    const ctaTitle = pushPermNow === 'granted' ? '알림 권한은 허용됐는데 백그라운드 연결이 안 돼 있어요' : '백그라운드 알림을 켜 보세요';
    const ctaDesc = pushPermNow === 'granted' ? '한 번만 누르면 이 폰을 서버에 등록하고 잠금화면 알림을 받기 시작해요' : '알림 권한을 허용하면 앱을 닫아 둬도 잠금화면으로 알려드려요';
    pushCtaHtml = `<div class="push-connect-cta" data-testid="push-connect-cta">
      <div class="push-connect-text"><strong>${ctaTitle}</strong><span>${ctaDesc}</span></div>
      <button class="btn navy push-connect-btn" type="button" data-act="push-connect" data-testid="push-connect">${ico('bell', 16)} 백그라운드 알림 연결하기</button>
    </div>`;
  } else if (pushStateKey === 'blocked') {
    pushCtaHtml = `<div class="push-blocked" data-testid="push-blocked">${ico('info', 14)} 권한 차단됨 · 폰 설정(브라우저 주소창 자물쇠 → 알림)에서 TEAMLOOK 알림을 허용한 뒤 스위치를 켜 주세요 · 아래 알림 항목은 앱 안 알림에만 적용돼요</div>`;
  }
  const pushErrRaw = PUSH.lastError || PUSH.subCheckError;
  const pushErrorHtml = pushErrRaw
    ? `<p class="push-error" data-testid="push-error">${ico('info', 13)} 마지막 오류: ${esc(PUSH.lastError ? pushErrorMessage(PUSH.lastError) : PUSH.subCheckError)}</p>`
    : '';
  const swRow = (key, title, desc, opt = {}) => {
    const on = opt.on != null ? !!opt.on : !!state.settings[key];
    const act = opt.act || 'toggle-setting';
    const testid = opt.testid || `switch-${key}`;
    const dis = !!opt.disabled;
    return `<div class="set-row${dis ? ' is-disabled' : ''}">
      <div class="set-text"><strong>${title}</strong><span>${desc}</span></div>
      <button class="switch ${on ? 'on' : ''}" type="button" role="switch" aria-checked="${on}" aria-label="${title}" data-act="${act}" data-key="${key}" data-testid="${testid}"${dis ? ' disabled aria-disabled="true" data-disabled="1"' : ''}><span class="knob"></span></button>
    </div>`;
  };
  const segBtn = (act, value, label, cur, testid) => `<button class="seg ${cur === value ? 'active' : ''}" type="button" data-act="${act}" data-value="${value}" aria-pressed="${cur === value}" data-testid="${testid}">${label}</button>`;
  return `
    <section class="my-hero" data-testid="my-hero">
      <div class="my-hero-top">
        <button class="avatar big my-avatar avatar-edit" type="button" data-act="open-avatar" aria-label="프로필 사진·아이콘 변경" title="프로필 사진·아이콘 변경" data-testid="my-avatar"${myAvatarAttrs()}>${myAvatarInner(48)}<i class="avatar-edit-badge" aria-hidden="true">${ico('edit', 11)}</i></button>
        <div class="profile-info">
          <span class="my-hero-kicker">닉네임</span>
          <strong data-testid="my-nickname">${esc(nick)}</strong>
          <span class="my-hero-sub">${hasFav ? `관심팀 ${esc(t.name)} · ${esc(SPORT_NAME[t.sport])}` : '관심팀 미선택'} · v${esc(APP_VERSION)}</span>
        </div>
        <button class="my-hero-btn" type="button" data-act="open-nick" data-testid="open-nick" aria-label="닉네임 변경">닉네임 변경</button>
      </div>
      <!-- v3.3.0 — 팬·적중률·승부예상 지표 제거: 관심 경기 · 출석만 남긴다 -->
      <div class="my-hero-stats">
        <button class="my-stat-btn" type="button" data-act="open-subs" data-testid="my-subs" aria-label="관심 경기 목록 보기">관심 경기 <b data-testid="my-stat-subs">${state.subscribedMatches.length}</b>${ico('chevron', 13)}</button>
      </div>
    </section>

    <!-- v3.3.0 — 오늘 출석 체크만 유지 (배지·칭호 · 승부 예상/팬/랭킹 메뉴 삭제) -->
    ${attendCardHtml()}

    <section class="card my-fav-card" data-testid="my-fav">
      <div class="card-head"><h2>관심 종목·팀</h2><span class="sub">종목 → 리그별 · 남녀 구분</span></div>
      <div class="my-fav-now" data-testid="my-fav-now">지금 관심팀 <b>${hasFav ? esc(t.name) : '아직 없음'}</b><span class="sub">· ${hasFav ? esc(SPORT_NAME[t.sport] || t.sport) : '아래에서 팀을 골라 보세요'}</span></div>
      <div class="my-fav-filter">
        <div class="my-fav-filter-line"><span class="sched-filter-label">종목</span>${chipRow('my-fav-sport', myFavSportChips, myFavSport, 'my-fav-sport-chips', 'my-fav-sport')}</div>
        <div class="my-fav-filter-line"><span class="sched-filter-label">리그</span>${chipRow('my-fav-league', myFavLeagueChips, myFavLeague, 'my-fav-league-chips', 'my-fav-league')}</div>
        <div class="my-fav-search-wrap">${ico('search', 15)}<input id="myFavSearch" class="my-fav-search" type="search" inputmode="search" autocomplete="off" placeholder="팀 이름 찾기 (예: 현대, 레이커스)" value="${esc(myFavQuery)}" data-testid="my-fav-search" aria-label="팀 이름 찾기"></div>
      </div>
      <div class="my-fav-list" data-testid="my-fav-list">${myFavListHtml}</div>
      <p class="my-fav-empty" data-testid="my-fav-none" hidden>찾는 팀이 없어요 · 다른 이름으로 검색해 보세요</p>
    </section>

    <!-- v3.0.2 — 알림 설정: 경기 푸시 알림(저장 0건) 과 팬 · 활동 알림(최근 20건 · 본인 설정) 완전 분리 -->
    <section class="card" data-testid="my-notif">
      <div class="card-head"><h2>알림 설정</h2><span class="sub">경기 푸시와 팬 활동을 따로 켜고 꺼요</span></div>

      <div class="notif-sec" data-testid="notif-sec-match">
        <div class="notif-sec-head"><h3>경기 푸시 알림</h3><span class="notif-sec-tag">알림함 저장 안 함</span></div>
        <p class="notif-sec-note" data-testid="notif-match-note">${ico('info', 13)} 폰 푸시·알림음으로만 울리고 알림함에 저장하지 않아요</p>
        <!-- v3.2.8 — 폰 백그라운드 알림(Web Push): 상태 한눈에(연결됨/미연결/권한 차단됨) + 권한 허용 후 구독 없으면 '백그라운드 알림 연결하기' CTA -->
        <div class="push-box" data-testid="push-box" data-push-state="${pushStateKey}">
          <div class="notif-sec-head"><h3>폰 백그라운드 알림</h3><span class="notif-sec-tag">앱을 닫아도 도착</span></div>
          <div class="push-status-row">
            <span class="push-state-pill is-${pushStateKey}" data-testid="push-state">${esc(pushStateLabel())}</span>
            <span class="push-status-text" data-testid="push-status">${esc(pushStatusText())}${esc(pushLastTest)}</span>
          </div>
          ${pushCtaHtml}
          ${pushErrorHtml}
          <p class="notif-sec-note" data-testid="push-note">${ico('info', 13)} ${esc(pushNoteText)}</p>
          ${swRow('push', '폰 백그라운드 알림 받기', pushBlockedNow ? '알림 권한이 차단돼 켤 수 없어요 · 권한 허용 후 켜 주세요' : '앱을 꺼 둬도 잠금화면에 알려드려요', { act: 'toggle-push', on: pushDisabledNow ? false : pushOn, testid: 'switch-push', disabled: pushDisabledNow })}
          <p class="notif-sec-note" data-testid="push-interest-only-note">${ico('info', 13)} 관심 경기(종)만 알림 · 종 아이콘을 켠 경기만 팝업·알림음·백그라운드 알림이 울려요</p>
          <div class="notif-test-row push-test-row">
            <button class="btn navy" type="button" data-act="push-test" data-testid="push-test" ${pushOk && !pushDisabledNow ? '' : 'disabled aria-disabled="true"'} title="${pushOk ? (pushDisabledNow ? '알림 권한을 허용하면 보낼 수 있어요' : '') : '이 브라우저는 백그라운드 알림을 지원하지 않아요'}">${ico('bell', 16)} 테스트 알림 보내기</button>
          </div>
        </div>
        <div class="notif-sec-head push-sub-head"><h3>알림 항목</h3><span class="notif-sec-tag" data-testid="notif-items-tag">${pushBlockedNow ? '앱 안 알림만 · 권한 차단됨' : '앱 안 · 잠금화면 공통'}</span></div>
        ${swRow('start', '경기 시작', '경기시작 30분 전과 시작 시 알려드려요')}
        ${swRow('goal', '득점·주요 이벤트', '축·하·야 득점, 농구 쿼터·연장, 배구 세트·5세트, 퇴장·부상 변수 때 알려드려요')}
        ${swRow('end', '경기 종료', '최종 결과를 알려드려요')}
        ${swRow('sound', '알림음', `주요 이벤트·종료 때 ${alertMeta.name}${josaRo(alertMeta.name)} 울려요`, { act: 'toggle-sound', on: alertOnNow, testid: 'switch-sound' })}
        <div class="notif-sec-head sound-list-head" data-testid="sound-list-head"><h3>알림음 고르기</h3><span class="notif-sec-tag">${ALERT_SOUNDS.length}가지 · 직접 들어 보고 선택</span></div>
        <div class="sound-list" data-testid="sound-list" role="radiogroup" aria-label="알림음 고르기">${alertOptionsHtml}</div>
        ${alertOnNow ? '' : '<p class="sound-off-note" data-testid="sound-off-note">알림음을 켜면 각 벨소리를 미리 들어 볼 수 있어요</p>'}
        <!-- v3.3.40 — 알림음 목록 아래 ⓘ 안내문 2개 제거(카드 설명 1줄로 대체) -->
        <div class="notif-test-row">
          <button class="btn navy" type="button" data-act="notif-test" data-testid="notif-test" ${notifSupported && !pushBlockedNow ? '' : 'disabled aria-disabled="true"'} title="${notifSupported ? (pushBlockedNow ? '알림 권한을 허용하면 보낼 수 있어요' : '') : '이 브라우저는 알림을 지원하지 않아요'}">${ico('bell', 16)} 알림 테스트</button>
          <span class="sub" data-testid="notif-perm">브라우저 알림 권한: ${notifPermissionText()}</span>
        </div>
        ${notifSupported ? '' : `<p class="notif-unsupported" data-testid="notif-unsupported">${ico('info', 14)} 이 브라우저는 시스템 알림을 지원하지 않아요. 경기 알림은 앱 안에서 알림음으로만 울려요.</p>`}
      </div>

    </section>

    <section class="card" data-testid="my-display">
      <div class="card-head"><h2>화면 설정</h2><span class="sub">이 기기에 저장</span></div>
      <div class="set-row">
        <div class="set-text"><strong>글자 크기</strong></div>
        <div class="seg-row seg-inline" role="group" aria-label="글자 크기" data-testid="fontsize-group">${segBtn('set-fontsize', 'small', '작게', fs, 'fontsize-small')}${segBtn('set-fontsize', 'normal', '보통', fs, 'fontsize-normal')}${segBtn('set-fontsize', 'large', '크게', fs, 'fontsize-large')}</div>
      </div>
      <div class="set-row">
        <div class="set-text"><strong>테마</strong></div>
        <div class="seg-row seg-inline" role="group" aria-label="테마" data-testid="theme-group">${segBtn('set-theme', 'light', '라이트', theme, 'theme-light')}${segBtn('set-theme', 'dark', '다크', theme, 'theme-dark')}</div>
      </div>
    </section>

    <section class="card pwa-card" data-testid="my-pwa">
      <div class="pwa-left"><img class="pwa-ico" src="./icons/icon-192.png?v=3.3.64" width="26" height="26" alt="" draggable="false" data-testid="my-pwa-icon"><div><strong>앱 설치 (PWA)</strong><span class="sub">${pwaStatusText()}</span></div></div>
      <div class="pwa-actions">
        <button class="btn sm navy" type="button" data-act="pwa-install" data-testid="my-pwa-install">설치</button>
        <button class="btn sm" type="button" data-act="install-guide" data-testid="my-install-guide">설치 방법</button>
      </div>
    </section>

    <section class="card list-card" data-testid="my-policy">
      <div class="card-head"><h2>고객지원 & 정책</h2></div>
      <button class="row-btn" type="button" data-act="open-support" data-testid="open-support">${ico('help', 18)}<span>문의하기</span>${ico('chevron', 16)}</button>
      <button class="row-btn" type="button" data-act="open-notice" data-testid="open-notice">${ico('info', 18)}<span>공지사항</span>${ico('chevron', 16)}</button>
      <button class="row-btn" type="button" data-act="open-terms" data-testid="open-terms">${ico('doc', 18)}<span>이용약관</span>${ico('chevron', 16)}</button>
      <button class="row-btn" type="button" data-act="open-privacy" data-testid="open-privacy">${ico('shield', 18)}<span>개인정보처리방침</span>${ico('chevron', 16)}</button>
      <button class="row-btn danger" type="button" data-act="open-delete" data-testid="open-delete">${ico('trash', 18)}<span>계정 삭제 요청</span>${ico('chevron', 16)}</button>
      <button class="row-btn" type="button" data-act="reset-data" data-testid="reset-data">${ico('refresh', 18)}<span>앱 데이터 초기화</span>${ico('chevron', 16)}</button>
    </section>

    <section class="card about-card" data-testid="my-about">
      <div class="about-row version"><span>앱 버전</span><b data-testid="my-version">${APP_VERSION}${LIVE_MATCHES.loaded ? '' : ' (데모)'}</b></div>
      <div class="about-row"><span>데이터</span><b>${LIVE_MATCHES.loaded ? '오늘 경기 일정·스코어 실시간 연동' : '데모 데이터'}</b></div>
      <p class="about-note">오늘 경기 일정·스코어는 최신 상태로 유지되고, 종목별 공식 순위표와 예정 경기 프리뷰가 함께 동작합니다.</p>
    </section>
    <!-- v3.2.8 — MY 맨 아래 작은 현재 버전 표기: 눈으로 최신 여부 즉시 확인 -->
    <p class="my-version-foot" data-testid="my-version-foot">TEAMLOOK SPORTS · v${esc(APP_VERSION)}</p>
  `;
}

// -----------------------------------------------------------------------------
// 11. 검색
// -----------------------------------------------------------------------------
const SEARCH_SUGGESTIONS = ['인천', '손흥민', '울산', 'K리그1', '서울 SK', '흥국생명', 'LG', '홈런'];
// v2.6.0 — 초성(ㅇㅊ→인천, ㅅㅇ→서울) · 영문명/약자(LAL·Liverpool) 검색 + 최근 검색어
const CHOSUNG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function chosungOf(str) {
  let out = '';
  for (const ch of String(str || '')) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) out += CHOSUNG[Math.floor((code - 0xac00) / 588)];
    else out += ch.toLowerCase();
  }
  return out;
}
function isChosungQuery(q) {
  const t = String(q || '').replace(/\s+/g, '');
  return t.length > 0 && /^[ㄱ-ㅎ]+$/.test(t) ? t : '';
}
function addRecentSearch(term) {
  const q = String(term || '').trim().slice(0, 40);
  if (!q) return;
  state.recentSearches = [q, ...(state.recentSearches || []).filter((x) => x !== q)].slice(0, 8);
  saveState();
}

function searchAll(q) {
  const query = q.trim().toLowerCase();
  if (!query) return null;
  const cho = isChosungQuery(query);
  const teams = Object.values(TEAMS).filter((t) => {
    const hay = [t.name, t.short, t.badge, t.en || '', t.abbr || '', ...(t.aliases || [])].map((x) => String(x).toLowerCase());
    if (hay.some((x) => x && x.includes(query))) return true;
    if (cho) return [chosungOf(t.name), chosungOf(t.short), chosungOf(t.badge)].join('|').includes(cho);
    return false;
  });
  const players = [];
  for (const [tid, list] of Object.entries(ROSTERS)) {
    for (const p of list) if (p.name.toLowerCase().includes(query) || (cho && chosungOf(p.name).includes(cho))) players.push({ teamId: tid, name: p.name, pos: p.pos, extra: false });
  }
  for (const k of KOREAN_EXTRA || []) {
    if (k.name.toLowerCase().includes(query) || (cho && chosungOf(k.name).includes(cho))) players.push({ teamId: k.teamId || '', teamName: k.teamName || '', name: k.name, pos: k.pos || '', note: k.note || '', extra: true });
  }
  const leagues = LEAGUES_META.filter((l) => l.name.toLowerCase().includes(query) || l.id.includes(query));
  const matches = MATCHES.filter((m) => {
    const h = TEAMS[m.homeId];
    const a = TEAMS[m.awayId];
    if (cho) return [h, a].some((t) => [chosungOf(t.short), chosungOf(t.name)].join('|').includes(cho));
    return (
      m.leagueName.toLowerCase().includes(query) ||
      m.venue.toLowerCase().includes(query) ||
      h.name.toLowerCase().includes(query) ||
      a.name.toLowerCase().includes(query) ||
      h.short.toLowerCase().includes(query) ||
      a.short.toLowerCase().includes(query) ||
      [h, a].some((t) => [t.en || '', t.abbr || '', ...(t.aliases || [])].some((x) => x.toLowerCase().includes(query)))
    );
  });
  const news = [...NEWS, ...HIGHLIGHTS].filter((n) => n.title.toLowerCase().includes(query) || newsSummaryLines(n).join(' ').toLowerCase().includes(query));
  return { teams: teams.slice(0, 12), players: players.slice(0, 8), leagues, matches: matches.slice(0, 8), news: news.slice(0, 6) };
}

function teamNextMatch(teamId) {
  const cands = TEAM_MATCHES[teamId] || [];
  return (
    cands.find((m) => effectiveStatus(m) === 'live') ||
    cands.filter((m) => effectiveStatus(m) === 'upcoming').sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff))[0] ||
    cands.filter((m) => effectiveStatus(m) === 'finished').sort((a, b) => new Date(b.kickoff) - new Date(a.kickoff))[0] ||
    null
  );
}

// v3.3.59 — 검색 결과 선수 포지션 영문 약어 → 한글 표기
const POS_KO = {
  GK: '골키퍼', DF: '수비수', MF: '미드필더', FW: '공격수',
  G: '가드', F: '포워드', C: '센터',
  S: '세터', OH: '아웃사이드 히터', OP: '아포짓 스파이커', MB: '미들 블로커', L: '리베로',
  '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', DH: '지명타자',
};
function posKoOf(pos) {
  const k = String(pos || '').trim().toUpperCase();
  return POS_KO[k] || String(pos || '');
}
function searchResultButton(type, id, emblemHtml, title, sub, extraAttrs = '') {
  return `<button class="sr-item" type="button" data-act="search-open" data-type="${type}" data-id="${esc(id)}" ${extraAttrs} data-testid="search-result-${type}-${esc(id)}">
    <span class="sr-icon">${emblemHtml}</span>
    <span class="sr-text"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span>
    ${ico('chevron', 16)}
  </button>`;
}

function renderSearchResults(q) {
  const box = $('searchResults');
  if (!box) return;
  const query = q.trim();
  if (!query) {
    const quickTeams = ['incheon', 'fcseoul', 'seoul-sk', 'heungkuk', 'lg'];
    const recents = state.recentSearches || [];
    box.innerHTML = `
      ${recents.length ? `<div class="search-empty-head">최근 검색어 <button class="mini-link" type="button" data-act="search-recent-clear" data-testid="recent-clear-all">전체 삭제</button></div>
      <div class="recent-list" data-testid="recent-list">${recents
        .map((r) => `<div class="recent-item"><button class="recent-term" type="button" data-act="search-fill" data-q="${esc(r)}" data-testid="recent-${esc(r)}">${esc(r)}</button><button class="recent-del" type="button" data-act="search-recent-del" data-q="${esc(r)}" aria-label="${esc(r)} 최근 검색어 삭제" data-testid="recent-del-${esc(r)}">${ico('close', 12)}</button></div>`)
        .join('')}</div>` : ''}
      <div class="search-empty-head">인기 검색어</div>
      <div class="chips search-suggest-chips">${SEARCH_SUGGESTIONS.map((s) => `<button class="chip" type="button" data-act="search-fill" data-q="${esc(s)}" data-testid="suggest-${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div class="search-empty-head">인기 팀</div>
      <div class="sr-list">${quickTeams.map((id) => searchResultButton('team', id, emblem(id, 32), TEAMS[id].name, `${LEAGUE_NAME[TEAMS[id].leagueId] || ''} · ${SPORT_NAME[TEAMS[id].sport]}`)).join('')}</div>
    `;
    return;
  }
  const res = searchAll(query);
  const total = res.teams.length + res.players.length + res.leagues.length + res.matches.length + res.news.length;
  const echo = `<div class="search-query-echo" data-testid="search-echo">'<b>${esc(query)}</b>' 검색 결과 <span class="count">${total}</span></div>`;
  if (!total) {
    // v3.3.59 — 결과 없음 화면에 다음 행동(검색어 지우기 · 인기 검색어) 추가
    box.innerHTML = `${echo}<div class="empty-card search-empty-card" data-testid="search-empty">
      <p class="search-empty-msg">'${esc(query)}' 검색 결과가 없어요.<br>다른 팀·선수·리그 이름으로 검색해 보세요. 초성(ㅇㅊ → 인천)과 영문 약자(LAL, EPL)도 돼요.</p>
      <div class="search-empty-actions"><button class="mini-btn navy" type="button" data-act="search-clear" data-testid="search-empty-clear">검색어 지우기</button></div>
      <div class="search-empty-head">이렇게 검색해 보세요</div>
      <div class="chips search-suggest-chips">${SEARCH_SUGGESTIONS.slice(0, 4).map((s) => `<button class="chip" type="button" data-act="search-fill" data-q="${esc(s)}" data-testid="search-empty-suggest-${esc(s)}">${esc(s)}</button>`).join('')}</div>
    </div>`;
    return;
  }
  let html = echo;
  if (res.teams.length) {
    html += `<div class="search-empty-head">팀 <span class="count">${res.teams.length}</span></div><div class="sr-list">${res.teams
      .map((t) => searchResultButton('team', t.id, emblem(t.id, 32), t.name, `${LEAGUE_NAME[t.leagueId] || ''} · ${SPORT_NAME[t.sport]}${t.en ? ` · ${t.en}` : ''}`))
      .join('')}</div>`;
  }
  if (res.players.length) {
    html += `<div class="search-empty-head">선수 <span class="count">${res.players.length}</span></div><div class="sr-list">${res.players
      .map((p) => {
        const teamName = p.extra ? (p.teamId && TEAMS[p.teamId] ? TEAMS[p.teamId].name : p.teamName || '소속팀 미등록') : TEAMS[p.teamId].name;
        const em = p.extra ? `<span class="sr-league">${ico('user', 18)}</span>` : emblem(p.teamId, 32);
        return searchResultButton('player', `${p.teamId}:${p.name}`, em, p.name, `${teamName} · ${posKoOf(p.pos)}`, `data-extra="${p.extra ? '1' : '0'}"`);
      })
      .join('')}</div>`;
  }
  if (res.leagues.length) {
    html += `<div class="search-empty-head">리그 <span class="count">${res.leagues.length}</span></div><div class="sr-list">${res.leagues
      .map((l) => searchResultButton('league', l.id, `<span class="sr-league">${ico('flag', 18)}</span>`, l.name, `${SPORT_NAME[l.sport]} · 일정에서 보기`))
      .join('')}</div>`;
  }
  if (res.matches.length) {
    html += `<div class="search-empty-head">경기 <span class="count">${res.matches.length}</span></div><div class="sr-list">${res.matches
      .map((m) => {
        const st = effectiveStatus(m);
        const stLabel = st === 'live' ? 'LIVE' : st === 'upcoming' ? fmtKickoff(m.kickoff) : '종료';
        return searchResultButton('match', m.id, emblem(m.homeId, 26), `${TEAMS[m.homeId].short} vs ${TEAMS[m.awayId].short}`, `${m.leagueName} · ${stLabel}`);
      })
      .join('')}</div>`;
  }
  if (res.news.length) {
    html += `<div class="search-empty-head">뉴스·영상 <span class="count">${res.news.length}</span></div><div class="sr-list">${res.news
      .map((n) => searchResultButton(n.kind === 'highlight' ? 'highlight' : 'news', n.id, `<span class="sr-league">${ico(n.kind === 'highlight' ? 'play' : 'news', 18)}</span>`, n.title, n.kind === 'highlight' ? `${n.live ? '공식 채널 · ' : ''}${n.source || n.leagueName} · 하이라이트` : `${n.source} · ${newsTime(n)}`))
      .join('')}</div>`;
  }
  box.innerHTML = html;
}

function renderSearch() {
  return `
    <div class="search-box">
      <span class="search-ico">${ico('search', 18)}</span>
      <input id="searchInput" class="search-input" type="text" inputmode="search" enterkeyhint="search" placeholder="팀·선수·리그 검색 (초성·영문 가능)" value="${esc(ui.searchQuery)}" autocomplete="off" aria-label="검색어 입력" data-testid="search-input">
      <button class="search-clear" type="button" data-act="search-clear" aria-label="검색어 지우기" data-testid="search-clear" ${ui.searchQuery ? '' : 'hidden'}>${ico('close', 15)}</button>
    </div>
    <div id="searchResults" class="search-results" data-testid="search-results"></div>
  `;
}

// -----------------------------------------------------------------------------
// 12. 응원톡 공통 조각
// -----------------------------------------------------------------------------
function likeBase(id) {
  return 1 + (hashStr(String(id)) % 8);
}
function likeCount(id) {
  return likeBase(id) + (state.likedIds.includes(id) ? 1 : 0);
}

function chatItemHtml(it, locked = false) {
  // v3.0.0 — 응원톡 회원 메시지: 팀 배지 도트 · 적중률/연승 배지 · 팬/응원 토글 · 신고 · 닉네임 링크
  return v3ChatItemHtml(it, locked);
}

function feedItemHtml(it) {
  if (it.kind === 'ai') {
    return `<article class="msg ai" data-kind="ai"${it.real ? ' data-real="1"' : ''}><div class="ai-head"><span class="ai-badge">${it.real ? '실시간 스코어' : 'AI 중계'}</span>${it.label ? `<span class="ai-time">${esc(it.label)}</span>` : ''}</div><p class="ai-text">${esc(it.text)}</p></article>`;
  }
  if (it.kind === 'system') {
    return `<div class="system-pill" data-kind="system">${ico('ball', 13)}<span>${esc(it.text)}</span></div>`;
  }
  if (it.kind === 'me') return chatItemHtml({ ...it, timeLabel: null });
  return chatItemHtml({ ...it, kind: 'fan', timeLabel: null });
}

function previewChatItems(match) {
  const seed = match.preview?.chat || match.result?.chat || [];
  const items = seed.map((c, i) => ({ id: `${match.id}-s${i}`, kind: 'fan', user: c[0], side: c[1], text: c[2], timeLabel: c[3] }));
  const mine = (state.myChats[match.id] || []).map((mm) => ({ id: mm.id, kind: 'me', user: state.nickname, text: mm.text, timeLabel: '' }));
  return [...items, ...mine].filter((it) => it.kind === 'me' || !state.blockedUsers.includes(it.user));
}

function chatListHtml(match, locked = false) {
  const items = previewChatItems(match);
  if (!items.length) return '<div class="empty">아직 응원톡이 없어요. 첫 메시지를 남겨 보세요.</div>';
  return items.map((it) => chatItemHtml(it, locked)).join('');
}

function composerHtml(matchId) {
  return `<form class="composer" data-form="chat" data-match="${matchId}" autocomplete="off">
    <button class="composer-ico" type="button" data-act="open-safety" data-match="${matchId}" aria-label="응원톡 신고·차단" title="응원톡 신고·차단" data-testid="open-safety"><span aria-hidden="true">${ico('shield', 18)}</span></button>
    <button class="nick-chip" type="button" data-act="open-nick" aria-label="닉네임 변경" data-testid="composer-nick">${esc(state.nickname)}</button>
    <input class="chat-input" id="chatInput" name="chat" type="text" maxlength="200" placeholder="응원톡 남기기" enterkeyhint="send" aria-label="응원 메시지 입력" data-testid="chat-input">
    <button class="send-btn" type="submit" aria-label="보내기" data-testid="chat-send" disabled aria-disabled="true">${ico('send', 18)}</button>
  </form>`;
}
// v2.6.0 — 입력 전에는 전송 버튼 비활성, 공백만 있으면 비활성 유지
function syncComposerState(input) {
  if (!input) return;
  const form = input.closest('form');
  const btn = form ? form.querySelector('.send-btn') : null;
  if (btn) {
    const on = input.value.trim().length > 0;
    btn.disabled = !on;
    btn.setAttribute('aria-disabled', String(!on));
  }
}

// -----------------------------------------------------------------------------
// 13. 경기 상세 — 프리뷰 (UPCOMING)
// -----------------------------------------------------------------------------
function formRow(team, form, avg) {
  return `<div class="form-row">
    <div class="fr-team">${emblem(team.id, 24)}<strong>${esc(team.short)}</strong></div>
    <div class="fb-row" data-testid="form-${team.id}">${form
      .map((r) => `<span class="fb ${r === 'W' ? 'w' : r === 'D' ? 'd' : 'l'}">${r === 'W' ? '승' : r === 'D' ? '무' : '패'}</span>`)
      .join('')}</div>
    <div class="fr-avg"><span>득점 <b>${fmtNum(avg.gf)}</b></span><span>실점 <b>${fmtNum(avg.ga)}</b></span></div>
  </div>`;
}

function injuryClass(status) {
  if (status === '결장') return 'out';
  if (status === '출장정지') return 'susp';
  return 'doubt';
}

// v3.3.18 — 축구 라인업(ESPN summary.rosters): 포메이션 배지 · 선발 11명 · 교체 명단 · 등번호 · 한글 포지션 · 득점/도움/경고/퇴장/교체 배지
function footballBadgesHtml(p) {
  const out = [];
  const minsOf = (arr) => (Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x).slice(0, 4) : []);
  const add = (cls, label, count, minArr, testid) => {
    const mins = minsOf(minArr);
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (!n && !mins.length) return;
    const num = n > 1 ? ` ${n}` : '';
    const mt = mins.length ? ` ${mins.join(' ')}` : '';
    out.push(`<span class="fb-bdg ${cls}" data-testid="${testid}">${esc(label)}${esc(num + mt)}</span>`);
  };
  add('is-goal', '골', p.goals, p.goal_min, 'fb-goal');
  add('is-assist', '도움', p.assists, p.assist_min, 'fb-assist');
  add('is-yellow', '경고', p.yellow, p.yellow_min, 'fb-yellow');
  add('is-red', '퇴장', p.red, p.red_min, 'fb-red');
  if (p.sub_in) {
    const mins = minsOf(p.sub_min);
    out.push(`<span class="fb-bdg is-sub" data-testid="fb-subin">${esc(`투입${mins.length ? ` ${mins.join(' ')}` : ''}`)}</span>`);
  }
  if (p.sub_out) {
    const mins = minsOf(p.sub_min);
    out.push(`<span class="fb-bdg is-sub" data-testid="fb-subout">${esc(`교체 아웃${mins.length ? ` ${mins.join(' ')}` : ''}`)}</span>`);
  }
  return out.join('');
}
// v3.3.19 — 양쪽 대칭 2열: 짧은 한글 포지션(골키퍼 / 수비 / 미드 / 공격), 교체 선수는 포지션 생략
function footballShortPos(p) {
  const pos = String((p && p.pos) || '').trim();
  const raw = String((p && p.pos_raw) || '').toUpperCase().trim();
  if (!pos || pos === '교체' || raw === 'SUB') return '';
  if (/골키퍼/.test(pos) || raw === 'G' || raw === 'GK') return '골키퍼';
  if (/수비|윙백/.test(pos) || /^(?:CD|CB|LB|RB|LWB|RWB|DF)/.test(raw)) return '수비';
  if (/미드/.test(pos) || /^(?:DM|CM|LM|RM|AM|MF)/.test(raw)) return '미드';
  if (/공격|스트라이커|윙/.test(pos) || /^(?:LW|RW|F|CF|ST|FW)/.test(raw)) return '공격';
  return pos;
}
// 한 칸: 홈은 [등번호][이름 / 포지션·배지] 좌정렬, 원정은 반대로 뒤집어 우정렬
function footballCellHtml(p, side, group) {
  if (!p) return `<div class="fbl-cell is-empty is-${side}" aria-hidden="true"></div>`;
  const badges = footballBadgesHtml(p);
  const pos = footballShortPos(p);
  const posHtml = pos ? `<em class="fbl-pos">${esc(pos)}</em>` : '';
  const meta = side === 'away' ? `${badges}${posHtml}` : `${posHtml}${badges}`;
  return `<div class="fbl-cell is-${side}" data-side="${side}" data-group="${esc(group)}" data-player="${esc(p.name || '')}" data-no="${esc(p.no || '')}">
      <span class="fbl-no">${esc(p.no || '')}</span>
      <span class="fbl-body">
        <span class="fbl-name">${esc(p.name || '')}</span>
        ${meta ? `<span class="fbl-meta">${meta}</span>` : ''}
      </span>
    </div>`;
}
function footballHeadHtml(m, side, ps) {
  const teamId = side === 'home' ? m.homeId : m.awayId;
  const team = TEAMS[teamId] || {};
  const formation = String((ps && ps.formation) || '').trim();
  const shortName = team.short || team.name || '';
  return `<div class="fbl-head is-${side}" data-side="${side}" data-testid="fbl-head-${side}">
      <span class="fbl-logo">${emblem(teamId, 22)}</span>
      <strong class="fbl-team" title="${esc(team.name || shortName)}">${esc(shortName)}</strong>
      ${formation ? `<b class="fb-form" data-testid="fbl-formation-${side}">${esc(formation)}</b>` : ''}
    </div>`;
}
function footballSectionHtml(group, label, em, homes, aways) {
  if (!homes.length && !aways.length) return '';
  const count = homes.length && aways.length ? (homes.length === aways.length ? String(homes.length) : `${homes.length}·${aways.length}`) : String(homes.length || aways.length);
  // 같은 줄(1행~11행) 높이를 양쪽이 맞추도록 홈·원정 선수를 한 행에 나란히 놓는다
  const rows = Math.max(homes.length, aways.length);
  let cells = '';
  for (let i = 0; i < rows; i++) {
    cells += (homes[i] ? footballCellHtml(homes[i], 'home', group) : `<div class="fbl-cell is-empty is-home" aria-hidden="true"></div>`);
    cells += (aways[i] ? footballCellHtml(aways[i], 'away', group) : `<div class="fbl-cell is-empty is-away" aria-hidden="true"></div>`);
  }
  return `<section class="fbl-sec" data-group="${esc(group)}" data-testid="fbl-${em}">
      <div class="fbl-band"><b>${esc(label)} <em>${esc(count)}</em></b></div>
      <div class="fbl-grid" data-side-grid="${em}">${cells}</div>
    </section>`;
}
// ─────────────────────────────────────────────────────────────────────────────
// v3.3.21 — 축구 전술판 피치 (승인 시안 A/B 이식)
//   · 종료(finished) → B안: 자체 평점 색깔 배지 + 공식 이벤트 아이콘 + 계산식·안내문
//   · 예정(예상 라인업) · 진행 중(live) → A안: 평점 배지 없음 · 확정 등번호·이름 + 실시간 공식 이벤트 아이콘(⚽/A/경고/퇴장/↓)
//   · [피치 | 대칭 표] 토글(기본 피치) — 대칭 표는 v3.3.19 2열 리스트 그대로
//   · 허구 0: 팀 대표색·선수·이벤트·평점 재료는 모두 ESPN 원문(Worker detail)만 사용
// ─────────────────────────────────────────────────────────────────────────────
const PITCH_W = 366;
const PITCH_COLS = { 1: [183], 2: [110, 256], 3: [66, 183, 300], 4: [46, 137.3, 228.7, 320], 5: [37, 110, 183, 256, 329] };
const PITCH_GEOM = { A: { H: 768, gk: 72, top: 132, bottom: 312, off: 15 }, B: { H: 872, gk: 74, top: 146, bottom: 362, off: 33 } };
const PITCH_RATING_TIERS = [['9.0+', '#1d4ed8'], ['8.0+', '#2563eb'], ['7.0+', '#16a34a'], ['6.5+', '#a87708'], ['6.0+', '#c2410c'], ['6.0 미만', '#dc2626']];
const PITCH_B_NOTE = '※ 골·도움·유효슈팅·파울·카드·선방 기록으로 계산한 자체 평점 (실제 스포츠앱과 0.3~0.8점 차이 가능)';
const PITCH_FORMULA = '기준 6.5 · 골 +1.1 · 도움 +0.7 · 유효슈팅 +0.2 · 파울 −0.1 · 경고 −0.4 · 퇴장 −1.6 · GK 선방 +0.25 · 실점 −0.25 · 범위 4.0~9.8';
const PITCH_A_NOTE = '※ 선수 사진·평점 없이 등번호 배지와 이벤트 아이콘만으로 표시합니다';
const PITCH_SHORT = { '스즈키 시온': '스즈키', '가마다 다이치': '가마다', '알리송 베커': '알리송' };
const PITCH_IC = {
  goal: '<svg class="pt-ic" data-testid="pitch-icon" data-icon="goal" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.1" fill="#fff" stroke="#0b1220" stroke-width=".9"/><path d="M8 4.5l2.65 1.93-.93 3.14H6.28L5.35 6.43z" fill="#0b1220"/><path d="M8 4.5V1.5M10.65 6.43l2.8-.95M9.72 9.57l1.72 2.5M6.28 9.57l-1.72 2.5M5.35 6.43l-2.8-.95" stroke="#0b1220" stroke-width=".95" stroke-linecap="round" fill="none"/></svg>',
  assist: '<svg class="pt-ic" data-testid="pitch-icon" data-icon="assist" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.1" fill="#0ea5e9" stroke="#fff" stroke-width="1.1"/><text x="8" y="11.3" text-anchor="middle" font-size="9.4" font-weight="900" fill="#fff" font-family="Pretendard,sans-serif">A</text></svg>',
  yellow: '<svg class="pt-ic" data-testid="pitch-icon" data-icon="yellow" viewBox="0 0 16 16" aria-hidden="true"><rect x="4.5" y="2.1" width="7" height="11.8" rx="1.5" fill="#facc15" stroke="#5b4300" stroke-width=".9"/></svg>',
  red: '<svg class="pt-ic" data-testid="pitch-icon" data-icon="red" viewBox="0 0 16 16" aria-hidden="true"><rect x="4.5" y="2.1" width="7" height="11.8" rx="1.5" fill="#ef4444" stroke="#5b0b0b" stroke-width="1"/></svg>',
  sub: '<svg class="pt-ic" data-testid="pitch-icon" data-icon="sub" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.3" y="1.3" width="13.4" height="13.4" rx="3.2" fill="#fff" stroke="#0b1220" stroke-width=".7"/><path d="M8 3.5v7.4M4.8 8.1L8 11.4l3.2-3.3" stroke="#e11d48" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
function footballPitchVariant(m) {
  return effectiveStatus(m) === 'finished' ? 'B' : 'A';
}
// 자체 평점 (B안): 기준 6.5 + 골 1.1 + 도움 0.7 + 유효슈팅 0.2 − 파울 0.1 − 경고 0.4 − 퇴장 1.6 · GK 선방 +0.25 − 실점 0.25 · 범위 4.0~9.8
function footballPitchRating(p) {
  const raw = String((p && p.pos_raw) || '').toUpperCase().trim();
  const isGk = raw === 'G' || raw === 'GK';
  let s = 6.5;
  s += (Number(p.goals) || 0) * 1.1;
  s += (Number(p.assists) || 0) * 0.7;
  s += (Number(p.shotsOnTarget) || 0) * 0.2;
  s -= (Number(p.foulsCommitted) || 0) * 0.1;
  s -= (Number(p.yellow) || 0) * 0.4;
  s -= (Number(p.red) || 0) * 1.6;
  if (isGk) {
    s += (Number(p.saves) || 0) * 0.25;
    s -= (Number(p.goalsConceded) || 0) * 0.25;
  }
  return Math.max(4.0, Math.min(9.8, Math.round(s * 10) / 10));
}
function footballPitchRatingColor(r) {
  if (r >= 9.0) return '#1d4ed8';
  if (r >= 8.0) return '#2563eb';
  if (r >= 7.0) return '#16a34a';
  if (r >= 6.5) return '#a87708';
  if (r >= 6.0) return '#c2410c';
  return '#dc2626';
}
function footballPitchShort(name) {
  const n = String(name || '').trim();
  if (!n) return '';
  if (PITCH_SHORT[n]) return PITCH_SHORT[n];
  const t = n.split(/\s+/);
  if (t.length === 1) return n;
  const particles = new Set(['더', '맥', '판', '반', '데', '라', '폰', '디', '달']);
  if (t.length >= 3 && particles.has(t[t.length - 2])) return t[t.length - 2] + t[t.length - 1];
  return t[t.length - 1];
}
function footballPitchHexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function footballPitchMix(rgb, target, t) {
  const c = rgb.map((v, i) => Math.round(v + (target[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
// 팀 대표색(ESPN 원문 color hex) → 원형 등번호 배지 색 (흰 유니폼은 밝은 바탕 + 어두운 글씨)
function footballPitchJerseyStyle(color) {
  const rgb = footballPitchHexRgb(color);
  if (!rgb) return '';
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  if (lum > 0.72) {
    return `--jt:#0b1220;--jb:${footballPitchMix(rgb, [110, 130, 160], 0.45)};--jf:radial-gradient(circle at 35% 28%, ${footballPitchMix(rgb, [255, 255, 255], 0.3)}, ${footballPitchMix(rgb, [120, 140, 170], 0.35)} 72%)`;
  }
  const hi = footballPitchMix(rgb, [255, 255, 255], 0.28);
  const lo = footballPitchMix(rgb, [0, 0, 0], 0.38);
  const border = lum < 0.15 ? 'rgba(255,255,255,.6)' : footballPitchMix(rgb, [255, 255, 255], 0.5);
  return `--jt:#fff;--jb:${border};--jf:radial-gradient(circle at 35% 28%, ${hi}, ${lo} 72%)`;
}
function footballPitchArc(cx, lineY, spotY, r, top) {
  const dy = Math.abs(lineY - spotY);
  if (dy >= r) return '';
  const dx = Math.sqrt(r * r - dy * dy);
  const sweep = top ? 0 : 1;
  return `<path d="M ${(cx - dx).toFixed(1)} ${lineY.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${sweep} ${(cx + dx).toFixed(1)} ${lineY.toFixed(1)}" stroke="rgba(255,255,255,.62)" stroke-width="1.15" fill="none"/>`;
}
function footballPitchSvg(H) {
  const W = PITCH_W, cx = W / 2, bx = 8, fw = W - 2 * bx, fh = H - 2 * bx;
  const boxw = fw * 0.403, boxd = fh * 0.155, sixw = fw * 0.270, sixd = fh * 0.052, spotd = fh * 0.104, arcR = fh * 0.086, ccR = 42;
  const st = 'stroke="rgba(255,255,255,.62)" stroke-width="1.15" fill="none"';
  const f = (n) => Number(n).toFixed(1);
  const box = (x, y, w, h) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" ${st}/>`;
  const parts = [];
  parts.push(`<rect x="${f(cx - 29)}" y="2" width="58" height="6" rx="1.5" fill="rgba(255,255,255,.22)" stroke="rgba(255,255,255,.55)" stroke-width="1"/>`);
  parts.push(`<rect x="${f(cx - 29)}" y="${f(H - 8)}" width="58" height="6" rx="1.5" fill="rgba(255,255,255,.22)" stroke="rgba(255,255,255,.55)" stroke-width="1"/>`);
  parts.push(box(bx, bx, fw, fh));
  parts.push(`<line x1="${bx}" y1="${f(H / 2)}" x2="${W - bx}" y2="${f(H / 2)}" ${st}/>`);
  parts.push(`<circle cx="${cx}" cy="${f(H / 2)}" r="${ccR}" ${st}/>`);
  parts.push(`<circle cx="${cx}" cy="${f(H / 2)}" r="1.9" fill="rgba(255,255,255,.75)"/>`);
  parts.push(box(cx - boxw / 2, bx, boxw, boxd));
  parts.push(box(cx - sixw / 2, bx, sixw, sixd));
  parts.push(`<circle cx="${cx}" cy="${f(bx + spotd)}" r="1.7" fill="rgba(255,255,255,.75)"/>`);
  parts.push(footballPitchArc(cx, bx + boxd, bx + spotd, arcR, true));
  parts.push(box(cx - boxw / 2, H - bx - boxd, boxw, boxd));
  parts.push(box(cx - sixw / 2, H - bx - sixd, sixw, sixd));
  parts.push(`<circle cx="${cx}" cy="${f(H - bx - spotd)}" r="1.7" fill="rgba(255,255,255,.75)"/>`);
  parts.push(footballPitchArc(cx, H - bx - boxd, H - bx - spotd, arcR, false));
  const cr = 7;
  parts.push(`<path d="M ${bx} ${bx + cr} A ${cr} ${cr} 0 0 1 ${bx + cr} ${bx}" ${st}/>`);
  parts.push(`<path d="M ${W - bx - cr} ${bx} A ${cr} ${cr} 0 0 1 ${W - bx} ${bx + cr}" ${st}/>`);
  parts.push(`<path d="M ${W - bx} ${H - bx - cr} A ${cr} ${cr} 0 0 1 ${W - bx - cr} ${H - bx}" ${st}/>`);
  parts.push(`<path d="M ${bx + cr} ${H - bx} A ${cr} ${cr} 0 0 1 ${bx} ${H - bx - cr}" ${st}/>`);
  return parts.join('');
}
// 포지션 원문(pos_raw) → 라인 깊이 (골키퍼 → 수비 → 수비형 미드 → 중앙 미드 → 공격형 미드 → 윙/세컨드 → 최전방)
function footballPitchDepth(p) {
  const a = String((p && p.pos_raw) || '').toUpperCase().trim();
  if (!a) return 2.5;
  if (/^(G|GK)$/.test(a)) return 0;
  if (/^(CD|CB)/.test(a)) return 1.0;
  if (/^(LB|RB|LWB|RWB)/.test(a)) return 1.05;
  if (/^DF/.test(a)) return 1.0;
  if (/^(DM|CDM)/.test(a)) return 2.0;
  if (/^(CM|LM|RM|MF)/.test(a)) return 2.5;
  if (/^AM/.test(a)) return 3.2;
  if (/^(LW|RW|CF|RF|LF|RS|LS)/.test(a)) return 3.8;
  if (/^(F|ST|FW)/.test(a)) return 4.2;
  return 2.5;
}
// 좌우 위치: 팀의 오른쪽(+)/왼쪽(−), 풀백·윙은 바깥(2) · 센터백·중앙 미드·공격형 미드는 안쪽(1)
function footballPitchLat(p) {
  const a = String((p && p.pos_raw) || '').toUpperCase().trim();
  const right = /-R$/.test(a) || /^(RB|RWB|RM|RW|RF|RS)$/.test(a);
  const left = /-L$/.test(a) || /^(LB|LWB|LM|LW|LF|LS)$/.test(a);
  if (!right && !left) return 0;
  const wide = /^(LB|RB|LWB|RWB|LM|RM|LW|RW)$/.test(a);
  return (right ? 1 : -1) * (wide ? 2 : 1);
}
// 선발 11명 → 골키퍼 1 + 포메이션 줄(수비→공격). 각 줄은 공격 방향에 맞춰 화면 좌→우로 정렬
function footballPitchLines(formation, starters, side) {
  const gks = [], out = [];
  for (const p of starters) {
    if (footballPitchDepth(p) === 0) gks.push(p);
    else out.push(p);
  }
  const seq = out.map((p, i) => ({ p, i, d: footballPitchDepth(p), lat: footballPitchLat(p) })).sort((a, b) => (a.d - b.d) || (a.i - b.i));
  const nums = String(formation || '').split(/[^0-9]+/).filter(Boolean).map(Number).filter((n) => n > 0);
  const sum = nums.reduce((a, b) => a + b, 0);
  let counts = (nums.length && nums.length <= 5 && sum === out.length) ? nums : null;
  if (!counts) {
    const g1 = out.filter((p) => footballPitchDepth(p) < 1.8).length;
    const g2 = out.filter((p) => { const d = footballPitchDepth(p); return d >= 1.8 && d < 3.6; }).length;
    const g3 = out.filter((p) => footballPitchDepth(p) >= 3.6).length;
    counts = [g1, g2, g3].filter((n) => n > 0);
  }
  const lines = [];
  let k = 0;
  for (const n of counts) {
    const row = seq.slice(k, k + n);
    k += n;
    row.sort((a, b) => (side === 'home' ? (b.lat - a.lat) : (a.lat - b.lat)) || (a.i - b.i));
    lines.push(row.map((x) => x.p));
  }
  return { gk: gks[0] || null, lines };
}
function footballPitchGeom(variant, nLines) {
  const base = PITCH_GEOM[variant];
  const extra = Math.max(0, nLines - 4) * (variant === 'B' ? 68 : 64);
  return { H: base.H + extra, gk: base.gk, top: base.top, bottom: base.bottom + extra, off: base.off };
}
function footballPitchRowsY(g, nLines) {
  const ys = [g.gk];
  if (nLines <= 1) ys.push((g.top + g.bottom) / 2);
  else for (let i = 0; i < nLines; i++) ys.push(g.top + ((g.bottom - g.top) * i) / (nLines - 1));
  return ys;
}
function footballPitchNodeHtml(p, side, x, cy, variant, colN, geom, color) {
  const W = PITCH_W;
  const off = geom.off;
  const top = cy - off;
  const icons = [];
  const push = (n, k) => { const c = Math.max(0, Math.floor(Number(n) || 0)); for (let i = 0; i < c; i++) icons.push(PITCH_IC[k]); };
  push(p.goals, 'goal');
  push(p.assists, 'assist');
  push(p.yellow, 'yellow');
  push(p.red, 'red');
  if (p.sub_out) icons.push(PITCH_IC.sub);
  let iconsHtml = '';
  if (icons.length) {
    const iw = icons.length * 13 + (icons.length - 1) * 2;
    let cls = 'pt-icons';
    let style = '';
    if (x + 16 + iw <= W - 5) style = `left:calc(50% + 16px);top:${off}px;`;
    else if (icons.length <= 2) { cls += ' vert'; style = `left:calc(50% + 16px);top:${off}px;`; }
    else style = `right:calc(50% + 16px);top:${off}px;`;
    iconsHtml = `<span class="${cls}" style="${style}">${icons.join('')}</span>`;
  }
  let rate = '';
  if (variant === 'B') {
    const r = footballPitchRating(p);
    rate = `<span class="pt-rate" data-testid="pitch-rate" style="background:${footballPitchRatingColor(r)}">${r.toFixed(1)}</span>`;
  }
  return `<div class="pt-node${variant === 'B' ? ' is-b' : ''}" data-testid="pitch-player" data-side="${side}" data-name="${esc(p.name || '')}" data-col="${colN}" style="left:${((x / W) * 100).toFixed(2)}%;top:${top.toFixed(1)}px;">${rate}<span class="pt-jersey ${side}" style="${footballPitchJerseyStyle(color)}">${esc(p.no || '')}</span><span class="pt-nm">${esc(footballPitchShort(p.name))}</span>${iconsHtml}</div>`;
}
function footballPitchBenchHtml(hb, ab, expected) {
  if (!hb.length && !ab.length) return '';
  const col = (side, list) => `<div class="pt-bench-col is-${side}" data-testid="pitch-bench-${side}"><b>${side === 'home' ? '홈' : '원정'} 교체${expected ? ' · 직전 경기 명단' : ''} <em>${list.length}</em></b><ul>${list.map((p) => `<li><i>${esc(p.no || '')}</i><span>${esc(p.name || '')}</span></li>`).join('')}</ul></div>`;
  return `<div class="pt-bench">${col('home', hb)}${col('away', ab)}</div>`;
}
function footballLineupViewOf(matchId) {
  if (!ui.lineupView) ui.lineupView = {};
  return ui.lineupView[matchId] === 'table' ? 'table' : 'pitch';
}
function footballPitchBoardHtml(m, d, hs, as, hb, ab) {
  const variant = footballPitchVariant(m);
  const st = effectiveStatus(m);
  const ps = d.players || {};
  const sideInfo = { home: ps.home || {}, away: ps.away || {} };
  const sets = {
    home: footballPitchLines(sideInfo.home.formation, hs, 'home'),
    away: footballPitchLines(sideInfo.away.formation, as, 'away'),
  };
  const nLines = Math.max(sets.home.lines.length, sets.away.lines.length, 1);
  const geom = footballPitchGeom(variant, nLines);
  const ys = footballPitchRowsY(geom, nLines);
  const homeColor = (d.home && d.home.color) || (TEAMS[m.homeId] && TEAMS[m.homeId].color) || '';
  const awayColor = (d.away && d.away.color) || (TEAMS[m.awayId] && TEAMS[m.awayId].color) || '';
  let nodes = '';
  for (const side of ['home', 'away']) {
    const set = sets[side];
    const color = side === 'home' ? homeColor : awayColor;
    const yOf = (y) => (side === 'home' ? y : geom.H - y);
    if (set.gk) nodes += footballPitchNodeHtml(set.gk, side, PITCH_COLS[1][0], yOf(ys[0]), variant, 1, geom, color);
    set.lines.forEach((row, i) => {
      if (!row.length) return;
      const n = row.length;
      const xs = n <= 5 ? PITCH_COLS[n] : row.map((_, j) => 25 + (316 * j) / (n - 1));
      const cy = yOf(ys[i + 1] != null ? ys[i + 1] : ys[ys.length - 1]);
      row.forEach((p, j) => { nodes += footballPitchNodeHtml(p, side, xs[j], cy, variant, n, geom, color); });
    });
  }
  const chip = (side) => {
    const teamId = side === 'home' ? m.homeId : m.awayId;
    const team = TEAMS[teamId] || {};
    const fm = String((sideInfo[side] && sideInfo[side].formation) || '').trim();
    return `<div class="pt-tchip is-${side}" data-testid="pitch-team-${side}"><span class="pt-tlogo">${emblem(teamId, 18)}</span><span class="pt-tn">${esc(team.name || team.short || '')}</span>${fm ? `<b class="pt-fm">${esc(fm)}</b>` : ''}</div>`;
  };
  let centerHtml = '';
  if (st === 'upcoming') {
    centerHtml = `<div class="pt-score"><span class="pt-pill">VS</span><span class="pt-st">${esc(fmtDate(m.kickoff))} ${esc(fmtTime(m.kickoff))}</span></div>`;
  } else {
    const sc = (d.score && typeof d.score === 'object' ? d.score : null) || (st === 'finished' ? (m.result && m.result.score) : (m.live && m.live.anchorScore)) || null;
    const hsTxt = sc && sc.home != null ? sc.home : '-';
    const asTxt = sc && sc.away != null ? sc.away : '-';
    const stTxt = st === 'finished' ? '풀타임 · FULL TIME' : `진행 중${m.realClock ? ` · ${m.realClock}` : ''}`;
    centerHtml = `<div class="pt-score"><span class="pt-pill">${esc(hsTxt)}<i>:</i>${esc(asTxt)}</span><span class="pt-st">${esc(stTxt)}</span></div>`;
  }
  const legend = [['goal', '골'], ['assist', '도움'], ['yellow', '경고'], ['red', '퇴장'], ['sub', '교체 아웃']]
    .map(([k, label]) => `<span class="pt-lgd">${PITCH_IC[k].replace('data-testid="pitch-icon"', 'data-testid="pitch-legend-icon"')}<em>${esc(label)}</em></span>`).join('');
  const tiers = variant === 'B' ? `<div class="pt-tiers" data-testid="pitch-tiers">${PITCH_RATING_TIERS.map(([lab, c]) => `<span class="pt-tier"><i style="background:${c}"></i>${esc(lab)}</span>`).join('')}</div>` : '';
  const expected = String(d.lineup_type || '') === 'expected' || (st === 'upcoming' && String(d.lineup_type || '') !== 'confirmed');
  const footNote = variant === 'B'
    ? `<p class="pt-note" data-testid="pitch-note-b">${esc(PITCH_B_NOTE)}</p><p class="pt-formula" data-testid="pitch-formula">${esc(PITCH_FORMULA)}</p>`
    : `<p class="pt-note" data-testid="pitch-note-a">${esc(PITCH_A_NOTE)}</p>`;
  return `<div class="pt-board" data-testid="pitch-board" data-variant="${variant}" data-lineup-type="${esc(String(d.lineup_type || ''))}" data-expected="${expected ? '1' : '0'}">
    <div class="pt-pitch" data-testid="pitch-surface" style="height:${geom.H}px">
      <svg class="pt-lines" viewBox="0 0 ${PITCH_W} ${geom.H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${footballPitchSvg(geom.H)}</svg>
      ${chip('home')}${chip('away')}${centerHtml}${nodes}
    </div>
    <div class="pt-foot"><div class="pt-legend">${legend}</div>${tiers}${footNote}</div>
    ${footballPitchBenchHtml(hb, ab, expected)}
  </div>`;
}
function footballPitchBadgeHtml(m, d, variant) {
  const st = effectiveStatus(m);
  const lt = String(d.lineup_type || '');
  if (variant === 'B') return { cls: 'is-rating', text: '확정 라인업 · 자체 평점', sub: st === 'finished' ? '경기 종료 · 공식 기록 기준' : '' };
  if (lt === 'expected' || (st === 'upcoming' && lt !== 'confirmed')) {
    return { cls: 'is-expected', text: '예상 라인업 · 직전 공식 경기 기준', sub: '부상·로테이션으로 실제 선발이 바뀔 수 있어요' };
  }
  return { cls: 'is-confirmed', text: '확정 라인업', sub: st === 'live' ? '공식 이벤트를 실시간으로 반영합니다' : '' };
}
function footballLineupHtml(m) {
  const d = detailOf(m.id);
  if (!d) {
    if (detailStateOf(m.id) === 'idle') return `<div class="empty-card real-no-stats" data-testid="lineup-loading">라인업 정보를 불러오는 중…</div>`;
    return `<div class="empty-card real-no-stats" data-testid="lineup-no-detail">이 경기의 라인업 정보가 아직 없어요.</div>`;
  }
  const ps = d.players && typeof d.players === 'object' ? d.players : null;
  const sideOf = (s) => (ps && ps[s] && typeof ps[s] === 'object' ? ps[s] : {});
  const home = sideOf('home');
  const away = sideOf('away');
  const hs = Array.isArray(home.starters) ? home.starters : [];
  const as = Array.isArray(away.starters) ? away.starters : [];
  const hb = Array.isArray(home.bench) ? home.bench : [];
  const ab = Array.isArray(away.bench) ? away.bench : [];
  const total = hs.length + as.length + hb.length + ab.length;
  if (!total) return `<div class="empty-card real-no-stats" data-testid="lineup-no-detail">이 경기의 라인업 정보가 아직 없어요.</div>`;
  const canPitch = hs.length > 0 && as.length > 0;
  const variant = footballPitchVariant(m);
  const view = canPitch ? footballLineupViewOf(m.id) : 'table';
  const badge = footballPitchBadgeHtml(m, d, variant);
  const toggle = canPitch
    ? `<div class="pt-tabs" role="tablist" aria-label="라인업 보기"><button type="button" class="pt-tab ${view === 'pitch' ? 'active' : ''}" role="tab" aria-selected="${view === 'pitch'}" data-act="lineup-view" data-view="pitch" data-match="${esc(m.id)}" data-testid="lineup-view-pitch">피치</button><button type="button" class="pt-tab ${view === 'table' ? 'active' : ''}" role="tab" aria-selected="${view === 'table'}" data-act="lineup-view" data-view="table" data-match="${esc(m.id)}" data-testid="lineup-view-table">대칭 표</button></div>`
    : '';
  const tableHtml = `<div class="fbl" data-testid="football-table" data-total-players="${total}">
    <div class="fbl-heads" data-testid="fbl-heads">${footballHeadHtml(m, 'home', home)}${footballHeadHtml(m, 'away', away)}</div>
    ${footballSectionHtml('선발', '선발', 'starters', hs, as)}
    ${footballSectionHtml('교체 명단', '교체', 'bench', hb, ab)}
  </div>`;
  const barHtml = (withToggle) => `<div class="pt-bar"><div class="pt-state"><span class="pt-badge ${badge.cls}" data-testid="pitch-badge">${esc(badge.text)}</span>${badge.sub ? `<span class="pt-badge-sub" data-testid="pitch-badge-sub">${esc(badge.sub)}</span>` : ''}</div>${withToggle ? toggle : ''}</div>`;
  if (view === 'table') {
    return `<div class="pt-view" data-view="table" data-testid="football-lineup" data-total-players="${total}" data-lineup-view="table">${barHtml(true)}${tableHtml}</div>`;
  }
  return `<div class="pt-view" data-view="pitch" data-testid="football-lineup" data-total-players="${total}" data-lineup-view="pitch" data-variant="${variant}">${barHtml(true)}${footballPitchBoardHtml(m, d, hs, as, hb, ab)}</div>`;
}

// v2.6.0 — 응원 투표(승리 팀 고르기) — 이 기기의 localStorage에 저장한다
function voteStats(matchId) {
  const mine = state.votes[matchId] || '';
  const mm = MATCH_MAP[matchId];
  if (mm && mm.real) {
    // v3.1.0 — 실데이터 경기는 지어낸 득표율 없이 이 기기의 내 표만 센다
    return { home: mine === 'home' ? 1 : 0, away: mine === 'away' ? 1 : 0, mine };
  }
  const h = hashStr(String(matchId));
  const baseHome = 42 + (h % 61);
  // v2.9.0 — h >> 3 은 부호 있는 시프트라 hashStr 이 큰 값이면 음수가 돼 원정 표가 음수(%-26%)로 나오던 버그 수정
  const baseAway = 38 + ((h >>> 3) % 57);
  return { home: baseHome + (mine === 'home' ? 1 : 0), away: baseAway + (mine === 'away' ? 1 : 0), mine };
}
function voteCardHtml(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const st = voteStats(m.id);
  const total = st.home + st.away;
  const hp = total ? Math.round((st.home / total) * 100) : 0;
  const ap = total ? 100 - hp : 0;
  const voted = !!st.mine;
  return `<section class="card vote-card" data-testid="vote-card" data-voted="${esc(st.mine)}">
    <div class="card-head"><h2>응원 투표</h2><span class="sub">${voted ? '투표 완료 · 이 기기에 저장' : '누가 이길까요? · 한 번 더 누르면 바뀌어요'}</span></div>
    <div class="vote-btns">
      <button class="vote-btn home ${st.mine === 'home' ? 'picked' : ''}" type="button" data-act="vote" data-match="${m.id}" data-side="home" aria-pressed="${st.mine === 'home'}" data-testid="vote-home">
        ${emblem(m.homeId, 26)}<span><strong>${esc(h.short)}</strong><em>${voted ? `${hp}%` : '홈'}</em></span>
      </button>
      <button class="vote-btn away ${st.mine === 'away' ? 'picked' : ''}" type="button" data-act="vote" data-match="${m.id}" data-side="away" aria-pressed="${st.mine === 'away'}" data-testid="vote-away">
        ${emblem(m.awayId, 26)}<span><strong>${esc(a.short)}</strong><em>${voted ? `${ap}%` : '원정'}</em></span>
      </button>
    </div>
    <div class="vote-bars" aria-hidden="${voted ? 'false' : 'true'}"><div class="vote-bar home" style="width:${voted ? hp : 50}%"></div><div class="vote-bar away" style="width:${voted ? ap : 50}%"></div></div>
    <p class="vote-meta" data-testid="vote-meta">${voted ? `현재 ${total}표 · <b data-testid="vote-mine">${st.mine === 'home' ? esc(h.short) : esc(a.short)}</b>에 투표했어요` : (m.real ? '아직 표가 없어요 · 첫 표를 남겨 보세요' : '투표하면 결과가 보여요 (데모 집계)')}</p>
  </section>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.2.0 — 예정 경기방 `분석` 탭 · AI 경기 프리뷰 (단일 카드)
//   · 이미 수집·캐시된 실제 데이터만 참고한다: live_matches.json 의 sportpro(최근 3일 경기 결과·쿼터 점수)
//     + detail_index / detail:{matchId} (팀 스탯·firsts 첫 득점/첫 3점/첫 자유투 성향)
//   · 예정 경기마다 개별 API 호출 0 · 근거가 없는 팀은 지어내지 않고 중립 안내만
//   · 가벽게 풀어 주는 뉘앙스 요약 2~3줄(단정·금지어 0)
// ─────────────────────────────────────────────────────────────────────────────
function previewTeamNames(team) {
  const out = new Set();
  if (!team) return out;
  for (const v of [team.name, team.short, team.nameRaw]) {
    if (v) out.add(String(v).trim());
  }
  return out;
}
function sportproEventsForLeague(leagueId) {
  const sp = LIVE_MATCHES.sportpro;
  const out = [];
  if (!sp || !sp.schedules || typeof sp.schedules !== 'object') return out;
  const seen = new Set();
  for (const d of Object.keys(sp.schedules)) {
    const evs = (sp.schedules[d] && sp.schedules[d].events) || [];
    for (const ev of evs) {
      if (!ev || ev.lg !== leagueId || ev.st !== 'finished' || ev.hs == null || ev.as == null) continue;
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      out.push(ev);
    }
  }
  out.sort((x, y) => (y.ts || 0) - (x.ts || 0));
  return out;
}
function teamRecentGames(m, side) {
  const team = TEAMS[side === 'home' ? m.homeId : m.awayId];
  const names = previewTeamNames(team);
  const namesLower = new Set([...names].map((s) => s.toLowerCase()));
  const hit = (v) => !!v && namesLower.has(String(v).toLowerCase());
  const games = [];
  for (const ev of sportproEventsForLeague(m.leagueId)) {
    let own = null;
    let opp = null;
    let qOwn = [];
    let qOpp = [];
    if (hit(ev.hk) || hit(ev.he)) {
      own = ev.hs; opp = ev.as; qOwn = ev.ph || []; qOpp = ev.pa || [];
    } else if (hit(ev.ak) || hit(ev.ae)) {
      own = ev.as; opp = ev.hs; qOwn = ev.pa || []; qOpp = ev.ph || [];
    }
    if (own == null || opp == null) continue;
    games.push({ ts: Number(ev.ts) || 0, own: Number(own), opp: Number(opp), win: own > opp, loss: own < opp, qOwn, qOpp });
    if (games.length >= 5) break;
  }
  return games;
}
function aggregateRecent(games) {
  if (!games || !games.length) return null;
  const n = games.length;
  const wins = games.filter((g) => g.win).length;
  const losses = games.filter((g) => g.loss).length;
  const avgFor = games.reduce((s, g) => s + g.own, 0) / n;
  const avgAgainst = games.reduce((s, g) => s + g.opp, 0) / n;
  const qFor = [0, 0, 0, 0];
  let qn = 0;
  for (const g of games) {
    if (Array.isArray(g.qOwn) && g.qOwn.length >= 4 && g.qOwn.slice(0, 4).every((v) => typeof v === 'number')) {
      qn += 1;
      for (let i = 0; i < 4; i++) qFor[i] += Number(g.qOwn[i]) || 0;
    }
  }
  return {
    n, wins, losses, avgFor, avgAgainst, avgTotal: avgFor + avgAgainst, diff: avgFor - avgAgainst,
    qFor: qn ? qFor.map((v) => v / qn) : null, lastTs: games[0].ts,
  };
}
function teamFirstsTendency(m) {
  const out = { home: { games: 0, firstScore: 0, first3pt: 0, firstFt: 0 }, away: { games: 0, firstScore: 0, first3pt: 0, firstFt: 0 } };
  const idx = DETAIL_INDEX.ids || {};
  for (const [id, e] of Object.entries(idx)) {
    if (id === m.id || !e.firsts) continue;
    const d = detailOf(id);
    if (!d || !d.firsts) continue;
    const f = d.firsts;
    for (const side of ['home', 'away']) {
      const team = TEAMS[side === 'home' ? m.homeId : m.awayId];
      if (!team) continue;
      const names = previewTeamNames(team);
      const dName = d[side] && d[side].name;
      const teamMatch = (dName && names.has(dName)) || (e[side] && names.has(e[side]));
      if (!teamMatch) continue;
      out[side].games += 1;
      for (const k of ['firstScore', 'first3pt', 'firstFt']) {
        const it = f[k];
        if (it && it.side === side) out[side][k] += 1;
      }
    }
  }
  return out;
}
function ensurePreviewDetails(m) {
  if (!m || !m.real || m.sport !== 'basketball') return;
  ensureDetailIndex().then((ids) => {
    const names = new Set([...previewTeamNames(TEAMS[m.homeId]), ...previewTeamNames(TEAMS[m.awayId])]);
    let n = 0;
    for (const [id, e] of Object.entries(ids || {})) {
      if (id === m.id || e.status !== 'finished' || !e.firsts) continue;
      if (!(names.has(e.home) || names.has(e.away))) continue;
      if (n >= 4) break;
      n += 1;
      ensureMatchDetail(id);
    }
  });
}
function fmt1(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v.toFixed(1) : '0.0';
}
function josaOf(word, withBatchim, withoutBatchim) {
  const s = String(word || '').trim();
  if (!s) return withoutBatchim;
  const c = s.charCodeAt(s.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return ((c - 0xac00) % 28) !== 0 ? withBatchim : withoutBatchim;
  if (c >= 48 && c <= 57) return [1, 1, 0, 1, 0, 0, 1, 1, 1, 0][c - 48] ? withBatchim : withoutBatchim;
  if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) return 'LMNR'.includes(String.fromCharCode(c).toUpperCase()) ? withBatchim : withoutBatchim;
  return withoutBatchim;
}
function restDaysOf(ts, kickTs) {
  if (!ts || !kickTs) return null;
  const day = (t) => Math.floor((t + 9 * 3600) / 86400);
  return Math.max(0, day(kickTs) - day(ts));
}
function buildRealPreview(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const homeRec = aggregateRecent(teamRecentGames(m, 'home'));
  const awayRec = aggregateRecent(teamRecentGames(m, 'away'));
  const tend = teamFirstsTendency(m);
  const lines = [];
  const league = m.leagueName || LEAGUE_NAME[m.leagueId] || '';
  let homePct = 50;
  let balanceLabel = '최근 기록 부족 · 중립 50 : 50';
  const hasH = !!homeRec;
  const hasA = !!awayRec;
  const kickTs = new Date(m.kickoff).getTime() / 1000;
  let foot = '최근 기록 없음 · 중립 50 : 50';
  if (hasH && hasA) {
    const rating = (rec) => 50 + ((rec.wins - rec.losses) / Math.max(1, rec.n)) * 22 + rec.diff * 1.6;
    const hr = rating(homeRec);
    const ar = rating(awayRec) - 2.2; // 홈 이점 약간
    const total = hr + ar;
    homePct = Math.max(38, Math.min(62, Math.round((hr / total) * 100)));
    balanceLabel = `최근 ${homeRec.n + awayRec.n}경기 실제 기록 기반`;
    foot = `최근 3일 공식 경기 기록 ${homeRec.n + awayRec.n}경기 기준`;
    const edge = homePct - 50;
    if (edge >= 5) lines.push(`${h.short}${josaOf(h.short, '이', '가')} 홈 이점과 최근 득점 흐름 덕에 약간 우세해 보이는 경기예요.`);
    else if (edge <= -5) lines.push(`${a.short}${josaOf(a.short, '이', '가')} 최근 득점 흐름이 좋아 원정에서도 약간 우세해 보여요.`);
    else lines.push('양 팀 최근 전력이 비슷해 막판까지 접전 흐름이 예상돼요.');
    const tot = (homeRec.avgTotal + awayRec.avgTotal) / 2;
    const isNba = m.leagueId === 'nba';
    const highLine = isNba ? 222 : 165;
    const lowLine = isNba ? 208 : 142;
    if (tot >= highLine) lines.push('두 팀 모두 최근 경기에서 득점이 많은 편이라 활발한 공격 흐름이 예상돼요.');
    else if (tot <= lowLine) lines.push('두 팀 모두 최근 수비가 단단해 낮은 점수 흐름이 예상돼요.');
    else lines.push('양 팀 최근 득실점 폭이 비슷해 팽팽한 흐름이 예상돼요.');
    const hd = restDaysOf(homeRec.lastTs, kickTs);
    const ad = restDaysOf(awayRec.lastTs, kickTs);
    const word = (d) => (d == null ? '' : d <= 1 ? '연전' : d === 2 ? '하루 휴식' : `${d - 1}일 휴식`);
    if (hd != null && ad != null) {
      if (hd === ad) lines.push(`체력 흐름은 두 팀 모두 ${word(hd)}이에요.`);
      else lines.push(`체력 흐름은 ${h.short} ${word(hd)} · ${a.short} ${word(ad)}이에요.`);
    }
    const tendLine = firstsTendencyLine(tend, h, a);
    if (tendLine) lines.push(tendLine);
    else if (homeRec.qFor && awayRec.qFor) lines.push(`1쿼터 초반 흐름은 ${h.short} 평균 ${fmt1(homeRec.qFor[0])}점 · ${a.short} 평균 ${fmt1(awayRec.qFor[0])}점이에요.`);
  } else if (hasH || hasA) {
    const rec = hasH ? homeRec : awayRec;
    const who = hasH ? h : a;
    const other = hasH ? a : h;
    balanceLabel = '한쪽 최근 기록만 확인돼 중립 50 : 50';
    foot = `최근 3일 공식 경기 기록 ${rec.n}경기 기준`;
    const dpart = rec.diff > 0
      ? `평균 ${fmt1(rec.avgFor)}점을 넣고 ${fmt1(rec.avgAgainst)}점을 내줘 득실이 앞섰어요`
      : rec.diff < 0
        ? `평균 ${fmt1(rec.avgFor)}점을 넣고 ${fmt1(rec.avgAgainst)}점을 내줘 득실이 뒤졌어요`
        : `평균 ${fmt1(rec.avgFor)}점씩 주고받았어요`;
    const whoEun = josaOf(who.short, '은', '는');
    const otherEun = josaOf(other.short, '은', '는');
    lines.push(`${who.short}${whoEun} 최근 ${rec.n}경기 ${rec.wins}승 ${rec.losses}패 · ${dpart}.`);
    const d = restDaysOf(rec.lastTs, kickTs);
    if (d != null) lines.push(d <= 1 ? `${who.short}${whoEun} 어제 경기에 이어 연전이에요.` : d === 2 ? `${who.short}${whoEun} 하루 휴식 후 경기예요.` : `${who.short}${whoEun} ${d - 1}일 휴식 후 경기예요.`);
    lines.push(`${other.short}${otherEun} 최근 경기 기록이 아직 없어 우세 여부는 판단하지 않아요.`);
  } else {
    lines.push(`${h.short} vs ${a.short} · ${league}${m.round ? ` ${m.round}` : ''} ${fmtTime(m.kickoff)} 경기예요.`);
    lines.push('최근 경기 기록이 아직 모이지 않아 이번 카드는 중립 안내만 드려요.');
  }
  return { lines: lines.slice(0, 3), homePct, awayPct: 100 - homePct, balanceLabel, foot };
}
function firstsTendencyLine(tend, h, a) {
  const sides = [
    { t: h, s: tend.home },
    { t: a, s: tend.away },
  ].filter((x) => x.s.games > 0);
  if (!sides.length) return '';
  const parts = sides.map((x) => `${x.t.short}${josaOf(x.t.short, '은', '는')} 최근 ${x.s.games}경기에서 첫 득점 ${x.s.firstScore}번 · 첫 3점 ${x.s.first3pt}번 · 첫 자유투 ${x.s.firstFt}번`);
  return `초반 흐름은 ${parts.join(' / ')} 기록됐어요.`;
}
function realPreviewCardHtml(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const pv = buildRealPreview(m);
  return `<section class="card ai-preview agency-preview" data-testid="ai-preview-card" data-home-pct="${pv.homePct}" data-away-pct="${pv.awayPct}">
    <div class="ai-head"><span class="ai-badge">AI 경기 프리뷰</span><span class="sub" data-testid="ai-preview-basis">${esc(pv.balanceLabel)}</span></div>
    <div class="pv-balance" data-testid="ai-preview-balance" role="img" aria-label="${esc(h.short)} ${pv.homePct}% ${esc(a.short)} ${pv.awayPct}%">
      <div class="pv-bal-head">
        <span class="pvbg-team home">${emblem(m.homeId, 20)}<b>${esc(h.short)}</b><em data-testid="ai-preview-home-pct">${pv.homePct}%</em></span>
        <span class="pvbg-team away"><em data-testid="ai-preview-away-pct">${pv.awayPct}%</em><b>${esc(a.short)}</b>${emblem(m.awayId, 20)}</span>
      </div>
      <div class="pvbg-bar" aria-hidden="true"><span class="pvbg-home" style="width:${pv.homePct}%"></span><span class="pvbg-away" style="width:${pv.awayPct}%"></span></div>
    </div>
    <ul class="ai-lines pv-lines" data-testid="ai-preview-lines">
      ${pv.lines.map((ln, i) => `<li data-testid="ai-preview-line-${i}">${esc(ln)}</li>`).join('')}
    </ul>
    <p class="pv-foot" data-testid="ai-preview-foot">${esc(pv.foot)}</p>
  </section>`;
}

// v3.2.3 — 경기 상세 진입 출처 구분
//   · home: 홈 탭(실시간 스코어 흐름)에서 들어온 경기 → 분석 탭이 '경기 정보'(경기장·날씨·부상자·예상 라인업)로 바뀐다
//   · schedule: 일정 탭(분석·승부 예상 흐름)에서 들어온 예정 경기 → 기존 '분석'·'승부 예상' 탭 유지
//   · 출처 표시가 없는 직접 주소는 예정 경기면 schedule, 진행 중·종료면 home 으로 기본값을 잡는다
function matchFromQuery() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  const qi = raw.indexOf('?');
  if (qi < 0) return '';
  const v = new URLSearchParams(raw.slice(qi + 1)).get('from') || '';
  return v === 'home' || v === 'schedule' ? v : '';
}
function matchToneOf(m) {
  const from = matchFromQuery();
  if (from) return from;
  return m && effectiveStatus(m) === 'upcoming' ? 'schedule' : 'home';
}
function matchHref(id, from = '', tab = '') {
  const q = [];
  if (from) q.push(`from=${from}`);
  if (tab) q.push(`tab=${tab}`);
  return `#/match/${encodeURIComponent(id)}${q.length ? `?${q.join('&')}` : ''}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.3.0 — 예정 경기 프리뷰 (2·10): 실제 보유 데이터로 10개 항목 체크 + 정보 섹션
//   · 근거: live_matches.json 의 sportpro(최근 경기 결과·쿼터 점수) · 공식 /standings 순위표 ·
//           SportsAPI Pro 축구 V2 프리뷰(h2h · pregame-form · predicted-lineups)
//   · 없는 값은 지어내지 않고 정직하게 '집계 중/데이터 수집중' 표기
// ─────────────────────────────────────────────────────────────────────────────
function previewInfoOf(m) {
  const pv = LIVE_MATCHES.previews;
  return pv && typeof pv === 'object' && pv[m.id] && typeof pv[m.id] === 'object' ? pv[m.id] : null;
}
// v3.3.1 — 에이전시 v2 무과금 유틸에서 추린 공개 경기 정보(./data/agency_info.json).
//   화이트리스트 필드(최근 5경기·상대전적 H2H·리그 순위·휴식일·뉴스 헤드라인·예상 라인업·경기장)만 읽는다.
const AGENCY_INFO = { url: './data/agency_info.json', loaded: false, error: false, updatedAt: '', sourceDate: '', games: null };
function agencyInfoOf(m) {
  const ag = LIVE_MATCHES.agency;
  if (!m || !ag || !ag.games || typeof ag.games !== 'object') return null;
  const g = ag.games[m.id];
  if (g && typeof g === 'object') return g;
  // v3.3.58 — WKBL 합성 id 보조 매칭 (앱: wkbl-047-20270102-0311 ↔ 시즌 코드가 빠진 키 wkbl-20270102-0311)
  const mm = /^wkbl-\d{3}-(\d{8}-\d{4})$/.exec(String(m.id || ''));
  if (mm) {
    for (const k of Object.keys(ag.games)) {
      const kk = /^wkbl-(?:\d{3}-)?(\d{8}-\d{4})$/.exec(k);
      if (kk && kk[1] === mm[1] && ag.games[k] && typeof ag.games[k] === 'object') return ag.games[k];
    }
  }
  return null;
}
function agencyRecentRec(f) {
  if (!f || !f.n) return null;
  const n = Number(f.n) || 0;
  if (!n) return null;
  const avgFor = typeof f.avgFor === 'number' ? f.avgFor : null;
  const avgAgainst = typeof f.avgAgainst === 'number' ? f.avgAgainst : null;
  const ts = f.lastDate ? Math.floor(Date.parse(`${f.lastDate}T12:00:00+09:00`) / 1000) : null;
  return {
    n, wins: Number(f.w) || 0, losses: Number(f.l) || 0, draws: Number(f.d) || 0,
    avgFor: avgFor != null ? avgFor : 0, avgAgainst: avgAgainst != null ? avgAgainst : 0,
    avgTotal: (avgFor || 0) + (avgAgainst || 0), diff: (avgFor || 0) - (avgAgainst || 0),
    form: String(f.form || ''), lastTs: ts, fromAgency: true,
  };
}
function agencyStandingOf(ag, side) {
  const st = ag && ag.standings;
  const s = st && (side === 'home' ? st.home : st.away);
  if (!s || s.rank == null) return null;
  return {
    tabId: ag.id, agency: true, rank: Number(s.rank), total: st.totalTeams != null ? Number(st.totalTeams) : null,
    lg: { season_label: st.label || '리그 순위' },
    row: { p: s.games != null ? s.games : null, w: s.wins != null ? s.wins : null, d: s.draws != null ? s.draws : null, l: s.losses != null ? s.losses : null, pts: s.pts != null ? s.pts : null, gf: s.gf, ga: s.ga },
  };
}
function applyAgencyVenue() {
  const ag = LIVE_MATCHES.agency;
  if (!ag || !ag.games) return;
  for (const m of MATCHES) {
    const g = ag.games[m.id];
    if (g && g.venue && String(g.venue).trim()) m.venue = koVenue(String(g.venue).trim());
  }
}
async function loadAgencyInfo(force = false) {
  if (AGENCY_INFO.loaded && !force) return true;
  try {
    const stamp = force ? Date.now() : Math.floor(Date.now() / 300000);
    const res = await fetch(`${AGENCY_INFO.url}?v=${APP_VERSION}&t=${stamp}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`agency info http ${res.status}`);
    const data = await res.json();
    if (!data || data.schema !== 'teamlook-agency-info-v1' || !data.games || typeof data.games !== 'object') throw new Error('agency info invalid');
    LIVE_MATCHES.agency = data;
    AGENCY_INFO.games = data.games;
    AGENCY_INFO.updatedAt = data.updated_at || '';
    AGENCY_INFO.sourceDate = data.source_date || '';
    AGENCY_INFO.loaded = true;
    AGENCY_INFO.error = false;
    applyAgencyVenue();
    const r = ui.route || parseRoute();
    if (LIVE_MATCHES.loaded && ['match', 'home', 'schedule'].includes(r.name) && !ui.sheet) {
      const top = viewEl.scrollTop;
      render();
      viewEl.scrollTop = top;
    }
    return true;
  } catch (err) {
    AGENCY_INFO.error = true;
    return false;
  }
}
function upcomingDataOf(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const pi = previewInfoOf(m);
  const ag = agencyInfoOf(m);
  let hr = aggregateRecent(teamRecentGames(m, 'home'));
  let ar = aggregateRecent(teamRecentGames(m, 'away'));
  // v3.3.1 — 공개 경기 정보의 최근 5경기 기록이 더 완전하면 그쪽을 쓴다 (TEAMLOOK 자체 기록의 쿼터 점수는 보존)
  const ahr = ag && ag.form ? agencyRecentRec(ag.form.home) : null;
  const aar = ag && ag.form ? agencyRecentRec(ag.form.away) : null;
  if (ahr && (!hr || ahr.n > hr.n)) hr = { ...ahr, qFor: hr && hr.qFor && hr.qFor.some((x) => x > 0) ? hr.qFor : undefined };
  if (aar && (!ar || aar.n > ar.n)) ar = { ...aar, qFor: ar && ar.qFor && ar.qFor.some((x) => x > 0) ? ar.qFor : undefined };
  let hst = realStandingOfTeam(m.homeId);
  let ast = realStandingOfTeam(m.awayId);
  if (ag && ag.standings) {
    const ah = agencyStandingOf(ag, 'home');
    const aa = agencyStandingOf(ag, 'away');
    if (ah && !hst) hst = ah;
    if (aa && !ast) ast = aa;
  }
  const kickTs = Math.floor(new Date(m.kickoff).getTime() / 1000);
  return { h, a, pi, ag, hr, ar, hst, ast, kickTs };
}
// ─────────────────────────────────────────────────────────────────────────────
// v3.3.6 — 회원용 예정 경기 초간결 프리뷰 카드 (딱 3요소: 예상 승률 · 예상 점수 · 한 줄 요약)
//   · 데이터: 에이전시 v2 스냅샷에서 추린 공개 예상값(./data/agency_info.json → games[id].pred)만 읽는다.
//   · 회원 화면에는 답만: 엔진 내부 설명(항목 체크·번호·출처 배지)·픽·배당·등급은 내보내지 않는다.
//   · 데이터가 없는 경기는 지어내지 않고 '집계 중'으로 정직하게 표시한다.
// ─────────────────────────────────────────────────────────────────────────────
function cleanPredOf(m) {
  const ag = agencyInfoOf(m);
  const p = ag && ag.pred && typeof ag.pred === 'object' ? ag.pred : null;
  if (!p) return null;
  const win = p.win && typeof p.win === 'object' && Number.isFinite(Number(p.win.home)) && Number.isFinite(Number(p.win.away)) ? p.win : null;
  const score = p.score && typeof p.score === 'object' && Number.isFinite(Number(p.score.home)) && Number.isFinite(Number(p.score.away)) ? p.score : null;
  const summary = typeof p.summary === 'string' ? p.summary.trim() : '';
  if (!win && !score && !summary) return null;
  return { win, score, summary };
}
function scoreUnitOf(sport) {
  return sport === 'football' ? '골' : sport === 'volleyball' ? '세트' : '점';
}
// v3.3.59 — 예상 점수는 정확한 소수점 대신 구간 단어로 (농구 80점대 초/중/후 · 축구·하키 골 구간 · 배구 세트)
function previewScoreBandOf(sport, v) {
  const x = Number(v);
  if (!Number.isFinite(x)) return '-';
  if (sport === 'basketball') {
    const val = Math.max(0, x);
    const base = Math.floor(val / 10) * 10;
    const rem = val - base;
    const part = rem < 4 ? '초' : rem < 7 ? '중' : '후';
    return `${base}점대 ${part}`;
  }
  if (sport === 'volleyball') return `${Math.max(0, Math.round(x))}세트`;
  const val = Math.max(0, x);
  if (val <= 0.6) return '무득점~1골';
  if (val <= 1.4) return '1골 안팎';
  if (val <= 2.4) return '2골 안팎';
  if (val <= 3.4) return '3골 안팎';
  if (val <= 4.4) return '4골 안팎';
  return `${Math.round(val)}골 안팎`;
}
function pct1(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(1) : '-';
}
function cleanPreviewCardHtml(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const pred = cleanPredOf(m);
  const win = pred ? pred.win : null;
  const score = pred ? pred.score : null;
  const summary = pred && pred.summary ? pred.summary : '';
  const unit = scoreUnitOf(m.sport);
  const wh = win ? Number(win.home) : 0;
  const wa = win ? Number(win.away) : 0;
  const wd = win && win.draw !== null && win.draw !== undefined && Number.isFinite(Number(win.draw)) ? Number(win.draw) : null;
  const ariaWin = win
    ? `${h.short} ${pct1(wh)}%${wd != null ? ` 무 ${pct1(wd)}%` : ''} ${a.short} ${pct1(wa)}%`
    : '예상 승률 집계 중';
  return `<section class="card clean-pv" data-testid="clean-preview" data-has-pred="${pred ? '1' : '0'}">
    <div class="cpv-head"><h2>경기 예상</h2></div>
    <div class="cpv-row cpv-win" data-testid="clean-pv-win">
      <span class="cpv-label">예상 승률</span>
      ${win
        ? `<div class="cpv-win-head">
        <span class="cpv-team home">${emblem(m.homeId, 20)}<b>${esc(h.short)}</b><em data-testid="clean-pv-win-home">${pct1(wh)}%</em></span>
        ${wd != null ? `<span class="cpv-draw"><i>무</i><em data-testid="clean-pv-win-draw">${pct1(wd)}%</em></span>` : ''}
        <span class="cpv-team away"><em data-testid="clean-pv-win-away">${pct1(wa)}%</em><b>${esc(a.short)}</b>${emblem(m.awayId, 20)}</span>
      </div>
      <div class="cpv-bar" role="img" aria-label="${esc(ariaWin)}">
        <span class="cpv-bar-home" style="width:${Math.max(0, Math.min(100, wh))}%"></span>${wd != null ? `<span class="cpv-bar-draw" style="width:${Math.max(0, Math.min(100, wd))}%"></span>` : ''}<span class="cpv-bar-away" style="width:${Math.max(0, Math.min(100, wa))}%"></span>
      </div>`
        : '<div class="cpv-wait" data-testid="clean-pv-win-wait">집계 중</div>'}
    </div>
    <div class="cpv-row cpv-score" data-testid="clean-pv-score">
      <span class="cpv-label">예상 점수</span>
      ${score
        ? `<div class="cpv-score-line" data-testid="clean-pv-score-line">
        <span class="cpv-st">${esc(h.short)}</span>
        <b class="cpv-num" data-testid="clean-pv-score-home">${esc(previewScoreBandOf(m.sport, score.home))}</b>
        <span class="cpv-dash">·</span>
        <b class="cpv-num" data-testid="clean-pv-score-away">${esc(previewScoreBandOf(m.sport, score.away))}</b>
        <span class="cpv-st">${esc(a.short)}</span>
      </div>${score.total != null && Number.isFinite(Number(score.total)) ? `<div class="cpv-total" data-testid="clean-pv-score-total">총 ${esc(previewScoreBandOf(m.sport, score.total))}</div>` : ''}`
        : '<div class="cpv-wait" data-testid="clean-pv-score-wait">집계 중</div>'}
    </div>
    <div class="cpv-row cpv-sum" data-testid="clean-pv-summary">
      <span class="cpv-label">한 줄 요약</span>
      <p class="cpv-sum-text" data-testid="clean-pv-summary-text">${esc(summary || '양 팀 최근 기록이 모이면 예상 승률과 점수를 알려 드려요')}</p>
    </div>
  </section>`;
}
function upcomingH2hCardHtml(m) {
  const d = upcomingDataOf(m);
  const pi = d.pi;
  const h2 = pi && pi.h2h && typeof pi.h2h === 'object' ? pi.h2h : null;
  const ag = d.ag && d.ag.h2h && d.ag.h2h.n ? d.ag.h2h : null;
  let body = '';
  let sub = '집계 중';
  if (h2) {
    sub = '최근 맞대결 누적';
    body = `<div class="h2h-split" data-testid="upcoming-h2h-values">
        <div class="h2h-side home"><span>${esc(d.h.short)} 승</span><b>${h2.home != null ? h2.home : 0}</b></div>
        <div class="h2h-side draw"><span>무승부</span><b>${h2.draw != null ? h2.draw : 0}</b></div>
        <div class="h2h-side away"><span>${esc(d.a.short)} 승</span><b>${h2.away != null ? h2.away : 0}</b></div>
      </div>`;
  } else if (ag) {
    // v3.3.1 — 공개 경기 정보의 상대전적(최근 20경기 승무패 + 최근 5경기 스코어)
    sub = `최근 ${ag.n}경기 맞대결 누적`;
    const unit = m.sport === 'basketball' ? '점' : m.sport === 'football' ? '골' : '';
    const rows = Array.isArray(ag.rows) ? ag.rows : [];
    body = `<div class="h2h-split" data-testid="upcoming-h2h-values">
        <div class="h2h-side home"><span>${esc(d.h.short)} 승</span><b>${ag.homeW != null ? ag.homeW : 0}</b></div>
        <div class="h2h-side draw"><span>무승부</span><b>${ag.draw != null ? ag.draw : 0}</b></div>
        <div class="h2h-side away"><span>${esc(d.a.short)} 승</span><b>${ag.awayW != null ? ag.awayW : 0}</b></div>
      </div>
      ${ag.avgTotal != null ? `<p class="h2h-avg" data-testid="upcoming-h2h-avg">최근 ${ag.n}경기 평균 합산 ${fmt1(ag.avgTotal)}${unit}</p>` : ''}
      ${rows.length ? `<ul class="h2h-list h2h-recent" data-testid="upcoming-h2h-recent">${rows.map((r) => {
        const sa = Number(r.scoreA) || 0, sb = Number(r.scoreB) || 0;
        return `<li class="h2h-row"><span class="h2h-date">${esc(String(r.date || '').slice(2).replace(/-/g, '.'))}</span><span class="h2h-team l${sa > sb ? ' win' : ''}">${esc(r.teamA || '')}</span><span class="h2h-score">${esc(String(r.scoreA))} : ${esc(String(r.scoreB))}</span><span class="h2h-team r${sb > sa ? ' win' : ''}">${esc(r.teamB || '')}</span></li>`;
      }).join('')}</ul>` : ''}`;
  } else {
    body = `<p class="mi-empty" data-testid="upcoming-h2h-empty">맞대결(H2H) 데이터 수집중</p>`;
  }
  return `<section class="card" data-testid="upcoming-h2h">
    <div class="card-head"><h2>상대전적 (H2H)</h2><span class="sub">${esc(sub)}</span></div>
    ${body}
  </section>`;
}
function upcomingFormCardHtml(m) {
  const d = upcomingDataOf(m);
  const unit = m.sport === 'football' ? '골' : m.sport === 'basketball' ? '점' : '';
  const rowHtml = (rec, t) => {
    if (!rec) return `<div class="pv-form-row" data-testid="upcoming-form-${esc(t.id)}"><strong>${esc(t.short)}</strong><span class="pv-form-none">최근 경기 기록 집계 중</span></div>`;
    const recTxt = `${rec.wins}승 ${rec.draws ? `${rec.draws}무 ` : ''}${rec.losses}패`;
    return `<div class="pv-form-row" data-testid="upcoming-form-${esc(t.id)}">
      <strong>${esc(t.short)}</strong>
      <span class="pv-form-rec">최근 ${rec.n}경기 <b>${recTxt}</b></span>
      <span class="pv-form-avg">평균 <b>${fmt1(rec.avgFor)}</b>${unit} · 실점 <b>${fmt1(rec.avgAgainst)}</b>${unit}</span>
    </div>`;
  };
  const pi = d.pi;
  const pf = pi && pi.form && typeof pi.form === 'object' ? pi.form : null;
  const seq = (arr) => (Array.isArray(arr) && arr.length ? arr.map((r) => `<i class="fb ${r === 'W' ? 'w' : r === 'D' ? 'd' : 'l'}">${r === 'W' ? '승' : r === 'D' ? '무' : '패'}</i>`).join('') : '');
  const pfHtml = pf
    ? `<div class="pv-form-seq" data-testid="upcoming-form-sp-form">
        <span class="pv-form-seq-l">최근 전적</span>
        <div class="pv-form-seq-row"><b>${esc(d.h.short)}</b> ${seq(pf.home) || '<em class="pv-form-none">기록 없음</em>'}${pf.homePos != null ? `<span class="pv-form-pos">${pf.homePos}위</span>` : ''}</div>
        <div class="pv-form-seq-row"><b>${esc(d.a.short)}</b> ${seq(pf.away) || '<em class="pv-form-none">기록 없음</em>'}${pf.awayPos != null ? `<span class="pv-form-pos">${pf.awayPos}위</span>` : ''}</div>
      </div>`
    : '';
  return `<section class="card" data-testid="upcoming-form">
    <div class="card-head"><h2>최근 폼</h2><span class="sub">실제 경기 기록</span></div>
    ${pfHtml}
    ${rowHtml(d.hr, d.h)}
    ${rowHtml(d.ar, d.a)}
  </section>`;
}
function upcomingRankCardHtml(m) {
  const d = upcomingDataOf(m);
  const rowHtml = (st, t) => {
    if (!st) return `<div class="pv-rank-row" data-testid="upcoming-rank-${esc(t.id)}"><strong>${esc(t.short)}</strong><span class="pv-form-none">공식 순위표 데이터 없음</span></div>`;
    const r = st.row;
    return `<div class="pv-rank-row" data-testid="upcoming-rank-${esc(t.id)}">
      <strong>${esc(t.short)}</strong>
      <span class="pv-rank-no">${st.rank}위${st.total ? ` <em class="pv-rank-total">/ ${st.total}팀</em>` : ''}</span>
      <span class="pv-rank-rec">${r.p != null ? `${r.p}경기 ` : ''}${r.w != null ? `${r.w}승 ` : ''}${r.d != null ? `${r.d}무 ` : ''}${r.l != null ? `${r.l}패` : ''}${r.pts != null ? ` · ${r.pts}점` : ''}${m.sport === 'basketball' && r.gf != null && r.ga != null ? ` · 평균 ${fmt1(r.gf)}득점 ${fmt1(r.ga)}실점` : ''}</span>
    </div>`;
  };
  const isAg = (d.hst && d.hst.agency) || (d.ast && d.ast.agency);
  const sub = isAg ? '리그 순위표' : `공식 순위표 · ${esc((d.hst && d.hst.lg.season_label) || (d.ast && d.ast.lg.season_label) || '시즌 정보 없음')}`;
  return `<section class="card" data-testid="upcoming-rank">
    <div class="card-head"><h2>순위</h2><span class="sub">${sub}</span></div>
    ${rowHtml(d.hst, d.h)}
    ${rowHtml(d.ast, d.a)}
  </section>`;
}
// ─────────────────────────────────────────────────────────────────────────────
// v3.3.29 — 예정 경기 `경기 정보` 탭 (승인 시안 그대로 · 100% 사실 데이터 · 예측 0건)
//   카드 순서: ① 현재 순위 · 시즌 성적 ② 최근 10경기 흐름 ③ 올 시즌 맞대결
//              ④ 양 팀 핵심 기록 리더 ⑤ 경기 환경 · 결장 ⑥ 예상 라인업 ⑦ 최하단 출처 1줄
//   데이터: Worker v2.5.0 `/detail/{id}` → detail.upcomingInfo (ESPN 공개 API · KBL/WKBL/KOVO 공식 공개 · 0원)
//   없는 항목은 빈 박스 대신 1줄 정직 표기 — 예측·확률·배당·핸디·언오버·자체 평점 0건
// ─────────────────────────────────────────────────────────────────────────────
function upcomingInfoOf(m) {
  const d = detailOf(m.id);
  return d && d.upcomingInfo && typeof d.upcomingInfo === 'object' ? d.upcomingInfo : null;
}
// v3.3.34 — 화면에 데이터 출처 문구를 노출하지 않는다 (뉴스 메뉴만 예외 · 캐시에 남은 옛 문구도 방어)
function cleanSourceText(s) {
  let t = String(s == null ? '' : s);
  t = t.replace(/\s*\(무료[^)]*원문\s*기준\)/g, '');
  t = t.replace(/^\s*(?:※\s*)?(?:ESPN|KBL|WKBL|KOVO)\s*(?:공식\s*)?(?:시즌\s*시리즈|공개\s*일정)?\s*원문\s*(?:기준\s*·?\s*|에\s*)/i, (m0) => (/^\s*※/.test(m0) ? '※ ' : ''));
  t = t.replace(/\s*·\s*무료\s*요약\s*$/, '');
  return t.trim();
}
function upCardHead(iconName, title, sub) {
  return `<div class="card-head"><h2><span class="mi-head-ico">${ico(iconName, 15)}</span>${esc(title)}</h2>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</div>`;
}
function upEmptyLineCardHtml(iconName, title, line, testid) {
  return `<section class="card mi-card up-card" data-testid="${esc(testid || 'up-card-empty')}">
    ${upCardHead(iconName, title, '')}
    <p class="mi-empty" data-testid="up-empty-line">${esc(line)}</p>
  </section>`;
}
// v3.3.59 — lowerBetter(실점 등 낮을수록 좋은 지표): 적은 쪽 막대가 더 길게 반전해 비교 방향이 직관적으로 보이게
function upBarHtml(hn, an, neutral, lowerBetter) {
  const h = Math.max(0, Number(hn) || 0), a = Math.max(0, Number(an) || 0);
  const mx = Math.max(h, a, 1e-9);
  let hw, aw;
  if (lowerBetter && h !== a) {
    const ref = mx * 1.25;
    hw = Math.round(((ref - h) / ref) * 100);
    aw = Math.round(((ref - a) / ref) * 100);
  } else {
    hw = Math.round((h / mx) * 100);
    aw = Math.round((a / mx) * 100);
  }
  return `<div class="bars${lowerBetter ? ' is-lower' : ''}"${lowerBetter ? ' data-lower="1"' : ''}><span class="bar-half home"><i class="bar-fill" style="width:${hw}%"></i></span><span class="bar-half away"><i class="bar-fill" style="width:${aw}%"></i></span></div>`;
}
// 카드 1 — 현재 순위 · 시즌 성적
function upStandingsCardHtml(m, info) {
  const st = info && info.standings;
  if (!st || !Array.isArray(st.rows) || !st.rows.length) {
    return upEmptyLineCardHtml('rank', '현재 순위 · 시즌 성적', '순위표 데이터 수집중', 'up-card-standings');
  }
  const rowsHtml = st.rows.map((r) => {
    const cls = r.bar === 'neutral' ? ' is-neutral' : '';
    const lowerBetter = /실점/.test(String(r.label || ''));
    const bars = r.bar && r.bar !== 'none' ? upBarHtml(r.hn, r.an, r.bar === 'neutral', lowerBetter) : '';
    const sub = r.subH || r.subA ? `<div class="stat-sub"><span>${esc(r.subH || '')}</span><span>${esc(r.subA || '')}</span></div>` : '';
    const unit = r.unit || '';
    return `<div class="stat-row${cls}" data-testid="up-stat-row" data-label="${esc(r.label)}">
      <div class="stat-head"><span class="stat-val home">${esc(r.h || '')}${esc(unit)}</span><span class="stat-name">${esc(r.label || '')}</span><span class="stat-val away">${esc(r.a || '')}${esc(unit)}</span></div>
      ${sub}${bars}
    </div>`;
  }).join('');
  const sideOf = (s, cls) => {
    const o = s || {};
    return `<div class="rk-side${cls}"><span class="rk-pos"><b>${o.rank != null && o.rank !== '' ? esc(String(o.rank)) : '-'}</b>위</span><span class="rk-nm">${esc(o.name || '')}</span>${o.tiny ? `<span class="rk-tiny">${esc(o.tiny)}</span>` : ''}</div>`;
  };
  return `<section class="card mi-card up-card" data-testid="up-card-standings">
    ${upCardHead('rank', '현재 순위 · 시즌 성적', st.sub || '')}
    <div class="rk-top">${sideOf(st.home, '')}<span class="rk-mid">${esc(st.mid || '리그 순위')}</span>${sideOf(st.away, ' is-away')}</div>
    ${rowsHtml}
  </section>`;
}
// 카드 2 — 최근 10경기 흐름 (v3.3.36 — 실제 경기 수 N경기 동적 표기 · 승패 칩 10개 한 줄 정렬)
function upFormBlockHtml(side, f) {
  if (!f || !Array.isArray(f.events) || !f.events.length) return '';
  const ko = { W: '승', D: '무', L: '패' };
  const badges = f.events.map((e) => `<i class="fb ${esc(String(e.res || '').toLowerCase())}">${ko[e.res] || '무'}</i>`).join('');
  const rows = f.events.map((e) => {
    const dt = String(e.date || '');
    const dayTxt = dt.length >= 10 ? `${dt.slice(5, 7)}.${dt.slice(8, 10)}` : dt;
    const cls = String(e.res || '').toLowerCase();
    // v3.3.51 — 고정 4열 그리드(날짜 | 상대팀 | 홈·원정 | 점수): 홈/원정을 팀명 뒤 인라인이 아니라 고정폭 열로 분리
    return `<li data-testid="up-form-row"><span class="f5-d">${esc(dayTxt)}</span><span class="f5-op"><strong>${esc(e.opp || '')}</strong>${e.cup ? '<i class="f5-tag">컵</i>' : ''}</span><span class="f5-side" data-side="${e.side === 'home' ? 'home' : 'away'}">${e.side === 'home' ? '홈' : '원정'}</span><span class="f5-sc ${esc(cls)}">${esc(String(e.ts))}-${esc(String(e.os))}</span></li>`;
  }).join('');
  return `<div class="form-blk" data-testid="up-form-${side}">
    <div class="form-blk-head">${f.logo ? `<img src="${esc(f.logo)}" alt="" loading="lazy">` : ''}<strong>${esc(f.name || '')}</strong><span class="rec">최근 ${f.events.length}경기 <b>${esc(f.record || '')}</b></span></div>
    <div class="fb-row" style="--n:${f.events.length}" data-count="${f.events.length}">${badges}</div>
    <ul class="f5">${rows}</ul>
  </div>`;
}
function upFormCardHtml(m, info) {
  const f = info && info.form;
  const cntOf = (x) => (x && Array.isArray(x.events) ? x.events.length : 0);
  const n = Math.max(cntOf(f && f.home), cntOf(f && f.away)) || 10;
  const title = `최근 ${n}경기 흐름`;
  if (!f || (!upFormBlockHtml('home', f.home) && !upFormBlockHtml('away', f.away))) {
    return upEmptyLineCardHtml('poll', '최근 10경기 흐름', '최근 경기 결과 데이터 수집중', 'up-card-form');
  }
  return `<section class="card mi-card up-card" data-testid="up-card-form">
    ${upCardHead('poll', title, '최근 경기부터 · 공식 결과')}
    ${upFormBlockHtml('home', f.home)}${upFormBlockHtml('away', f.away)}
  </section>`;
}
// 카드 3 — 올 시즌 맞대결
function upSeriesCardHtml(m, info) {
  const s = info && info.series;
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const title = (s && s.title) || '올 시즌 맞대결';
  if (!s || s.mode === 'none' || !Array.isArray(s.events) || !s.events.length) {
    return upEmptyLineCardHtml('swap', title, (s && s.note) ? cleanSourceText(s.note).replace(/^※\s*/, '') : '맞대결 데이터 수집중', 'up-card-series');
  }
  if (s.mode === 'season') {
    const wd = ['일', '월', '화', '수', '목', '금', '토'];
    const rows = s.events.map((e) => {
      const dt = String(e.date || '');
      const dObj = dt.length >= 10 ? new Date(`${dt}T00:00:00+09:00`) : null;
      // v3.3.51 — 고정 4열 그리드(일차·날짜 | 상대팀 | 홈 | 점수/태그): `팀명 홈` 인라인을 분리해 홈 글자가 한 줄로 선다
      const dayTxt = dObj && !Number.isNaN(dObj.getTime())
        ? `${dt.slice(2, 4)}.${dt.slice(5, 7)}.${dt.slice(8, 10)}`
        : dt;
      const subTxt = dObj && !Number.isNaN(dObj.getTime())
        ? `(${wd[dObj.getDay()]}) ${e.time || ''}`.trim()
        : String(e.time || '').trim();
      const right = e.state === 'post' && e.hs != null && e.as != null
        ? `<span class="h2h-score">${esc(String(e.hs))} : ${esc(String(e.as))}</span>`
        : (e.isThis ? '<em class="ss-tag now">이 경기</em>' : '<em class="ss-tag">예정</em>');
      return `<li class="ss-row" data-testid="up-series-row"><span class="ss-when"><i class="ss-no">${esc(e.no || '')}</i><span class="ss-do">${esc(dayTxt)}</span><span class="ss-time">${esc(subTxt)}</span></span><strong class="ss-team">${esc(e.home || '')}</strong><span class="ss-side">홈</span><span class="ss-right">${right}</span></li>`;
    }).join('');
    return `<section class="card mi-card up-card" data-testid="up-card-series" data-series-mode="season">
      ${upCardHead('swap', title, s.sub || '')}
      <div class="ss-first"><span class="ss-badge">${esc(s.badge || '정규시즌')}</span><b>${esc(s.headline || '')}</b><span class="ss-txt">${esc(s.tallySub || '')}</span></div>
      <ul class="h2h-list">${rows}</ul>
      <p class="h2h-cap">${esc(cleanSourceText(s.note || ''))}</p>
    </section>`;
  }
  const t = s.tally || { home: 0, draw: 0, away: 0 };
  const rows = s.events.map((e) => {
    const dt = String(e.date || '');
    const dateTxt = dt.length >= 10 ? `${dt.slice(2, 4)}.${dt.slice(5, 7)}.${dt.slice(8, 10)}` : dt;
    const win = (e.hs != null && e.as != null) ? (e.hs > e.as ? 'home' : (e.as > e.hs ? 'away' : 'draw')) : '';
    return `<li class="h2h-row" data-testid="up-series-row"><span class="h2h-date">${esc(dateTxt)}</span><span class="h2h-team l${win === 'home' ? ' win' : ''}">${esc(e.home || '')}</span><span class="h2h-score">${esc(String(e.hs))} : ${esc(String(e.as))}</span><span class="h2h-team r${win === 'away' ? ' win' : ''}">${esc(e.away || '')}</span></li>`;
  }).join('');
  return `<section class="card mi-card up-card" data-testid="up-card-series" data-series-mode="h2h">
    ${upCardHead('swap', title, s.sub || '')}
    <div class="h2h-split">
      <div class="h2h-side home"><span>${esc(h.short || h.name || '홈')} 승</span><b>${esc(String(t.home || 0))}</b></div>
      <div class="h2h-side draw"><span>무승부</span><b>${esc(String(t.draw || 0))}</b></div>
      <div class="h2h-side away"><span>${esc(a.short || a.name || '원정')} 승</span><b>${esc(String(t.away || 0))}</b></div>
    </div>
    <ul class="h2h-list">${rows}</ul>
    <p class="h2h-cap">${esc(cleanSourceText(s.note || ''))}</p>
  </section>`;
}
// 카드 4 — 양 팀 핵심 기록 리더
function upLeadersCardHtml(m, info) {
  const L = info && info.leaders;
  if (!L || !L.home || !Array.isArray(L.home.rows) || !L.home.rows.length || !L.away || !Array.isArray(L.away.rows)) {
    return upEmptyLineCardHtml('crown', '양 팀 핵심 기록 리더', '공식 시즌 리더 데이터 수집중', 'up-card-leaders');
  }
  const rows = L.home.rows.map((h, i) => {
    const a = L.away.rows[i] || {};
    const sub = h.sub || a.sub ? `<div class="ldr-sub"><span>${esc(h.sub || '')}</span><span>${esc(a.sub || '')}</span></div>` : '';
    return `<div class="ldr-row" data-testid="up-leader-row" data-label="${esc(h.label || '')}">
      <div class="ldr-head"><span class="ldr-val home">${esc(h.val || '')}</span><span class="ldr-cat">${esc(h.label || '')}</span><span class="ldr-val away">${esc(a.val || '')}</span></div>
      <div class="ldr-names"><span>${esc(h.player || '')}</span><span>${esc(a.player || '')}</span></div>
      ${sub}${upBarHtml(h.num, a.num, false)}
    </div>`;
  }).join('');
  return `<section class="card mi-card up-card" data-testid="up-card-leaders">
    ${upCardHead('crown', '양 팀 핵심 기록 리더', '시즌 기록 1위')}
    ${rows}
  </section>`;
}
// 카드 5 — 경기 환경 · 결장 (승인 시안: 구장 · 중계/날씨 캡션 · 부상자/결장 2열)
function upEnvInjRowHtml(x) {
  const cls = x.cls === 'susp' ? 'out' : (x.cls || (x.status === '결장' ? 'out' : 'doubt'));
  const meta = [x.pos || '', x.no ? `#${x.no}` : ''].filter(Boolean).join(' · ');
  return `<li class="inj-row" data-testid="up-inj-row"><div class="inj-top"><span class="inj-tag ${esc(cls)}">${esc(x.status || '결장')}</span><strong>${esc(x.name || '')}</strong></div>${meta ? `<span class="inj-meta">${esc(meta)}</span>` : ''}</li>`;
}
function upcomingEnvCardHtml(m, info) {
  const e = info && info.env;
  if (!e) return matchInfoEnvCardHtml(m);
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const logos = (info && info.logos) || {};
  const venue = e.venue ? koVenue(String(e.venue)) : '';
  const region = koStateName(String(e.state || '')) || koCountryName(String(e.country || ''));
  const venueSub = [e.homeShort || h.short || '', region].filter(Boolean).join(' · ');
  const sportTxt = SPORT_NAME[m.sport] || '';
  // v3.3.56 — Worker v2.7.7 야외 경기 Open-Meteo 예보(e.weather)를 그대로 표시 · 비었을 때만 수집중 폴백
  const wxTxt = typeof e.weather === 'string' ? e.weather.trim() : '';
  const weatherTxt = e.indoor ? `실내 경기장${sportTxt ? ` (${sportTxt})` : ''}` : (wxTxt || '데이터 수집중 (실외)');
  const bcasts = Array.isArray(e.broadcasts) ? e.broadcasts.filter(Boolean) : [];
  const bcLine = bcasts.length ? `<b>중계</b> ${esc(bcasts.join('·'))}${e.broadcastRegion ? ` (${esc(String(e.broadcastRegion))})` : ''} · ` : '';
  const inj = e.injuries || { home: [], away: [] };
  const nH = Array.isArray(inj.home) ? inj.home.length : 0;
  const nA = Array.isArray(inj.away) ? inj.away.length : 0;
  const total = nH + nA;
  const col = (side, team, list, logo) => `<div class="inj-col is-${side}" data-testid="up-inj-col-${side}">
      <div class="inj-colhead">${logo ? `<img src="${esc(logo)}" alt="" loading="lazy">` : ''}<strong>${esc(team.short || team.name || '')}</strong><em>${list.length}명</em></div>
      ${list.length ? `<ul>${list.map(upEnvInjRowHtml).join('')}</ul>` : `<p class="mi-env-none up-inj-none" data-testid="up-inj-none-${side}">확인된 결장자 없음</p>`}
    </div>`;
  const injInner = total
    ? `<div class="inj-grid" data-testid="up-injuries-list">${col('home', h, inj.home || [], logos.home || '')}${col('away', a, inj.away || [], logos.away || '')}</div>`
    : `<p class="mi-empty" data-testid="up-injuries-empty">${esc(e.injNote ? cleanSourceText(e.injNote) : '공식 부상자 데이터 수집중')}</p>`;
  const sub = total ? `공식 명단 ${total}명` : '';
  return `<section class="card mi-card up-card" data-testid="up-card-env">
    ${upCardHead('flag', '경기 환경 · 결장', sub)}
    <div class="env-venue">
      <div class="env-k"><span class="mi-ico">${ico('flag', 13)}</span><span>경기장</span></div>
      ${venue ? `<p class="env-v" data-testid="up-venue"><strong>${esc(venue)}</strong>${venueSub ? `<span>${esc(venueSub)}</span>` : ''}</p>` : '<p class="mi-empty" data-testid="up-venue-empty">경기장 데이터 수집중</p>'}
    </div>
    <p class="env-cap" data-testid="up-env-cap">${bcLine}<b>날씨</b> ${esc(weatherTxt)}</p>
    <div class="env-inj">
      <div class="env-inj-head"><div class="env-k"><span class="mi-ico">${ico('medkit', 13)}</span><span>부상자 · 결장</span></div>${total ? '<span class="sub">공식 명단</span>' : ''}</div>
      ${injInner}
    </div>
  </section>`;
}
// 카드 6 — 예상 라인업 규칙 안내 (결장/징계 자동 반영 · 확정 라인업은 데이터 확인 시)
function upLineupHasPlayers(m) {
  const d = detailOf(m.id);
  if (!d || !d.players) return false;
  for (const side of ['home', 'away']) {
    const ps = d.players[side];
    if (ps && ((Array.isArray(ps.starters) && ps.starters.length) || (Array.isArray(ps.bench) && ps.bench.length))) return true;
  }
  return false;
}
function upLineupSubOf(m, info) {
  // v3.3.59 — 미정 안내는 아래 빈 안내 1곳에서만(헤더 sub 중복 제거)
  if (!upLineupHasPlayers(m)) return '라인업 준비 중';
  if (m.sport === 'football') return '직전 공식 경기 선발 11명 · A안';
  if (m.sport === 'hockey') return '확정 라인업 확인 전 · 직전 경기 선발 6명';
  if (m.sport === 'volleyball') return '확정 라인업 확인 전 · 직전 경기 스타팅 6명';
  return '확정 라인업 확인 전 · 직전 경기 선발 5명';
}
function upcomingLineupRuleHtml(m, info) {
  if (!upLineupHasPlayers(m)) return '';
  const n = m.sport === 'football' ? 11 : (m.sport === 'hockey' || m.sport === 'volleyball' ? 6 : 5);
  if (m.sport === 'volleyball') return `<div class="lu-rule" data-testid="lineup-rule"><span class="mi-ico">${ico('info', 14)}</span><div><b>직전 공식 경기 스타팅 · 출전 세트 기록</b><span class="lu-txt">직전 공식 경기 스타팅 ${n}명을 그대로 A안으로 배치 · 확정 라인업은 데이터 확인 시 공개</span></div></div>`;
  return `<div class="lu-rule" data-testid="lineup-rule"><span class="mi-ico">${ico('info', 14)}</span><div><b>직전 공식 경기 선발 · 결장/징계 자동 반영</b><span class="lu-txt">직전 공식 경기 선발 ${n}명을 그대로 A안으로 배치 · 결장·징계가 확정되면 교체 1순위로 자동 대체 · 확정 라인업은 데이터 확인 시 공개</span></div></div>`;
}
// ⑦ 최하단 안내 1줄 (v3.3.34 — 데이터 출처 문구 제거 · v3.3.35 — 자동 갱신 주기 안내 추가)
const UP_FOOT_TEXT = '1시간마다 자동 갱신 · 예측·배당 미포함';
function upSourceFootHtml(m, info) {
  return `<footer class="src-foot" data-testid="up-source-foot">${UP_FOOT_TEXT}</footer>`;
}
// v3.3.0 — 예정 경기 '경기 정보' 탭: 10항목 프리뷰 + H2H · 최근 폼 · 순위 · 경기장 · 날씨 · 부상자 · 예상 라인업
function upcomingPreviewPanelHtml(m) {
  if (m.real) {
    requestMatchDetail(m);
    const info = upcomingInfoOf(m);
    if (info) {
      // v3.3.29 — 승인 시안 그대로: 사실 카드 6장 + 출처 1줄 (스페셜 빈 카드 숨김 · 예측/확률 카드 없음)
      return `${upStandingsCardHtml(m, info)}
        ${upFormCardHtml(m, info)}
        ${upSeriesCardHtml(m, info)}
        ${upLeadersCardHtml(m, info)}
        ${upcomingEnvCardHtml(m, info)}
        ${matchInfoLineupCardHtml(m)}
        ${upSourceFootHtml(m, info)}`;
    }
    const loading = detailStateOf(m.id) === 'idle';
    if (loading) {
      return `${upEmptyLineCardHtml('info', '경기 정보', '경기 정보를 불러오는 중…', 'up-card-loading')}
        ${matchInfoEnvCardHtml(m)}
        ${matchInfoLineupCardHtml(m)}`;
    }
    // 폴백: 상세에 upcomingInfo 가 없을 때만 기존 사실 카드(맞대결·최근 폼·순위·환경·라인업)로 최소 표시
    if (m.sport === 'basketball') ensurePreviewDetails(m);
    return `${upcomingH2hCardHtml(m)}
      ${upcomingFormCardHtml(m)}
      ${upcomingRankCardHtml(m)}
      ${matchInfoEnvCardHtml(m)}
      ${matchInfoLineupCardHtml(m)}
      ${upSourceFootHtml(m, null)}`;
  }
  // 데모 데이터(실데이터 로드 실패 시에만): 기존 분석 카드 유지 (승부 예상 · 응원톡 없음)
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const pv = m.preview;
  return `${analysisAiCardHtml(m, null)}
    ${analysisCompareCardHtml(m, null)}
    <section class="card ai-preview" data-testid="preview-ai">
      <div class="ai-head"><span class="ai-badge">AI 프리뷰</span><span class="sub">기록·흐름 요약 3줄</span></div>
      <ul class="ai-lines">${pv.ai.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
    </section>
    <section class="card" data-testid="preview-form">
      <div class="card-head"><h2>최근 5경기 승패 흐름</h2><span class="sub">최근 경기부터</span></div>
      ${formRow(h, pv.form.home, pv.avg.home)}
      ${formRow(a, pv.form.away, pv.avg.away)}
    </section>
    <section class="card" data-testid="preview-h2h">
      <div class="card-head"><h2>최근 맞대결 전적</h2><span class="sub">최근 5경기</span></div>
      <ul class="h2h-list">${pv.h2h
        .map(([date, hid, aid, hs, as]) => `<li class="h2h-row"><span class="h2h-date">${esc(String(date).slice(2).replace(/-/g, '.'))}</span><span class="h2h-team l ${hs > as ? 'win' : ''}">${esc(TEAMS[hid].short)}</span><span class="h2h-score">${hs} : ${as}</span><span class="h2h-team r ${as > hs ? 'win' : ''}">${esc(TEAMS[aid].short)}</span></li>`)
        .join('')}</ul>
    </section>
    ${matchInfoEnvCardHtml(m)}
    ${matchInfoSpecialCardHtml(m)}
    ${matchInfoLineupCardHtml(m)}`;
}

// v3.0.8 — 예정 경기방: 분석 / 승부 예상 / 라인업 / 응원톡 4탭
function previewAnalysisPanelHtml(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const pv = m.preview;
  // v3.2.0 — 실데이터 예정 경기: 두 소스에서 이미 쌓인 실제 기록만 엮어 단일 'AI 경기 프리뷰' 카드로 요약
  if (m.real) {
    if (m.sport === 'basketball') ensurePreviewDetails(m);
    return realPreviewCardHtml(m);
  }
  return `${analysisAiCardHtml(m, null)}
    ${analysisCompareCardHtml(m, null)}

    <section class="card ai-preview" data-testid="preview-ai">
      <div class="ai-head"><span class="ai-badge">AI 프리뷰</span><span class="sub">기록·흐름 요약 3줄</span></div>
      <ul class="ai-lines">${pv.ai.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
    </section>

    <section class="card" data-testid="preview-form">
      <div class="card-head"><h2>최근 5경기 승패 흐름</h2><span class="sub">최근 경기부터</span></div>
      ${formRow(h, pv.form.home, pv.avg.home)}
      ${formRow(a, pv.form.away, pv.avg.away)}
      <div class="form-legend"><span><i class="fb w">승</i>승리</span><span><i class="fb d">무</i>무승부</span><span><i class="fb l">패</i>패배</span></div>
    </section>

    <section class="card" data-testid="preview-h2h">
      <div class="card-head"><h2>최근 맞대결 전적</h2><span class="sub">최근 5경기</span></div>
      <ul class="h2h-list">${pv.h2h
        .map(([date, hid, aid, hs, as]) => `<li class="h2h-row">
          <span class="h2h-date">${esc(String(date).slice(2).replace(/-/g, '.'))}</span>
          <span class="h2h-team l ${hs > as ? 'win' : ''}">${esc(TEAMS[hid].short)}</span>
          <span class="h2h-score">${hs} : ${as}</span>
          <span class="h2h-team r ${as > hs ? 'win' : ''}">${esc(TEAMS[aid].short)}</span>
        </li>`)
        .join('')}</ul>
    </section>

    <section class="card" data-testid="preview-injuries">
      <div class="card-head"><h2>부상 · 결장 · 출장정지</h2><span class="sub">최신 소식</span></div>
      <ul class="injury-list">${pv.injuries
        .map(
          ([tid, name, status, reason, source, date]) => `<li class="injury-row">
          <div class="inj-top"><span class="inj-tag ${injuryClass(status)}">${esc(status)}</span><strong>${esc(name)}</strong><span class="inj-team">${esc(TEAMS[tid].short)}</span></div>
          <p class="inj-reason">${esc(reason)}</p>
        </li>`
        )
        .join('')}</ul>
    </section>`;
}

function previewChatPanelHtml(m) {
  const chatCount = previewChatItems(m).length;
  return `${voteCardHtml(m)}
    <section class="card chat-card" data-testid="preview-chat">
      <div class="card-head"><h2>사전 응원톡</h2><span class="sub" data-chat-count>${chatCount}개 메시지</span></div>
      <div class="chat-list" id="chatList" data-testid="chat-list">${chatListHtml(m)}</div>
    </section>`;
}

function renderPreview(m) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const on = bellSubbed(m.id);
  // v3.3.25 — 예정 경기방 2탭: 경기 정보 / 프리뷰(준비 중 · 내용 비움) — 옛 `라인업` 탭 자리 · tab=lineup 은 경기 정보(analysis)로 폴백
  const tab = ['analysis', 'preview'].includes(ui.upTab[m.id]) ? ui.upTab[m.id] : 'analysis';
  const tabs = [
    { id: 'analysis', label: '경기 정보' },
    { id: 'preview', label: '프리뷰' },
  ];
  const panel = tab === 'preview' ? matchPreviewPlaceholderHtml(m) : upcomingPreviewPanelHtml(m);
  return `
    <section class="match-hero mh-upcoming is-${esc(m.sport)}" data-sport="${esc(m.sport)}" data-testid="preview-head">
      <div class="match-hero-top"><span class="match-hero-eyebrow">${leagueLabelHtml(m)}</span><span class="mh-pill">예정</span></div>
      <div class="match-hero-teams">
        <div class="match-hero-team">${emblem(m.homeId, 52)}<strong>${esc(h.short)}</strong><span>홈</span></div>
        <div class="match-hero-center"><span class="mh-vs">VS</span><time class="mh-time">${fmtTime(m.kickoff)}</time></div>
        <div class="match-hero-team">${emblem(m.awayId, 52)}<strong>${esc(a.short)}</strong><span>원정</span></div>
      </div>
      <p class="match-hero-sub">${esc(slideAccent(m))}</p>
      <div class="match-hero-meta"><span>${ico('calendar', 14)} ${fmtDate(m.kickoff)} ${fmtTime(m.kickoff)}</span>${m.venue ? `<span>${ico('flag', 14)} ${esc(m.venue)}</span>` : ''}</div>
      <div class="match-hero-actions">
        <span class="mh-count" data-testid="countdown">${countdownText(m.kickoff)}</span>
        <button class="mh-bell ${on ? 'on' : ''}" type="button" data-act="toggle-bell" data-match="${m.id}" aria-pressed="${on}" data-testid="preview-bell">${ico(on ? 'bellFill' : 'bell', 15)} ${on ? '알림 켜짐 · 끄기' : '이 경기 알림 받기'}</button>
      </div>
      ${m.focusPlayer ? `<div class="mh-focus"><span class="fp-label">한국인 선수</span><strong>${esc(m.focusPlayer.name)}</strong><span>${esc(m.focusPlayer.note)}</span></div>` : ''}
    </section>

    <div class="room-tabs room-tabs-v3 room-tabs-2 up-tabs" role="tablist" aria-label="예정 경기방 메뉴">
      ${tabs
        .map((t) => `<button class="rtab ${tab === t.id ? 'active' : ''}" type="button" role="tab" aria-selected="${tab === t.id}" data-act="up-tab" data-tab="${t.id}" data-match="${m.id}" data-testid="up-tab-${t.id}">${t.label}</button>`)
        .join('')}
    </div>
    <div class="room-panels room-panels-v3" data-tab="${tab}">${panel}</div>
  `;
}

// -----------------------------------------------------------------------------
// 14. 경기 상세 — LIVE 경기방
// -----------------------------------------------------------------------------
function footballStatsAt(points, minute) {
  if (!points || !points.length) return null;
  const first = points[0];
  if (minute <= first.minute) return JSON.parse(JSON.stringify(first));
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (minute >= a.minute && minute <= b.minute) {
      const t = (minute - a.minute) / (b.minute - a.minute || 1);
      const lerp = (x, y) => Math.round(x + (y - x) * t);
      const homes = lerp(a.possession.home, b.possession.home);
      return {
        possession: { home: homes, away: 100 - homes },
        shots: { home: lerp(a.shots.home, b.shots.home), away: lerp(a.shots.away, b.shots.away) },
        shotsOnGoal: { home: lerp(a.shotsOnGoal.home, b.shotsOnGoal.home), away: lerp(a.shotsOnGoal.away, b.shotsOnGoal.away) },
        corners: { home: lerp(a.corners.home, b.corners.home), away: lerp(a.corners.away, b.corners.away) },
        fouls: { home: lerp(a.fouls.home, b.fouls.home), away: lerp(a.fouls.away, b.fouls.away) },
      };
    }
  }
  return JSON.parse(JSON.stringify(points[points.length - 1]));
}

function cardCounts(events) {
  let homeY = 0;
  let awayY = 0;
  let homeR = 0;
  let awayR = 0;
  for (const ev of events) {
    if (ev.type !== EVENT.CARD) continue;
    if (ev.detail === 'yellow') {
      if (ev.side === 'home') homeY += 1;
      else awayY += 1;
    } else if (ev.detail === 'second_yellow') {
      if (ev.side === 'home') {
        homeY += 1;
        homeR += 1;
      } else {
        awayY += 1;
        awayR += 1;
      }
    } else if (ev.detail === 'red') {
      if (ev.side === 'home') homeR += 1;
      else awayR += 1;
    }
  }
  return { homeY, awayY, homeR, awayR };
}

// v3.1.6 — 농구 상세(팀 스탯·선수 박스스코어·MVP) → 양팀 비교 바 행
//   · 야투 = 2점+3점 합산(FG) 성공률 % · 3점슛·자유투 = 성공/시도 · 턴오버는 적을수록 좋은 기록(중립 막대)
function detailTeamStatsRows(d) {
  if (!d || !d.team_stats || !d.team_stats.home || !d.team_stats.away) return [];
  const hs = d.team_stats.home;
  const as = d.team_stats.away;
  // v3.3.26 — NHL 하키(ESPN): 유효슈팅 · 파워플레이 · 페이스오프 · 히트 · 블로킹 · 페널티 시간 · 턴오버
  if (d.sport === 'hockey') {
    const rows = hockeySpecialStatRows(d.team_stats);
    const num = (v) => Number(v) || 0;
    if (hs.giveaways !== undefined || as.giveaways !== undefined) rows.push({ name: '턴오버', home: num(hs.giveaways), away: num(as.giveaways), neutral: true });
    return rows;
  }
  // v3.3.4 — 배구(KOVO 공식): 공격 · 블로킹 · 서브 · 디그 · 세트 · 리시브 · 범실
  if (d.sport === 'volleyball' || (hs.attack && as.attack)) {
    const atkH = hs.attack || { made: 0, att: 0, pct: 0 };
    const atkA = as.attack || { made: 0, att: 0, pct: 0 };
    const num = (v) => Number(v) || 0;
    return [
      { name: '공격 성공률', home: num(atkH.pct), away: num(atkA.pct), unit: '%', homeLabel: `${num(atkH.pct)}% (${num(atkH.made)}/${num(atkH.att)})`, awayLabel: `${num(atkA.pct)}% (${num(atkA.made)}/${num(atkA.att)})` },
      { name: '득점', home: num(hs.points), away: num(as.points) },
      { name: '블로킹', home: num(hs.block), away: num(as.block) },
      { name: '서브 성공', home: num(hs.serve), away: num(as.serve) },
      { name: '디그', home: num(hs.dig), away: num(as.dig) },
      { name: '세트', home: num(hs.set), away: num(as.set) },
      { name: '리시브', home: num(hs.receive), away: num(as.receive) },
      { name: '범실', home: num(hs.errors), away: num(as.errors), neutral: true },
    ];
  }
  const pair = (o) => (o && typeof o === 'object' ? o : { made: 0, att: 0, pct: 0 });
  const rows = [];
  if (hs.fg && as.fg) {
    rows.push({ name: '야투', home: hs.fg.pct, away: as.fg.pct, unit: '%', homeLabel: `${hs.fg.pct}% (${hs.fg.made}/${hs.fg.att})`, awayLabel: `${as.fg.pct}% (${as.fg.made}/${as.fg.att})` });
  }
  // v3.3.59 — 3점슛·자유투 막대 길이는 성공 개수가 아니라 성공률(made/att) 기준 · 표시는 13/17 (76%) 형식
  const shotPct = (p) => {
    const made = Number(p && p.made) || 0;
    const att = Number(p && p.att) || 0;
    return att > 0 ? Math.round((made / att) * 100) : 0;
  };
  const shotLabel = (p) => `${Number(p && p.made) || 0}/${Number(p && p.att) || 0} (${shotPct(p)}%)`;
  if (hs.tp && as.tp) {
    rows.push({ name: '3점슛', home: shotPct(hs.tp), away: shotPct(as.tp), unit: '%', homeLabel: shotLabel(hs.tp), awayLabel: shotLabel(as.tp) });
  }
  if (hs.ft && as.ft) {
    rows.push({ name: '자유투', home: shotPct(hs.ft), away: shotPct(as.ft), unit: '%', homeLabel: shotLabel(hs.ft), awayLabel: shotLabel(as.ft) });
  }
  rows.push({ name: '리바운드', home: Number(hs.rebounds) || 0, away: Number(as.rebounds) || 0 });
  rows.push({ name: '어시스트', home: Number(hs.assists) || 0, away: Number(as.assists) || 0 });
  rows.push({ name: '스틸', home: Number(hs.steals) || 0, away: Number(as.steals) || 0 });
  rows.push({ name: '블록', home: Number(hs.blocks) || 0, away: Number(as.blocks) || 0 });
  rows.push({ name: '턴오버', home: Number(hs.turnovers) || 0, away: Number(as.turnovers) || 0, neutral: true });
  return rows;
}

// 상세가 없거나 아직 빌러오는 중일 때의 한 줄 안내
function realDetailNoteHtml(m, testid) {
  // v3.3.4 — 상세(팀·선수 기록)는 농구 + 배구(KOVO 공식) 제공
  // v3.3.27 — 축구(ESPN)도 상세에 팀 기록·선수 기록·득점/카드 원문이 있어 결과 탭을 상세로 채운다 → 로딩 안내도 축구 포함
  if (!m || (m.sport !== 'basketball' && m.sport !== 'volleyball' && m.sport !== 'hockey' && m.sport !== 'football')) return `<div class="empty-card real-no-stats" data-testid="${esc(testid)}">상세 기록이 없는 경기예요.</div>`;
  const st = detailStateOf(m.id);
  if (st === 'idle') return `<div class="empty-card real-no-stats" data-testid="${esc(testid)}-loading">경기 기록을 불러오는 중…</div>`;
  return `<div class="empty-card real-no-stats" data-testid="${esc(testid)}">상세 기록이 없는 경기예요.</div>`;
}

// v3.2.0 — 경기 첫 기록(첫 득점 · 첫 3점 · 첫 자유투) — 실제 incidents 기록이 있을 때만 표시(없으면 카드 숨김)
function firstsRowHtml(m, kind, label, entry) {
  if (!entry) return '';
  const teamId = entry.side === 'home' ? m.homeId : m.awayId;
  const team = TEAMS[teamId] || { short: entry.teamShort || entry.teamName || '', name: entry.teamName || '' };
  const cls = kind === 'first3pt' ? ' three' : kind === 'firstFt' ? ' ft' : '';
  const pts = entry.points === 3 ? '3점' : entry.points === 1 ? '자유투' : '2점';
  // v3.3.7 — 쿼터 표기도 한글로 (Q1 → 1쿼터 · OT1 → 연장1)
  const timeTxt = `${scoringPeriodKo(entry.period || 'Q')}${entry.remaining ? ` ${entry.remaining} 남음` : ''}`;
  const playerHtml = entry.player ? `<span class="firsts-player">${esc(entry.player)} · ${pts}</span>` : `<span class="firsts-player">${pts}</span>`;
  return `<li class="firsts-row${cls}" data-kind="${esc(kind)}" data-side="${esc(entry.side || '')}" data-testid="firsts-${esc(kind)}">
    <span class="firsts-emblem">${emblem(teamId, 26)}</span>
    <span class="firsts-body">
      <span class="firsts-lbl">${esc(label)}</span>
      <strong class="firsts-team">${esc(team.name || team.short)}</strong>
      ${playerHtml}
    </span>
    <span class="firsts-meta"><b class="firsts-time">${esc(timeTxt)}</b><em class="firsts-score">${esc(entry.score || '')}</em></span>
  </li>`;
}
// v3.3.25 — 경기 첫 기록 행 목록 (농구 · detail.firsts 원문) — 스페셜 카드 / 결과 탭 카드 공용
function firstsListHtml(m) {
  if (!m || !m.real || m.sport !== 'basketball') return '';
  const d = detailOf(m.id);
  const f = d && d.firsts;
  if (!f || !f.firstScore) return '';
  const rows = [
    firstsRowHtml(m, 'firstScore', '첫 득점', f.firstScore),
    firstsRowHtml(m, 'first3pt', '첫 3점', f.first3pt),
    firstsRowHtml(m, 'firstFt', '첫 자유투', f.firstFt),
  ].join('');
  return rows ? `<ul class="firsts-list" data-testid="firsts-list">${rows}</ul>` : '';
}
function detailFirstsCardHtml(m) {
  const list = firstsListHtml(m);
  if (!list) return '';
  return `<section class="card firsts-card" data-testid="detail-firsts">
    <div class="card-head"><h2>경기 첫 기록</h2><span class="sub">첫 득점 · 첫 3점 · 첫 자유투</span></div>
    ${list}
  </section>`;
}
// ─────────────────────────────────────────────────────────────────────────────
// v3.3.7 — 경기별 문자 중계 카드 (실제 scoringLog 데이터 · 100% 한글 표기)
//   · 데이터: detail.scoringLog = [{ p: 쿼터, r: 남은 초, h: 홈(1)/원정(0), hs, as, n: 선수, c: 득점(1·2·3) }] (시간순)
//   · 표기: Q1→1쿼터 / OT1→연장1 / 9:24 남음 / 2점 · 3점 · 자유투 / 팀명 한글(teamKo)
//   · 진행 중 `중계` 탭 맨 위 '실시간 문자 중계' — 최신순, 기본 최신 8건 + '전체 N건 보기 ▾' 토글
//   · 종료 `결과` 탭 '경기 첫 기록' 아래 '문자 중계 (N건)' — 기본 접힘('문자 중계 N건 보기 ▾' / '접기 ▴')
//   · scoringLog 없는 경기: 진행 중엔 '공식 문자 중계 데이터 없음', 종료엔 카드 숨김 (가짜 문구 금지)
// ─────────────────────────────────────────────────────────────────────────────
function scoringPeriodKo(p) {
  const raw = String(p == null ? '' : p).trim();
  if (!raw) return '1쿼터';
  const u = raw.replace(/\s+/g, '').toUpperCase();
  let m = u.match(/^(?:Q|쿼터)(\d+)$/);
  if (m) return `${Number(m[1])}쿼터`;
  if (u === 'Q' || u === '쿼터') return '쿼터';
  m = u.match(/^(?:OT|연장)(\d*)$/);
  if (m) return `연장${Number(m[1]) || 1}`;
  m = u.match(/^(\d+)Q$/);
  if (m) return `${Number(m[1])}쿼터`;
  return /[가-힣]/.test(raw) ? raw : '쿼터';
}
function scoringTimeKo(r, sport) {
  if (r === null || r === undefined || r === '') return '';
  const n = Number(r);
  if (!Number.isFinite(n)) return '';
  const sec = Math.max(0, Math.round(n));
  const mmss = `${Math.floor(sec / 60)}:${pad2(sec % 60)}`;
  // v3.3.27 — 하키(NHL) ESPN 원문 시계는 피리어드 경과 시간(0:23 → 19:17…) — '남음' 표기를 붙이지 않는다
  if (sport === 'hockey') return sec > 0 ? mmss : '';
  return `${mmss} 남음`;
}
function scoringPointsInfo(c) {
  const n = Number(c) || 0;
  if (n === 3) return { cls: 'is-three', label: '3점' };
  if (n === 1) return { cls: 'is-ft', label: '자유투' };
  if (n === 2) return { cls: 'is-two', label: '2점' };
  return n > 0 ? { cls: 'is-two', label: `${n}점` } : null;
}
// 다크 카드(#16202F)에서도 팀 컬러가 읽히도록 흰색을 섞은 밝은 팀 컬러를 함께 만든다
function scoringTintLite(hex) {
  const h = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return '#8AB0F0';
  const mix = (i) => Math.round(parseInt(h.slice(i, i + 2), 16) + (255 - parseInt(h.slice(i, i + 2), 16)) * 0.55);
  return `#${[0, 2, 4].map((i) => mix(i).toString(16).padStart(2, '0')).join('')}`;
}
function scoringTeamOf(m, d, side) {
  const id = side === 'home' ? m.homeId : m.awayId;
  const t = TEAMS[id];
  const dt = d && d[side] ? d[side] : null;
  let name = t ? t.name || '' : (dt && dt.name) || '';
  let short = t ? t.short || name : (dt && (dt.short || dt.name)) || name;
  // 팀명은 반드시 한글 — 사전(teamKo)에 있으면 한글명으로 바꾼다
  if (!/[가-힣]/.test(name + short)) {
    const raw = (t && t.nameRaw) || name || short;
    const ko = raw ? teamKo(raw, m.leagueId) : null;
    if (ko) {
      name = ko.name;
      short = ko.short || ko.name;
    }
  }
  return { id, name: name || short, short: short || name, color: (t && t.color) || (side === 'home' ? '#1B3B6F' : '#C8102E') };
}
function scoringLogRowHtml(m, d, r, idx) {
  const isHome = !!Number(r.h);
  const side = isHome ? 'home' : 'away';
  const team = scoringTeamOf(m, d, side);
  const period = scoringPeriodKo(r.p);
  const time = scoringTimeKo(r.r, m.sport);
  // v3.3.26 — 하키 scoringLog 는 골(c=1) → '골' 배지 (농구의 1점=자유투와 구분)
  const badge = m.sport === 'hockey' ? (Number(r.c) ? { cls: 'is-two', label: r.pp ? '파워플레이 골' : '골' } : null) : scoringPointsInfo(r.c);
  const hs = Number(r.hs);
  const as = Number(r.as);
  const hsTxt = Number.isFinite(hs) ? String(hs) : '-';
  const asTxt = Number.isFinite(as) ? String(as) : '-';
  const name = String(r.n == null ? '' : r.n).trim();
  const whoName = name || team.short;
  const tcLite = scoringTintLite(team.color);
  return `<li class="slog-row side-${side}${badge ? ` ${badge.cls}` : ''}" data-side="${side}" data-c="${Number(r.c) || 0}" data-period="${esc(period)}" data-testid="scoring-row" data-idx="${idx}" style="--tc:${esc(team.color)};--tc-lite:${esc(tcLite)}">
    <span class="slog-emblem">${emblem(team.id, 24)}</span>
    <span class="slog-main">
      <span class="slog-meta"><b class="slog-period">${esc(period)}</b>${time ? `<span class="slog-time">${esc(time)}</span>` : ''}</span>
      <span class="slog-who"><strong class="slog-name">${esc(whoName)}</strong><em class="slog-team">${esc(team.short)}</em></span>
    </span>
    <span class="slog-side">
      ${badge ? `<b class="slog-badge ${badge.cls}">${esc(badge.label)}</b>` : ''}
      <span class="slog-score"><b class="${isHome ? 'mine' : 'other'}">${esc(hsTxt)}</b><i>:</i><b class="${isHome ? 'other' : 'mine'}">${esc(asTxt)}</b></span>
    </span>
  </li>`;
}
// v3.3.8 — 해외 5대 축구 한글 문자 중계 행 (scoringLog: [{ t, k, x, s, hs, as }])
//   · 배지: 득점(골드 강조) · 경고(옐로) · 퇴장(레드) · 교체/기타(중립) — 영문 원문 없이 한글 한 줄만 표시
const FB_LOG_KIND_LABEL = {
  goal: '득점', og: '자책골', pen: '페널티킥', yellow: '경고', red: '퇴장', sub: '교체',
  corner: '코너킥', foul: '파울', free: '프리킥', offside: '오프사이드', hand: '핸드볼',
  save: '유효슈팅', miss: '슈팅 빗나감', block: '슈팅 막힘', wood: '골대 강타',
  half: '하프타임', start: '경기 시작', end: '경기 종료', delay: '경기 중단', resume: '경기 재개',
  var: '비디오 판독', info: '안내',
};
function fbLogKindClass(k) {
  if (k === 'goal' || k === 'og' || k === 'pen') return 'is-goal';
  if (k === 'yellow') return 'is-yellow';
  if (k === 'red') return 'is-red';
  return 'is-neutral';
}
function footballLogRowHtml(m, d, r, idx) {
  const kind = String(r.k || 'info');
  const side = r.s === 'home' || r.s === 'away' ? r.s : '';
  const team = side ? scoringTeamOf(m, d, side) : null;
  const tc = team ? team.color : '#6B7A90';
  const tcLite = scoringTintLite(tc);
  const label = FB_LOG_KIND_LABEL[kind] || '소식';
  const time = String(r.t == null ? '' : r.t).trim();
  const text = String(r.x == null ? '' : r.x).trim();
  const hasScore = typeof r.hs === 'number' && typeof r.as === 'number' && Number.isFinite(r.hs) && Number.isFinite(r.as);
  const scoreHtml = hasScore
    ? `<span class="slog-score flog-score"><b>${esc(String(r.hs))}</b><i>:</i><b>${esc(String(r.as))}</b></span>`
    : '';
  const emblemHtml = team ? emblem(team.id, 24) : `<span class="flog-dot" aria-hidden="true"></span>`;
  return `<li class="slog-row flog-row ${fbLogKindClass(kind)}${side ? ` side-${side}` : ''}" data-side="${side}" data-kind="${esc(kind)}" data-testid="scoring-row" data-idx="${idx}" style="--tc:${esc(tc)};--tc-lite:${esc(tcLite)}">
    <span class="slog-emblem">${emblemHtml}</span>
    <span class="slog-main">
      <span class="slog-meta">${time ? `<b class="slog-period">${esc(time)}</b>` : ''}<em class="flog-badge">${esc(label)}</em></span>
      <span class="flog-text">${esc(text)}</span>
    </span>
    <span class="slog-side">${scoreHtml}</span>
  </li>`;
}
// detailScoringLogCardHtml(m, detail, opts) — opts.mode: 'live'(중계 탭) | 'finished'(결과 탭, 기본)
function detailScoringLogCardHtml(m, detail, opts) {
  if (!m || !m.real) return '';
  const o = opts || {};
  const mode = o.mode === 'live' ? 'live' : 'finished';
  const d = detail || detailOf(m.id);
  const log = d && Array.isArray(d.scoringLog) ? d.scoringLog.filter((r) => r && typeof r === 'object') : null;
  const total = log ? log.length : 0;
  const title = mode === 'live' ? '실시간 문자 중계' : '문자 중계';
  const icon = mode === 'live' ? ico('live', 15) : ico('doc', 15);
  if (!d || !total) {
    if (mode !== 'live') {
      // v3.3.27 — 종료 경기: 상세는 있는데 공식 원문에 문자 중계가 없는 종목(WKBL·V리그 등)은
      //   카드 숨김·가짜 문구 대신 정직하게 '문자 중계 데이터 수집중' 한 줄만 표시한다
      if (!d) return '';
      return `<section class="card slog-card" data-testid="detail-scoring-log" data-mode="finished" data-open="0" data-total="0" data-empty="1">
      <div class="slog-head"><span class="slog-head-main"><span class="slog-title" role="heading" aria-level="2">${icon}${title}</span></span></div>
      <p class="slog-empty" data-testid="scoring-unavailable">문자 중계 데이터 수집중</p>
    </section>`;
    }
    // 진행 중 중계 탭: 상세를 받아오는 종목(농구·배구)만 잠깐 '불러오는 중' → 없으면 공식 데이터 없음 안내
    const loading = (m.sport === 'basketball' || m.sport === 'volleyball' || m.sport === 'football' || m.sport === 'hockey') && detailStateOf(m.id) === 'idle';
    return `<section class="card slog-card" data-testid="detail-scoring-log" data-mode="live" data-open="0" data-total="0" data-empty="1">
      <div class="slog-head"><span class="slog-head-main"><span class="slog-title" role="heading" aria-level="2">${icon}${title}</span></span></div>
      <p class="slog-empty" data-testid="${loading ? 'scoring-loading' : 'scoring-empty'}">${loading ? '문자 중계를 불러오는 중…' : '공식 문자 중계 데이터 없음'}</p>
    </section>`;
  }
  const open = !!(ui.scoringOpen && ui.scoringOpen[m.id]);
  const reversed = log.slice().reverse(); // 최신 득점이 위로
  const previewN = 8;
  let shown;
  let toggleLabel = '';
  let hasToggle;
  if (mode === 'live') {
    shown = open ? reversed.length : Math.min(previewN, reversed.length);
    hasToggle = reversed.length > previewN;
    if (hasToggle) toggleLabel = open ? '접기 ▴' : `전체 ${total}건 보기 ▾`;
  } else {
    shown = open ? reversed.length : 0;
    hasToggle = true;
    toggleLabel = open ? '접기 ▴' : `문자 중계 ${total}건 보기 ▾`;
  }
  const isOpen = shown > 0;
  const isFbLog = m.sport === 'football';
  const rowFn = isFbLog ? footballLogRowHtml : scoringLogRowHtml;
  const listHtml = shown > 0
    ? `<ul class="slog-list${isFbLog ? ' flog-list' : ''}" id="scoringList" data-testid="scoring-list">${reversed.slice(0, shown).map((r, i) => rowFn(m, d, r, i)).join('')}</ul>`
    : '';
  const headInner = `<span class="slog-head-main"><span class="slog-title" role="heading" aria-level="2">${icon}${title}</span><em class="slog-count" data-testid="scoring-count">(${total}건)</em></span>${hasToggle ? `<span class="slog-toggle-label" data-testid="scoring-toggle-label">${toggleLabel}</span>` : ''}`;
  const head = hasToggle
    ? `<button class="slog-head" type="button" data-act="toggle-scoring" data-match="${esc(m.id)}" aria-expanded="${isOpen ? 'true' : 'false'}" aria-controls="scoringList" data-testid="scoring-toggle">${headInner}</button>`
    : `<div class="slog-head">${headInner}</div>`;
  return `<section class="card slog-card" data-testid="detail-scoring-log" data-mode="${mode}" data-open="${isOpen ? '1' : '0'}" data-total="${total}" data-shown="${shown}">
    ${head}
    ${listHtml}
  </section>`;
}

// v3.3.4 — 배구 주요 기록(KOVO 공식): 최다 득점 · 공격 성공 · 블로킹 · 서브 · 디그
function detailLeadersVolleyHtml(m, d) {
  const L = d.leaders || {};
  const sides = [
    { side: 'home', teamId: m.homeId, team: TEAMS[m.homeId] },
    { side: 'away', teamId: m.awayId, team: TEAMS[m.awayId] },
  ];
  // v3.3.27 — KOVO leaders.value 는 [기록, 시도/팀점] 배열이다(예: 최다득점 [26,20,2,4]) → 앞 숫자만 표기
  const volleyVal = (p) => { const v = Array.isArray(p && p.value) ? p.value[0] : (p && p.value); return v == null ? '-' : String(v); };
  const rowHtml = (cat, unit, s, p, subFn) => {
    if (!p) return '';
    const sub = [subFn(p), s.team.short].filter((x) => x && String(x).trim()).join(' · ');
    return `<div class="key-row leader-row" data-side="${s.side}" data-cat="${cat}" data-player="${esc(p.name || '')}">
      <span class="key-emblem">${emblem(s.teamId, 28)}</span>
      <div class="key-body"><strong>${esc(p.name)}</strong><span>${esc(sub)}</span></div>
      <span class="leader-val" data-testid="leader-${cat}-${s.side}">${esc(volleyVal(p))}${esc(unit)}</span>
    </div>`;
  };
  const blockHtml = (cat, label, unit, subFn) => {
    if (!L[cat]) return '';
    const rows = sides.map((s) => rowHtml(cat, unit, s, L[cat][s.side], subFn)).join('');
    if (!rows) return '';
    return `<div class="leader-block" data-cat="${cat}">
      <div class="leader-cat"><span>${esc(label)}</span></div>
      ${rows}
    </div>`;
  };
  return `<div class="key-list leader-list" data-testid="detail-leaders" data-sport="volleyball">
    ${blockHtml('points', '최다 득점', '점', (p) => `공격 ${p.attack != null ? p.attack : 0} · 블로킹 ${p.block != null ? p.block : 0} · 서브 ${p.serve != null ? p.serve : 0}`)}
    ${blockHtml('attack', '공격 성공', '개', (p) => `${p.att != null ? p.att : 0}개 시도 · 성공률 ${p.pct != null ? p.pct : 0}%`)}
    ${blockHtml('block', '블로킹', '개', () => '')}
    ${blockHtml('serve', '서브 성공', '개', () => '')}
    ${blockHtml('dig', '디그', '개', (p) => `리시브 ${p.receive != null ? p.receive : 0}`)}
  </div>`;
}

// v3.3.27 — 축구 종료 '주요 기록' = 실제 선수 기록(players)에서 득점자 · 도움 추출 (ESPN goals·assists·goal_min·assist_min 원문)
function detailLeadersFootballHtml(m, d) {
  const sides = [
    { side: 'home', teamId: m.homeId, team: TEAMS[m.homeId] || {} },
    { side: 'away', teamId: m.awayId, team: TEAMS[m.awayId] || {} },
  ];
  const minTxt = (arr) => (Array.isArray(arr) ? arr.map((x) => String(x).trim()).filter(Boolean).join(', ') : '');
  const rows = [];
  for (const s of sides) {
    const ps = (d.players && d.players[s.side]) || {};
    const list = [...(Array.isArray(ps.starters) ? ps.starters : []), ...(Array.isArray(ps.bench) ? ps.bench : [])];
    const picked = list
      .map((p) => ({ p, g: Number(p.goals) || 0, a: Number(p.assists) || 0, og: Number(p.own_goals) || 0 }))
      .filter((x) => x.g > 0 || x.a > 0 || x.og > 0)
      .sort((x, y) => (y.g - x.g) || (y.a - x.a) || String(x.p.name || '').localeCompare(String(y.p.name || '')));
    for (const x of picked) {
      const pl = x.p;
      const parts = [];
      if (x.g > 0) { const mm = minTxt(pl.goal_min); parts.push(mm ? `골 ${mm}` : `골 ${x.g}`); }
      if (x.a > 0) { const mm = minTxt(pl.assist_min); parts.push(mm ? `도움 ${mm}` : `도움 ${x.a}`); }
      if (x.og > 0) parts.push(`자책골 ${x.og}`);
      const valParts = [];
      if (x.g > 0) valParts.push(`${x.g}골`);
      if (x.a > 0) valParts.push(`${x.a}도움`);
      if (x.og > 0) valParts.push(`${x.og}자책`);
      rows.push(`<div class="key-row leader-row" data-side="${s.side}" data-cat="scorers" data-player="${esc(pl.name || '')}" data-goals="${x.g}" data-assists="${x.a}">
      <span class="key-emblem">${emblem(s.teamId, 28)}</span>
      <div class="key-body"><strong>${esc(pl.name || '')}</strong><span>${esc(parts.join(' · '))} · ${esc(s.team.short || '')}</span></div>
      <span class="leader-val">${esc(valParts.join(' · '))}</span>
    </div>`);
    }
  }
  if (!rows.length) {
    const sc = d.score && typeof d.score === 'object' ? `${d.score.home} : ${d.score.away}` : (m.result && m.result.score ? `${m.result.score.home} : ${m.result.score.away}` : '');
    return `<div class="key-list leader-list" data-testid="detail-leaders" data-sport="football" data-empty="1">
      <div class="key-row leader-row is-none" data-cat="scorers"><span class="key-emblem">${emblem(m.homeId, 28)}</span><div class="key-body"><strong>득점 · 도움 기록 없음</strong><span>무득점 경기${sc ? ` (${esc(sc)})` : ''}</span></div></div>
    </div>`;
  }
  const subTeams = `${(TEAMS[m.homeId] || {}).short || ''} · ${(TEAMS[m.awayId] || {}).short || ''}`;
  return `<div class="key-list leader-list" data-testid="detail-leaders" data-sport="football">
    <div class="leader-block" data-cat="scorers">
      <div class="leader-cat"><span>득점자 · 도움</span><em>${esc(subTeams)}</em></div>
      ${rows.join('')}
    </div>
  </div>`;
}
// v3.3.27 — 하키(NHL) 종료 '주요 기록' = players 원문(goals·assists·points·shots·saves)에서 팀별 최다 득점·도움·골리 선방
function detailLeadersHockeyHtml(m, d) {
  const num = (v) => Number(v) || 0;
  const sides = [
    { side: 'home', teamId: m.homeId, team: TEAMS[m.homeId] || {} },
    { side: 'away', teamId: m.awayId, team: TEAMS[m.awayId] || {} },
  ];
  const all = {};
  for (const s of sides) {
    const ps = (d.players && d.players[s.side]) || {};
    all[s.side] = [...(Array.isArray(ps.starters) ? ps.starters : []), ...(Array.isArray(ps.bench) ? ps.bench : [])];
  }
  const topBy = (side, fn) => {
    const list = (all[side] || []).filter((p) => fn(p) > 0);
    if (!list.length) return null;
    return list.slice().sort((a, b) => (fn(b) - fn(a)) || ((num(b.points) - num(a.points))) || String(a.name || '').localeCompare(String(b.name || '')))[0];
  };
  const rowHtml = (cat, s, p, valTxt, subTxt) => `<div class="key-row leader-row" data-side="${s.side}" data-cat="${cat}" data-player="${esc(p.name || '')}">
      <span class="key-emblem">${emblem(s.teamId, 28)}</span>
      <div class="key-body"><strong>${esc(p.name || '')}</strong><span>${esc(subTxt)} · ${esc(s.team.short || '')}</span></div>
      <span class="leader-val" data-testid="leader-${cat}-${s.side}">${esc(valTxt)}</span>
    </div>`;
  const goalRows = sides.map((s) => {
    const pl = topBy(s.side, (x) => num(x.goals));
    if (!pl) return '';
    return rowHtml('goals', s, pl, `${num(pl.goals)}골`, `도움 ${num(pl.assists)} · 포인트 ${pl.points != null ? pl.points : num(pl.goals) + num(pl.assists)} · 슛 ${num(pl.shots)}`);
  }).join('');
  const assistRows = sides.map((s) => {
    const pl = topBy(s.side, (x) => num(x.assists));
    if (!pl) return '';
    return rowHtml('assists', s, pl, `도움 ${num(pl.assists)}`, `득점 ${num(pl.goals)} · 슛 ${num(pl.shots)}`);
  }).join('');
  const saveRows = sides.map((s) => {
    const gl = (all[s.side] || []).find((x) => x.gk || x.pos === 'G');
    if (!gl) return '';
    return rowHtml('saves', s, gl, `선방 ${num(gl.saves)}`, `실점 ${num(gl.goalsAgainst)}`);
  }).join('');
  const blocks = [];
  if (goalRows) blocks.push(`<div class="leader-block" data-cat="goals"><div class="leader-cat"><span>득점 최다</span></div>${goalRows}</div>`);
  if (assistRows) blocks.push(`<div class="leader-block" data-cat="assists"><div class="leader-cat"><span>도움 최다</span></div>${assistRows}</div>`);
  if (saveRows) blocks.push(`<div class="leader-block" data-cat="saves"><div class="leader-cat"><span>골리 선방</span></div>${saveRows}</div>`);
  if (!blocks.length) return '';
  return `<div class="key-list leader-list" data-testid="detail-leaders" data-sport="hockey">${blocks.join('')}</div>`;
}

// 주요 기록 — 최다 득점(양팀 TOP · MVP 표시) · 3점슛 · 리바운드 · 어시스트 최다 (실제 수치만)
function detailLeadersHtml(m) {
  const d = detailOf(m.id);
  if (!d) return '';
  if (d.sport === 'volleyball' || m.sport === 'volleyball') return detailLeadersVolleyHtml(m, d);
  // v3.3.27 — 축구·하키는 leaders 없이 players·scoringLog 원문으로 주요 기록을 채운다
  if (d.sport === 'football' || m.sport === 'football') return detailLeadersFootballHtml(m, d);
  if (d.sport === 'hockey' || m.sport === 'hockey') return detailLeadersHockeyHtml(m, d);
  if (!d.leaders) return '';
  const L = d.leaders;
  const mvp = d.mvp || null;
  const sides = [
    { side: 'home', teamId: m.homeId, team: TEAMS[m.homeId] },
    { side: 'away', teamId: m.awayId, team: TEAMS[m.awayId] },
  ];
  const rowHtml = (cat, unit, s, p, subFn) => {
    if (!p) return '';
    const isMvp = !!mvp && cat === 'points' && mvp.team === s.side && mvp.id === p.id;
    return `<div class="key-row leader-row${isMvp ? ' is-mvp' : ''}" data-side="${s.side}" data-cat="${cat}">
      <span class="key-emblem">${emblem(s.teamId, 28)}</span>
      <div class="key-body"><strong>${esc(p.name)}${isMvp ? ' <span class="tag-mvp" data-testid="detail-mvp-tag">MVP</span>' : ''}</strong><span>${esc(subFn(p))} · ${esc(s.team.short)}</span></div>
      <span class="leader-val" data-testid="leader-${cat}-${s.side}">${esc(String(p.value))}${esc(unit)}</span>
    </div>`;
  };
  const blockHtml = (cat, label, unit, subFn) => {
    if (!L[cat]) return '';
    const rows = sides.map((s) => rowHtml(cat, unit, s, L[cat][s.side], subFn)).join('');
    if (!rows) return '';
    return `<div class="leader-block" data-cat="${cat}">
      <div class="leader-cat"><span>${esc(label)}</span>${cat === 'points' && mvp ? `<em data-testid="leader-mvp">MVP ${esc(mvp.name)} · ${esc(TEAMS[mvp.team === 'away' ? m.awayId : m.homeId].short)}</em>` : ''}</div>
      ${rows}
    </div>`;
  };
  return `<div class="key-list leader-list" data-testid="detail-leaders">
    ${blockHtml('points', '최다 득점', '점', (p) => `3점 ${p.threes != null ? p.threes : 0} · 리바 ${p.rebounds != null ? p.rebounds : 0} · 어시 ${p.assists != null ? p.assists : 0}`)}
    ${blockHtml('threes', '3점슛 최다', '개', (p) => `${p.att != null ? p.att : 0}개 시도`)}
    ${blockHtml('rebounds', '리바운드 최다', '개', (p) => `득점 ${p.points != null ? p.points : 0}`)}
    ${blockHtml('assists', '어시스트 최다', '개', (p) => `득점 ${p.points != null ? p.points : 0}`)}
  </div>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.3.22 — 전 종목 라인업 양쪽 대칭 2열 (농구 · 배구 · 야구 + 데모)
//   · 축구 v3.3.19 대칭 표(.fbl)의 클래스·디자인 토큰을 그대로 재사용해 전 종목 톤을 통일한다
//   · 상단 헤더 [홈 로고·팀명] | [원정 팀명·로고] · 선발/출전 · 벤치/교체 섹션 각각 한 줄씩 마주 보는 2열
//   · 홈 좌정렬([득점 배지][이름 / 스탯]) · 원정 우정렬(뒤집어 [스탯 / 이름][득점 배지]) · 같은 행 높이 자동 일치
//   · 값은 상세 원문만 사용한다(지어낸 등번호·포지션 0)
// ─────────────────────────────────────────────────────────────────────────────
function symStatPairs(sport, p) {
  const out = [];
  const add = (label, v) => {
    if (v === undefined || v === null || v === '') return;
    out.push([label, String(v)]);
  };
  const num = (v) => (v === undefined || v === null || v === '' ? null : String(v));
  const pair = (o) => (o && (o.made != null || o.att != null) ? `${Number(o.made) || 0}/${Number(o.att) || 0}` : null);
  if (sport === 'volleyball') {
    add('공격', pair(p.attack));
    add('블로킹', num(p.block));
    add('서브', num(p.serve));
    add('디그', num(p.dig));
    add('세트', num(p.set));
    add('리시브', num(p.receive));
  } else if (sport === 'baseball') {
    add('타율', num(p.avg));
    add('안타', num(p.hits));
    add('홈런', num(p.hr));
    add('타점', num(p.rbi));
  } else if (sport === 'hockey') {
    // v3.3.26 — 하키: 골·도움·슛 (골리는 세이브·실점)
    if (p.gk || p.pos === 'G') {
      add('세이브', num(p.saves));
      add('실점', num(p.goalsAgainst));
    } else {
      add('골', num(p.goals));
      add('도움', num(p.assists));
      add('슛', num(p.shots));
    }
  } else {
    // v3.3.26 — 스티어링: 대칭 표 농구의 '출전' 칸 제거 (3점 · 리바 · 어시만)
    add('3점', pair(p.tp));
    add('리바', num(p.rebounds));
    add('어시', num(p.assists));
  }
  return out;
}
// 한 칸: 홈은 [득점/등번호 배지][이름 / 스탯·포지션] 좌정렬, 원정은 반대로 뒤집어 우정렬
function symCellHtml(p, side, group, sport) {
  if (!p) return `<div class="fbl-cell is-empty is-${side}" aria-hidden="true"></div>`;
  const hasPts = sport !== 'baseball' && p.points !== undefined && p.points !== null && p.points !== '';
  const pts = hasPts ? String(p.points) : '';
  const noVal = sport === 'baseball' ? (p.order !== undefined && p.order !== null ? p.order : p.no) : p.no;
  const hasNo = noVal !== undefined && noVal !== null && noVal !== '';
  const badge = hasPts
    ? `<span class="spt-pts" title="득점 ${esc(pts)}">${esc(pts)}<i>점</i></span>`
    : (hasNo ? `<span class="fbl-no" title="${sport === 'baseball' ? '타순' : '등번호'} ${esc(String(noVal))}">${esc(String(noVal))}</span>` : '');
  const pos = String(p.position || p.pos || '').trim();
  const chips = symStatPairs(sport, p)
    .map(([k, v]) => `<span class="spt-st"><em>${esc(k)}</em><b>${esc(v)}</b></span>`)
    .join('');
  // 포지션(배구 OP/OH/MB/L/S · 야구 · 데모)은 이름 옆에 붙이고, 스탯 칩만 아래 줄에 둔다
  return `<div class="fbl-cell spt-cell is-${side}" data-side="${side}" data-group="${esc(group)}" data-player="${esc(p.name || '')}"${hasPts ? ` data-points="${esc(pts)}"` : ''}>
      ${badge}
      <span class="fbl-body">
        <span class="spt-title"><span class="fbl-name">${esc(p.name || '')}</span>${pos ? `<em class="fbl-pos">${esc(pos)}</em>` : ''}</span>
        ${chips ? `<span class="fbl-meta">${chips}</span>` : ''}
      </span>
    </div>`;
}
function symSectionHtml(sport, group, label, em, homes, aways) {
  if (!homes.length && !aways.length) return '';
  const count = homes.length && aways.length ? (homes.length === aways.length ? String(homes.length) : `${homes.length}·${aways.length}`) : String(homes.length || aways.length);
  const rows = Math.max(homes.length, aways.length);
  let cells = '';
  for (let i = 0; i < rows; i++) {
    cells += homes[i] ? symCellHtml(homes[i], 'home', group, sport) : `<div class="fbl-cell is-empty is-home" aria-hidden="true"></div>`;
    cells += aways[i] ? symCellHtml(aways[i], 'away', group, sport) : `<div class="fbl-cell is-empty is-away" aria-hidden="true"></div>`;
  }
  return `<section class="fbl-sec" data-group="${esc(group)}" data-testid="fbl-${em}">
      <div class="fbl-band"><b>${esc(label)} <em>${esc(count)}</em></b></div>
      <div class="fbl-grid" data-side-grid="${em}">${cells}</div>
    </section>`;
}
function symHeadsHtml(m, homePs, awayPs) {
  return `<div class="fbl-heads" data-testid="fbl-heads">${footballHeadHtml(m, 'home', homePs || {})}${footballHeadHtml(m, 'away', awayPs || {})}</div>`;
}
function symDetailLineupHtml(m, d) {
  const ps = d && d.players && typeof d.players === 'object' ? d.players : null;
  const sideOf = (s) => (ps && ps[s] && typeof ps[s] === 'object' ? ps[s] : {});
  const home = sideOf('home');
  const away = sideOf('away');
  const hs = Array.isArray(home.starters) ? home.starters : [];
  const as = Array.isArray(away.starters) ? away.starters : [];
  const hb = Array.isArray(home.bench) ? home.bench : [];
  const ab = Array.isArray(away.bench) ? away.bench : [];
  const total = hs.length + as.length + hb.length + ab.length;
  if (!total) return '';
  const sport = m.sport;
  // v3.3.4 — 선발 명단이 공식 응답에 없는 리그(WKBL)는 선발/벤치를 나누지 않고 '출전' 한 섹션으로
  const noStarters = !hs.length && !as.length;
  const benchLabel = sport === 'baseball' ? '교체' : '벤치';
  const secs = noStarters
    ? symSectionHtml(sport, '출전', '출전', 'starters', hb, ab)
    : `${symSectionHtml(sport, '선발', '선발', 'starters', hs, as)}${symSectionHtml(sport, benchLabel, benchLabel, 'bench', hb, ab)}`;
  if (!secs) return '';
  return `<div class="fbl spt" data-testid="box-score" data-sport="${esc(sport)}" data-sym="1" data-total-players="${total}">
    ${symHeadsHtml(m, home, away)}
    ${secs}
  </div>`;
}
// 상세가 없거나 예정 경기: 대칭 팀 헤더를 그대로 두고 가운데 안내 한 줄
function symEmptyLineupHtml(m, state) {
  const d = detailOf(m.id);
  const ps = (d && d.players) || {};
  const text = state === 'loading' ? '라인업 정보를 불러오는 중…' : state === 'upcoming' ? '선발 라인업 정보가 아직 없어요.' : '이 경기의 선수 라인업 정보가 없어요.';
  const testid = state === 'loading' ? 'lineup-no-detail-loading' : 'lineup-no-detail';
  return `<div class="fbl spt is-empty" data-testid="box-score" data-sport="${esc(m.sport)}" data-sym="1" data-empty="${state}">
    ${symHeadsHtml(m, (ps && ps.home) || {}, (ps && ps.away) || {})}
    <div class="fbl-empty" data-testid="${testid}">${esc(text)}</div>
  </div>`;
}
// 데모(실데이터 로드 실패 시에만): 자동 생성 로스터도 같은 대칭 2열로
function demoLineupHtml(m, kind) {
  const hr = ROSTERS[m.homeId] || [];
  const ar = ROSTERS[m.awayId] || [];
  if (!hr.length && !ar.length) return symEmptyLineupHtml(m, 'upcoming');
  const sport = m.sport;
  const note = kind === 'finished' ? '* 데모 기준 라인업입니다.' : kind === 'live' ? '* 데모 시나리오 기준 라인업입니다.' : '* 데모 시나리오 기준 예상 라인업입니다.';
  return `<div class="fbl spt" data-testid="box-score" data-sport="${esc(sport)}" data-sym="1" data-demo="1" data-total-players="${hr.length + ar.length}">
    ${symHeadsHtml(m, null, null)}
    ${symSectionHtml(sport, '선발', '선발', 'starters', hr, ar)}
  </div><p class="lineup-note">${esc(note)}</p>`;
}
// 라인업 탭 — 실데이터 농구·배구·야구 대칭 2열(진행 중·종료). 상세가 없으면 대칭 헤더 + 안내
function boxScoreHtml(m) {
  const d = detailOf(m.id);
  if (d && d.players) {
    const html = symDetailLineupHtml(m, d);
    if (html) return html;
  }
  const loading = detailStateOf(m.id) === 'idle' && (m.sport === 'basketball' || m.sport === 'volleyball');
  return symEmptyLineupHtml(m, loading ? 'loading' : 'nodetail');
}
// 예정 경기 라인업 탭 — 상세가 있으면 선발/명단 대칭 표, 없으면 대칭 헤더 + 안내
function upcomingSymLineupHtml(m) {
  const d = detailOf(m.id);
  if (d && d.players) {
    const html = symDetailLineupHtml(m, d);
    if (html) return html;
  }
  const loading = detailStateOf(m.id) === 'idle' && (m.sport === 'basketball' || m.sport === 'volleyball');
  return symEmptyLineupHtml(m, loading ? 'loading' : 'upcoming');
}


// ─────────────────────────────────────────────────────────────────────────────
// v3.3.23 — 종목별 코트/경기장 전술판 (농구 · 배구 · 야구)
//   · 농구: 나무 마루 코트 — 홈 5명(위) · 원정 5명(아래) 2-1-2 미러링 · 하프라인·센터서클·3점 아크·페인트존·자유투 서클
//   · 배구: 실내 배구 코트(오렌지/블루) — 홈 6명(위) · 원정 6명(아래) 3×2 전위·후위 미러링 · 네트·어택 라인 3m
//   · 야구: 다이아몬드 그라운드 — 수비 9포지션(P/C/1B/2B/3B/SS/LF/CF/RF) 템플릿
//   · 상태: 예정·진행 중 → A안(평점 배지 없음 · 등번호·이름) · 종료 → B안(공식 득점 배지 + 기준 안내)
//   · [코트 | 대칭 표] 토글(기본 코트) — 대칭 표는 v3.3.22 그대로
//   · 값은 상세 원문만 사용한다 — 등번호·포지션·득점·팀 컬러가 응답에 없으면 지어내지 않는다
// ─────────────────────────────────────────────────────────────────────────────
const COURT_W = 366;
const COURT_GEOM = {
  basketball: { A: { H: 540, off: 15 }, B: { H: 620, off: 33 } },
  volleyball: { A: { H: 600, off: 15 }, B: { H: 640, off: 33 } },
  baseball: { A: { H: 600, off: 15 }, B: { H: 640, off: 33 } },
  hockey: { A: { H: 600, off: 15 }, B: { H: 640, off: 33 } },
};
// v3.3.26 — 아이스하키 링크 6 vs 6: 상단 홈 LW·C·RW / LD·RD / G · 하단 원정 미러링
//   · 순서 = 배치 인덱스와 1:1 (0 LW · 1 C · 2 RW · 3 LD · 4 RD · 5 G)
const COURT_HKY_SLOTS = [
  { id: 'lw', x: 20, fy: 0.70 },
  { id: 'c', x: 50, fy: 0.70 },
  { id: 'rw', x: 80, fy: 0.70 },
  { id: 'ld', x: 33, fy: 0.43 },
  { id: 'rd', x: 67, fy: 0.43 },
  { id: 'g', x: 50, fy: 0.21 },
];
// 좌%와 반높이 비율(fy = 홈 코트 기준 · 야구는 전체 높이 기준)
const COURT_BKB_SLOTS = [
  { id: 'tl', x: 22, fy: 0.32 },
  { id: 'tr', x: 78, fy: 0.32 },
  { id: 'c', x: 50, fy: 0.555 },
  { id: 'bl', x: 22, fy: 0.779 },
  { id: 'br', x: 78, fy: 0.779 },
];
const COURT_VBL_SLOTS = [
  { id: 'fl', x: 20, fy: 0.773 },
  { id: 'fc', x: 50, fy: 0.773 },
  { id: 'fr', x: 80, fy: 0.773 },
  { id: 'bl', x: 20, fy: 0.387 },
  { id: 'bc', x: 50, fy: 0.387 },
  { id: 'br', x: 80, fy: 0.387 },
];
const COURT_BSB_SLOTS = [
  { id: 'cf', x: 50, fy: 0.135 },
  { id: 'lf', x: 17, fy: 0.27 },
  { id: 'rf', x: 83, fy: 0.27 },
  { id: 'ss', x: 35, fy: 0.45 },
  { id: '2b', x: 65, fy: 0.45 },
  { id: '3b', x: 17, fy: 0.60 },
  { id: '1b', x: 83, fy: 0.60 },
  { id: 'p', x: 50, fy: 0.735 },
  { id: 'c', x: 50, fy: 0.92 },
];
const COURT_PT_TIERS = {
  basketball: [['30+', '#1d4ed8', 30], ['20+', '#2563eb', 20], ['15+', '#16a34a', 15], ['10+', '#a87708', 10], ['10 미만', '#64748b', 0]],
  volleyball: [['25+', '#1d4ed8', 25], ['20+', '#2563eb', 20], ['15+', '#16a34a', 15], ['10+', '#a87708', 10], ['10 미만', '#64748b', 0]],
  baseball: [['2+', '#2563eb', 2], ['1', '#16a34a', 1], ['0', '#64748b', 0]],
  hockey: [['3+', '#1d4ed8', 3], ['2', '#2563eb', 2], ['1', '#16a34a', 1], ['0', '#64748b', 0]],
};
const COURT_NOTE_HOCKEY_A = '※ 등번호와 한글 이름으로 표시합니다';
const COURT_NOTE_HOCKEY_B = '※ 공식 기록의 골·도움 합산(득점 포인트)으로 표시합니다';
const COURT_NOTE_A = '※ 선수 사진 없이 팀 컬러 배지와 한글 이름만으로 표시합니다';
const COURT_NOTE_B = '※ 공식 기록의 실제 득점으로 표시합니다 (지어낸 평점 없음)';
const COURT_NOTE_BASEBALL = '※ 다이아몬드에는 수비 포지션(홈) 9명을, 아래 명단에는 원정 라인업을 표시합니다';
function courtSportOf(m) {
  if (m && m.sport === 'hockey') return 'hockey';
  if (m && m.sport === 'volleyball') return 'volleyball';
  if (m && m.sport === 'baseball') return 'baseball';
  return 'basketball';
}
function courtGroupOf(sport, p) {
  const raw = String((p && (p.pos_raw || p.pos || p.position)) || '').toUpperCase().trim();
  if (!raw) return '';
  if (sport === 'volleyball') {
    if (raw === 'L' || raw === 'LI' || raw === 'LIBERO' || raw === '리베로') return 'L';
    if (raw === 'S' || raw === 'ST' || raw === 'SETTER' || raw === '세터') return 'S';
    if (raw === 'OH' || raw === 'WS' || raw === '아웃사이드 히터') return 'OH';
    if (raw === 'MB' || raw === '미들 블로커') return 'MB';
    if (raw === 'OP' || raw === 'RS' || raw === '아포짓 스파이커') return 'OP';
    return '';
  }
  if (sport === 'basketball') {
    if (/^(G|PG|SG|GD)/.test(raw)) return 'G';
    if (/^(F|SF|PF|FD)/.test(raw)) return 'F';
    if (/^(C|CD|CE)$/.test(raw)) return 'C';
    return '';
  }
  // v3.3.26 — 하키 포지션: LW · C · RW / D(LD·RD) / G
  if (sport === 'hockey') {
    if (raw === 'G' || raw === 'GOALIE' || raw === 'GOALTENDER') return 'G';
    if (raw === 'LW' || raw === 'L' || raw === 'LEFT WING') return 'LW';
    if (raw === 'RW' || raw === 'R' || raw === 'RIGHT WING') return 'RW';
    if (raw === 'C' || raw === 'CENTER' || raw === 'CENTRE') return 'C';
    if (raw === 'D' || raw === 'LD' || raw === 'RD' || raw === 'DEFENSE' || raw === 'DEFENSEMAN') return 'D';
    return '';
  }
  return raw;
}
// 짧은 한글 이름: '다니스 젱킨스' → '젱킨스' · 마지막 토막이 1글자('이세이애 조')면 앞 토막을 쓴다
function courtShortName(name) {
  const n = String(name || '').replace(/\s+/g, ' ').trim();
  if (!n) return '';
  const t = n.split(' ');
  if (t.length === 1) return n;
  const last = t[t.length - 1];
  if (last.length >= 2) return last;
  return t[0].length <= 5 ? t[0] : last;
}
// 원형 배지: 등번호 → (없으면) 포지션 약어 → (그것도 없으면) 이름 첫 글자
function courtBadgeOf(sport, p) {
  const no = String(p && p.no != null ? p.no : '').trim();
  if (no) return { kind: 'no', text: no, title: `등번호 ${no}` };
  const pos = courtGroupOf(sport, p);
  if (pos) return { kind: 'pos', text: pos, title: `포지션 ${pos}` };
  const nm = String((p && p.name) || '').trim();
  return { kind: 'ini', text: nm ? nm.slice(0, 1) : '', title: '등번호 정보 없음' };
}
function courtPtsColor(sport, pts) {
  const tiers = COURT_PT_TIERS[sport] || COURT_PT_TIERS.basketball;
  for (const [, color, min] of tiers) if (Number(pts) >= min) return color;
  return '#64748b';
}
function courtSlotY(sport, slot, H) {
  return sport === 'baseball' ? slot.fy * H : slot.fy * (H / 2);
}
function courtTeamOf(m, d, side) {
  const id = side === 'home' ? m.homeId : m.awayId;
  const t = TEAMS[id] || {};
  const dt = (d && d[side]) || {};
  const color = (dt && dt.color) || t.color || (side === 'home' ? '#1B3B6F' : '#C8102E');
  return { id, name: dt.name || t.name || '', short: t.short || dt.short || dt.name || t.name || '', color };
}
// ── 코트 그림(SVG) ──────────────────────────────────────────────────────────
function courtBasketballHalfSvg(H) {
  const W = COURT_W, cx = W / 2;
  const st = 'stroke="rgba(255,255,255,.66)" stroke-width="1.2" fill="none"';
  const top = 10;
  const fh = H - 20;
  const m = fh / 28;
  const f = (n) => Number(n).toFixed(1);
  const keyW = (W - 20) * (4.9 / 15);
  const keyD = m * 5.8;
  const ftY = top + keyD;
  const boardY = top + m * 1.2;
  const rimY = top + m * 1.575;
  const cornerX = top + (W - 20) * (0.9 / 15);
  const R = cx - cornerX;
  const parts = [];
  parts.push(`<rect x="${f(cx - keyW / 2)}" y="${top}" width="${f(keyW)}" height="${f(keyD)}" fill="rgba(150,90,36,.16)" ${st}/>`);
  parts.push(`<circle cx="${cx}" cy="${f(ftY)}" r="19" ${st}/>`);
  parts.push(`<line x1="${f(cornerX)}" y1="${top}" x2="${f(cornerX)}" y2="${f(rimY)}" ${st}/>`);
  parts.push(`<line x1="${f(W - cornerX)}" y1="${top}" x2="${f(W - cornerX)}" y2="${f(rimY)}" ${st}/>`);
  parts.push(`<path d="M ${f(cornerX)} ${f(rimY)} A ${f(R)} ${f(R)} 0 0 0 ${f(W - cornerX)} ${f(rimY)}" ${st}/>`);
  parts.push(`<line x1="${f(cx - 17)}" y1="${f(boardY)}" x2="${f(cx + 17)}" y2="${f(boardY)}" stroke="rgba(255,255,255,.9)" stroke-width="2.2"/>`);
  parts.push(`<circle cx="${cx}" cy="${f(rimY)}" r="5.5" ${st}/>`);
  parts.push(`<line x1="${cx}" y1="${f(boardY)}" x2="${cx}" y2="${f(rimY - 5.5)}" stroke="rgba(255,255,255,.66)" stroke-width="1.2"/>`);
  return parts.join('');
}
function courtBasketballSvg(H) {
  const W = COURT_W, cx = W / 2;
  const st = 'stroke="rgba(255,255,255,.66)" stroke-width="1.2" fill="none"';
  const half = courtBasketballHalfSvg(H);
  return `<rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="2" ${st}/>
    <line x1="10" y1="${H / 2}" x2="${W - 10}" y2="${H / 2}" ${st}/>
    <circle cx="${cx}" cy="${H / 2}" r="42" ${st}/>
    <circle cx="${cx}" cy="${H / 2}" r="2.2" fill="rgba(255,255,255,.7)"/>
    <g>${half}</g>
    <g transform="translate(0,${H}) scale(1,-1)">${half}</g>`;
}
function courtVolleyballSvg(H) {
  const W = COURT_W, cx = W / 2;
  const st = 'stroke="rgba(255,255,255,.72)" stroke-width="1.2" fill="none"';
  const m = 22;
  const bx0 = m, bx1 = W - m, by0 = m, by1 = H - m;
  const fh = by1 - by0;
  const att = fh * (3 / 18);
  const f = (n) => Number(n).toFixed(1);
  const parts = [];
  parts.push(`<rect x="${bx0}" y="${by0}" width="${bx1 - bx0}" height="${fh}" fill="#E07E2E" fill-opacity=".93" ${st}/>`);
  parts.push(`<line x1="${bx0}" y1="${f(H / 2 - att)}" x2="${bx1}" y2="${f(H / 2 - att)}" ${st}/>`);
  parts.push(`<line x1="${bx0}" y1="${f(H / 2 + att)}" x2="${bx1}" y2="${f(H / 2 + att)}" ${st}/>`);
  parts.push(`<line x1="${bx0}" y1="${H / 2}" x2="${bx1}" y2="${H / 2}" stroke="rgba(255,255,255,.9)" stroke-width="1.4"/>`);
  parts.push(`<rect x="4" y="${H / 2 - 5}" width="${W - 8}" height="10" fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.85)" stroke-width="1"/>`);
  parts.push(`<line x1="4" y1="${H / 2}" x2="${W - 4}" y2="${H / 2}" stroke="rgba(255,255,255,.55)" stroke-width=".8" stroke-dasharray="3 3"/>`);
  parts.push(`<circle cx="4" cy="${H / 2}" r="3.2" fill="rgba(255,255,255,.9)"/><circle cx="${W - 4}" cy="${H / 2}" r="3.2" fill="rgba(255,255,255,.9)"/>`);
  return parts.join('');
}
function courtBaseballSvg(H) {
  const W = COURT_W, cx = W / 2;
  const f = (n) => Number(n).toFixed(1);
  const homeY = H - 58;
  const base = 118;
  const firstY = homeY - base;
  const secondY = homeY - base * 2;
  const parts = [];
  parts.push(`<path d="M 10 ${f(homeY)} L 10 ${f(secondY - 60)} Q ${cx} ${f(secondY - 140)} ${W - 10} ${f(secondY - 60)} L ${W - 10} ${f(homeY)}" stroke="rgba(255,255,255,.6)" stroke-width="1.4" fill="rgba(255,255,255,.05)"/>`);
  parts.push(`<circle cx="${cx}" cy="${f(firstY)}" r="${f(base * 1.18)}" fill="#C99B5C" fill-opacity=".95"/>`);
  parts.push(`<circle cx="${cx}" cy="${f(homeY - base * 0.52)}" r="20" fill="#D8AE74"/>`);
  parts.push(`<path d="M ${cx} ${f(homeY)} L ${cx + base} ${f(firstY)} L ${cx} ${f(secondY)} L ${cx - base} ${f(firstY)} Z" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="1.3" stroke-dasharray="5 4"/>`);
  const sq = (x, y) => `<rect x="${f(x - 5)}" y="${f(y - 5)}" width="10" height="10" transform="rotate(45 ${f(x)} ${f(y)})" fill="#fff" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>`;
  parts.push(sq(cx + base, firstY), sq(cx, secondY), sq(cx - base, firstY));
  parts.push(`<path d="M ${cx - 6} ${f(homeY - 3)} H ${cx + 6} L ${cx + 6} ${f(homeY + 4)} L ${cx} ${f(homeY + 9)} L ${cx - 6} ${f(homeY + 4)} Z" fill="#fff" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>`);
  return parts.join('');
}
// v3.3.26 — 아이스하키 링크(세로): 둥근 모서리 · 센터 레드라인 + 센터 서클 · 양쪽 블루라인 · 엔드존 페이스오프 서클 4 + 뉴트럴 2 · 골라인·골크리스
function courtHockeySvg(H) {
  const W = COURT_W, cx = W / 2, cy = H / 2;
  const f = (n) => Number(n).toFixed(1);
  const ice = 'fill="none" stroke="rgba(23,62,120,.5)" stroke-width="1.2"';
  const red = 'stroke="#C81E3A" stroke-width="2"';
  const blue = 'stroke="#2F6FD0" stroke-width="2.4"';
  const parts = [];
  parts.push(`<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="${f((H - 16) * 0.16)}" ${ice}/>`);
  parts.push(`<line x1="8" y1="${cy}" x2="${W - 8}" y2="${cy}" ${red}/>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="42" ${ice}/>`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="3.4" fill="#2F6FD0"/>`);
  const bl1 = cy - (H - 16) * 0.18;
  const bl2 = cy + (H - 16) * 0.18;
  parts.push(`<line x1="8" y1="${f(bl1)}" x2="${W - 8}" y2="${f(bl1)}" ${blue}/>`);
  parts.push(`<line x1="8" y1="${f(bl2)}" x2="${W - 8}" y2="${f(bl2)}" ${blue}/>`);
  const lx = cx - 70, rx = cx + 70;
  const y1 = cy - (H - 16) * 0.30, y2 = cy + (H - 16) * 0.30;
  for (const [x, y] of [[lx, y1], [rx, y1], [lx, y2], [rx, y2]]) {
    parts.push(`<circle cx="${f(x)}" cy="${f(y)}" r="28" fill="none" stroke="#C81E3A" stroke-opacity=".75" stroke-width="1.3"/>`);
    parts.push(`<circle cx="${f(x)}" cy="${f(y)}" r="3" fill="#C81E3A"/>`);
  }
  parts.push(`<circle cx="${f(lx)}" cy="${cy}" r="3" fill="#C81E3A"/><circle cx="${f(rx)}" cy="${cy}" r="3" fill="#C81E3A"/>`);
  const gTop = 8 + (H - 16) * 0.07, gBot = H - 8 - (H - 16) * 0.07;
  parts.push(`<line x1="${cx - 34}" y1="${f(gTop)}" x2="${cx + 34}" y2="${f(gTop)}" stroke="#C81E3A" stroke-width="1.4"/>`);
  parts.push(`<path d="M ${f(cx - 30)} ${f(gTop)} A 30 30 0 0 0 ${f(cx + 30)} ${f(gTop)}" fill="rgba(93,169,240,.34)" stroke="#C81E3A" stroke-width="1.4"/>`);
  parts.push(`<line x1="${cx - 34}" y1="${f(gBot)}" x2="${cx + 34}" y2="${f(gBot)}" stroke="#C81E3A" stroke-width="1.4"/>`);
  parts.push(`<path d="M ${f(cx - 30)} ${f(gBot)} A 30 30 0 0 1 ${f(cx + 30)} ${f(gBot)}" fill="rgba(93,169,240,.34)" stroke="#C81E3A" stroke-width="1.4"/>`);
  return parts.join('');
}
function courtSvgOf(sport, H) {
  if (sport === 'hockey') return courtHockeySvg(H);
  if (sport === 'volleyball') return courtVolleyballSvg(H);
  if (sport === 'baseball') return courtBaseballSvg(H);
  return courtBasketballSvg(H);
}
// ── 자리 배치 ────────────────────────────────────────────────────────────────
// 농구: 가드 2명 위 · 센터 가운데 · 포워드 2명 양측 (2-1-2). 포지션이 없으면 명단 순서대로
function courtBasketballAssign(list) {
  const slots = [null, null, null, null, null];
  const pref = { G: [0, 1], C: [2], F: [3, 4] };
  const used = [];
  for (const p of list) {
    const arr = pref[courtGroupOf('basketball', p)];
    if (!arr) continue;
    const idx = arr.find((i) => !slots[i]);
    if (idx === undefined) continue;
    slots[idx] = p;
    used.push(p);
  }
  for (const p of list) {
    if (used.indexOf(p) !== -1) continue;
    const idx = slots.findIndex((s) => !s);
    if (idx < 0) break;
    slots[idx] = p;
    used.push(p);
  }
  return slots.map((p, i) => (p ? { p, slot: COURT_BKB_SLOTS[i] } : null)).filter(Boolean);
}
// 배구: S·OH2·MB2·OP 6명(리베로가 있으면 후위 블로커 자리) → 3×2 전위·후위
function courtVolleyballAssign(list) {
  const groups = { S: [], OH: [], MB: [], OP: [], L: [], X: [] };
  for (const p of list) groups[courtGroupOf('volleyball', p) || 'X'].push(p);
  const take = (g, n) => {
    const out = [];
    while (out.length < n && groups[g].length) out.push(groups[g].shift());
    return out;
  };
  const oh = take('OH', 2);
  const mb = take('MB', 2);
  const op = take('OP', 1);
  const se = take('S', 1);
  let six = oh.concat(mb, op, se);
  if (groups.L.length) {
    const lib = groups.L.shift();
    if (mb.length > 1) six = six.filter((p) => p !== mb[mb.length - 1]);
    six.push(lib);
  }
  const leftover = [];
  for (const g of ['L', 'OH', 'MB', 'OP', 'S', 'X']) leftover.push(...groups[g]);
  while (six.length < 6 && leftover.length) six.push(leftover.shift());
  const xg = { S: [], OH: [], MB: [], OP: [], L: [], X: [] };
  for (const p of six) xg[courtGroupOf('volleyball', p) || 'X'].push(p);
  const slots = [null, null, null, null, null, null];
  const put = (i, p) => { if (p && !slots[i]) { slots[i] = p; return true; } return false; };
  put(0, xg.OH[0]);
  put(3, xg.OH[1]);
  put(1, xg.MB[0]);
  put(4, xg.L[0] || xg.MB[1]);
  put(2, xg.OP[0]);
  put(5, xg.S[0]);
  for (const p of six) {
    if (slots.indexOf(p) !== -1) continue;
    const i = slots.findIndex((s) => !s);
    if (i < 0) break;
    slots[i] = p;
  }
  const onCourt = slots.filter(Boolean);
  const rest = list.filter((p) => onCourt.indexOf(p) === -1);
  return { slots: slots.map((p, i) => (p ? { p, slot: COURT_VBL_SLOTS[i] } : null)).filter(Boolean), rest };
}
// 야구: 수비 9포지션(P/C/1B/2B/3B/SS/LF/CF/RF)
function courtBaseballAssign(list) {
  const slots = COURT_BSB_SLOTS.map(() => null);
  const used = [];
  for (const p of list) {
    const g = courtGroupOf('baseball', p);
    const i = COURT_BSB_SLOTS.findIndex((s, k) => s.id === String(g || '').toLowerCase() && !slots[k]);
    if (i < 0) continue;
    slots[i] = p;
    used.push(p);
  }
  for (const p of list) {
    if (used.indexOf(p) !== -1) continue;
    const i = slots.findIndex((s) => !s);
    if (i < 0) break;
    slots[i] = p;
    used.push(p);
  }
  const onCourt = slots.filter(Boolean);
  return { slots: slots.map((p, i) => (p ? { p, slot: COURT_BSB_SLOTS[i] } : null)).filter(Boolean), rest: list.filter((p) => onCourt.indexOf(p) === -1) };
}
// v3.3.26 — 하키 6 vs 6: LW · C · RW / LD · RD / G (포지션이 없으면 명단 순서)
function courtHockeyAssign(list) {
  const slots = [null, null, null, null, null, null]; // 0 LW · 1 C · 2 RW · 3 LD · 4 RD · 5 G
  const used = [];
  const take = (pred, idxs) => {
    for (const p of list) {
      if (used.indexOf(p) !== -1 || !pred(p)) continue;
      for (const i of idxs) {
        if (!slots[i]) { slots[i] = p; used.push(p); return true; }
      }
    }
    return false;
  };
  const pos = (p) => courtGroupOf('hockey', p);
  const defPred = (p) => /^(D|LD|RD)$/.test(pos(p));
  take((p) => pos(p) === 'LW', [0]);
  take((p) => pos(p) === 'C', [1]);
  take((p) => pos(p) === 'RW', [2]);
  take(defPred, [3, 4]);
  take(defPred, [3, 4]);
  take((p) => pos(p) === 'G' || !!(p && p.gk), [5]);
  for (const p of list) {
    if (used.indexOf(p) !== -1) continue;
    const i = slots.findIndex((x) => !x);
    if (i < 0) break;
    slots[i] = p;
    used.push(p);
  }
  const onCourt = slots.filter(Boolean);
  return { slots: slots.map((p, i) => (p ? { p, slot: COURT_HKY_SLOTS[i] } : null)).filter(Boolean), rest: list.filter((p) => onCourt.indexOf(p) === -1) };
}
function courtSlotsFor(sport, list) {
  if (sport === 'basketball') {
    const on = list.slice(0, 5);
    return { slots: courtBasketballAssign(on), rest: list.slice(5) };
  }
  if (sport === 'hockey') return courtHockeyAssign(list);
  if (sport === 'volleyball') return courtVolleyballAssign(list);
  return courtBaseballAssign(list);
}
// 상세 원문 → 한쪽 팀 명단(선발이 없으면 출전 시간·득점 상위 순)
function courtSideList(sport, s) {
  const st = Array.isArray(s && s.starters) ? s.starters : [];
  const bn = Array.isArray(s && s.bench) ? s.bench : [];
  if (st.length) return { list: st.concat(bn), top5: false };
  if (sport === 'basketball') return { list: bn.slice().sort((a, b) => (Number(b.min_sec) || 0) - (Number(a.min_sec) || 0) || String(a.name).localeCompare(String(b.name))), top5: true };
  if (sport === 'volleyball') return { list: bn.slice().sort((a, b) => (Number(b.points) || 0) - (Number(a.points) || 0) || String(a.name).localeCompare(String(b.name))), top5: true };
  return { list: bn.slice(), top5: true };
}
function courtModelBuild(m, d, variant, homeList, awayList, top5) {
  const sport = courtSportOf(m);
  const base = {
    sport, variant, d, geom: COURT_GEOM[sport][variant],
    home: courtTeamOf(m, d, 'home'), away: courtTeamOf(m, d, 'away'),
    top5: !!top5, total: homeList.length + awayList.length,
    source: String((d && d.detail_source) || ''),
    benchLabel: sport === 'baseball' ? '교체' : '벤치',
    awayBenchLabel: '',
  };
  if (sport === 'baseball') {
    // 야구는 다이아몬드 하나에 수비 9포지션(홈 수비)만 깐다 — 원정 라인업은 아래 명단에 그대로
    const hs = courtBaseballAssign(homeList);
    return Object.assign(base, { homeSlots: hs.slots, awaySlots: [], homeBench: hs.rest, awayBench: awayList.slice(), awayBenchLabel: '라인업' });
  }
  const hs = courtSlotsFor(sport, homeList);
  const as = courtSlotsFor(sport, awayList);
  return Object.assign(base, { homeSlots: hs.slots, awaySlots: as.slots, homeBench: hs.rest, awayBench: as.rest });
}
function courtModelOf(m, d) {
  const sport = courtSportOf(m);
  const variant = effectiveStatus(m) === 'finished' ? 'B' : 'A';
  const ps = (d && d.players && typeof d.players === 'object') ? d.players : {};
  const sideOf = (s) => (ps && ps[s] && typeof ps[s] === 'object' ? ps[s] : {});
  const h = courtSideList(sport, sideOf('home'));
  const a = courtSideList(sport, sideOf('away'));
  return courtModelBuild(m, d, variant, h.list, a.list, h.top5 || a.top5);
}
// ── 선수 노드 · 팀 칩 · 스코어 ────────────────────────────────────────────────
function courtNodeHtml(sport, p, side, slot, geom, color, variant) {
  const y = courtSlotY(sport, slot, geom.H);
  const cy = side === 'home' ? y : geom.H - y;
  const top = cy - geom.off;
  const b = courtBadgeOf(sport, p);
  const pos = courtGroupOf(sport, p);
  const ptsRaw = p ? p.points : null;
  const hasPts = variant === 'B' && ptsRaw !== undefined && ptsRaw !== null && ptsRaw !== '' && Number.isFinite(Number(ptsRaw));
  const noStr = String(p && p.no != null ? p.no : '');
  const badge = hasPts
    ? `<span class="pt-rate ct-pts" data-testid="court-points" style="background:${courtPtsColor(sport, ptsRaw)}">${esc(String(ptsRaw))}<i>점</i></span>`
    : '';
  return `<div class="pt-node ct-node${variant === 'B' ? ' is-b' : ''}" data-testid="court-player" data-side="${side}" data-slot="${esc(slot.id)}" data-name="${esc((p && p.name) || '')}" data-no="${esc(noStr)}" data-pos="${esc(pos)}"${hasPts ? ` data-points="${esc(String(ptsRaw))}"` : ''} style="left:${slot.x}%;top:${top.toFixed(1)}px;">${badge}<span class="pt-jersey ct-badge is-${b.kind}" style="${footballPitchJerseyStyle(color)}" title="${esc(b.title)}">${esc(b.text)}</span><span class="pt-nm">${esc(courtShortName(p && p.name))}</span></div>`;
}
function courtChipHtml(m, model, side) {
  const t = side === 'home' ? model.home : model.away;
  const corner = model.sport === 'baseball' ? ' is-corner' : '';
  return `<div class="pt-tchip ct-tchip is-${side}${corner}" data-testid="court-team-${side}"><span class="pt-tlogo">${emblem(t.id, 18)}</span><span class="pt-tn">${esc(t.name || t.short || '')}</span></div>`;
}
function courtScoreHtml(m, d, variant) {
  const st = effectiveStatus(m);
  if (st === 'upcoming') {
    return `<div class="pt-score ct-score" data-testid="court-score"><span class="pt-pill">VS</span><span class="pt-st">${esc(fmtDate(m.kickoff))} ${esc(fmtTime(m.kickoff))}</span></div>`;
  }
  const sc = (d && d.score && typeof d.score === 'object' ? d.score : null) || (m.score && typeof m.score === 'object' ? m.score : null) || (m.result && m.result.score) || (m.live && m.live.anchorScore) || null;
  const hsTxt = sc && sc.home != null ? sc.home : '-';
  const asTxt = sc && sc.away != null ? sc.away : '-';
  let stTxt = '경기 종료';
  if (st === 'live') {
    if (m.sport === 'basketball') { const c = basketballBadgeClock(m); stTxt = `진행 중${c ? ` · ${c}` : ''}`; }
    else if (m.sport === 'volleyball') { const s = liveSetInfoOf(m); stTxt = `${s.setNo}세트 진행 중`; }
    else if (m.sport === 'hockey') { const c = String(m.realClock || '').trim(); stTxt = `진행 중${c ? ` · ${c}` : ''}`; }
    else stTxt = '진행 중';
  }
  return `<div class="pt-score ct-score" data-testid="court-score"><span class="pt-pill">${esc(String(hsTxt))}<i>:</i>${esc(String(asTxt))}</span><span class="pt-st">${esc(stTxt)}</span></div>`;
}
function courtWmHtml(model, side) {
  const t = side === 'home' ? model.home : model.away;
  if (!t || (!t.id && !t.short)) return '';
  const y = courtSlotY(model.sport, { fy: 0.32 }, model.geom.H);
  const top = side === 'home' ? y : model.geom.H - y;
  return `<div class="ct-wm is-${side}" style="top:${top.toFixed(1)}px" aria-hidden="true"><span class="ct-wm-logo">${emblem(t.id, 40)}</span><span class="ct-wm-nm">${esc(t.short || t.name || '')}</span></div>`;
}
function courtBenchHtml(model) {
  if (!model.homeBench.length && !model.awayBench.length) return '';
  const cell = (p) => {
    const no = String(p && p.no != null ? p.no : '').trim() || courtGroupOf(model.sport, p);
    return `<li>${no ? `<i>${esc(no)}</i>` : ''}<span>${esc((p && p.name) || '')}</span></li>`;
  };
  const col = (side, list) => `<div class="pt-bench-col is-${side}" data-testid="court-bench-${side}"><b>${side === 'home' ? '홈' : '원정'} ${esc(side === 'away' && model.awayBenchLabel ? model.awayBenchLabel : model.benchLabel)} <em>${list.length}</em></b><ul>${list.map(cell).join('')}</ul></div>`;
  return `<div class="pt-bench" data-testid="court-bench">${col('home', model.homeBench)}${col('away', model.awayBench)}</div>`;
}
function courtBoardHtml(m, model) {
  const sport = model.sport;
  const variant = model.variant;
  const geom = model.geom;
  const W = COURT_W;
  const nodes = [];
  for (const side of ['home', 'away']) {
    const t = side === 'home' ? model.home : model.away;
    for (const it of (side === 'home' ? model.homeSlots : model.awaySlots)) nodes.push(courtNodeHtml(sport, it.p, side, it.slot, geom, t.color, variant));
  }
  const wm = sport === 'basketball' ? `${courtWmHtml(model, 'home')}${courtWmHtml(model, 'away')}` : '';
  const tiers = variant === 'B'
    ? `<div class="pt-tiers ct-tiers" data-testid="court-tiers">${(COURT_PT_TIERS[sport] || []).map(([lab, c]) => `<span class="pt-tier"><i style="background:${c}"></i>${esc(lab)}</span>`).join('')}<span class="pt-tier ct-tier-lab">득점</span></div>`
    : '';
  const note = sport === 'baseball' ? COURT_NOTE_BASEBALL
    : sport === 'hockey' ? (variant === 'B' ? COURT_NOTE_HOCKEY_B : COURT_NOTE_HOCKEY_A)
      : (variant === 'B' ? COURT_NOTE_B : COURT_NOTE_A);
  return `<div class="pt-board ct-board" data-testid="court-board" data-sport="${esc(sport)}" data-variant="${variant}" data-detail-source="${esc(model.source)}" data-total-oncourt="${model.homeSlots.length + model.awaySlots.length}">
    <div class="pt-pitch ct-pitch is-${esc(sport)}" data-testid="court-surface" style="height:${geom.H}px">
      <svg class="pt-lines" viewBox="0 0 ${W} ${geom.H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${courtSvgOf(sport, geom.H)}</svg>
      ${courtChipHtml(m, model, 'home')}${courtChipHtml(m, model, 'away')}${wm}${courtScoreHtml(m, model.d, variant)}${nodes.join('')}
    </div>
    <div class="pt-foot">${tiers}<p class="pt-note ct-note" data-testid="court-note">${esc(note)}</p></div>
    ${courtBenchHtml(model)}
  </div>`;
}
function courtStateBadge(m, model) {
  if (model.variant === 'B') {
    if (model.top5) return { cls: 'is-rating', text: '출전 TOP 5 · 득점 배지', sub: '선발 명단이 없어 출전 시간 상위 5명으로 배치 · 경기 종료 · 공식 기록 기준' };
    return { cls: 'is-rating', text: '경기 기록 · 득점 배지', sub: '경기 종료 · 공식 기록 기준' };
  }
  if (model.top5) return { cls: 'is-confirmed', text: '출전 TOP 5', sub: '선발 명단이 없어 출전 시간 상위 5명으로 표시합니다' };
  if (effectiveStatus(m) === 'upcoming') return { cls: 'is-expected', text: '예상 라인업', sub: '' }; // v3.3.59 — 안내 문구 중복 제거
  return { cls: 'is-confirmed', text: '확정 라인업', sub: '공식 기록을 실시간으로 반영합니다' };
}
// 상세가 없거나 불러오는 중: 코트/그라운드만 깔고 가운데 안내
function courtEmptyHtml(m, state) {
  const sport = courtSportOf(m);
  const variant = effectiveStatus(m) === 'finished' ? 'B' : 'A';
  const geom = COURT_GEOM[sport][variant];
  const W = COURT_W;
  const d = detailOf(m.id);
  const home = courtTeamOf(m, d, 'home');
  const away = courtTeamOf(m, d, 'away');
  const isBsb = sport === 'baseball';
  const text = isBsb ? '시즌 개막 후 선발 라인업이 표시됩니다'
    : state === 'loading' ? '라인업 정보를 불러오는 중…'
      : state === 'upcoming' ? (sport === 'hockey' ? '출전 예상 라인업 정보가 아직 없어요.' : '선발 라인업 정보가 아직 없어요.') : '이 경기의 선수 라인업 정보가 없어요.';
  const testid = state === 'loading' ? 'lineup-no-detail-loading' : 'lineup-no-detail';
  const chip = (side) => {
    const t = side === 'home' ? home : away;
    return `<div class="pt-tchip ct-tchip is-${side}${isBsb ? ' is-corner' : ''}" data-testid="court-team-${side}"><span class="pt-tlogo">${emblem(t.id, 18)}</span><span class="pt-tn">${esc(t.name || t.short || '')}</span></div>`;
  };
  return `<div class="pt-view" data-view="court" data-testid="court-lineup" data-sport="${esc(sport)}" data-empty="${esc(state)}" data-lineup-view="court">
    <div class="pt-board ct-board" data-testid="court-board" data-sport="${esc(sport)}" data-variant="${variant}" data-empty="${esc(state)}">
      <div class="pt-pitch ct-pitch is-${esc(sport)}" data-testid="court-surface" style="height:${geom.H}px">
        <svg class="pt-lines" viewBox="0 0 ${W} ${geom.H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${courtSvgOf(sport, geom.H)}</svg>
        ${chip('home')}${chip('away')}${courtScoreHtml(m, null, variant)}
        <div class="ct-empty" data-testid="${testid}">${esc(text)}</div>
      </div>
    </div>
  </div>`;
}
// 라인업 탭 — 실데이터 농구·배구·야구 코트/그라운드(진행 중·종료·예정). 상세가 없으면 코트 + 안내
function courtLineupHtml(m, fallbackState) {
  const d = detailOf(m.id);
  if (d && d.players) {
    const model = courtModelOf(m, d);
    if (model.total) {
      const view = footballLineupViewOf(m.id);
      const badge = courtStateBadge(m, model);
      const toggleLabel = model.sport === 'baseball' ? '그라운드' : (model.sport === 'hockey' ? '링크' : '코트');
      const toggle = `<div class="pt-tabs" role="tablist" aria-label="라인업 보기"><button type="button" class="pt-tab ${view === 'pitch' ? 'active' : ''}" role="tab" aria-selected="${view === 'pitch'}" data-act="lineup-view" data-view="pitch" data-match="${esc(m.id)}" data-testid="lineup-view-pitch">${toggleLabel}</button><button type="button" class="pt-tab ${view === 'table' ? 'active' : ''}" role="tab" aria-selected="${view === 'table'}" data-act="lineup-view" data-view="table" data-match="${esc(m.id)}" data-testid="lineup-view-table">대칭 표</button></div>`;
      const bar = `<div class="pt-bar"><div class="pt-state"><span class="pt-badge ${badge.cls}" data-testid="pitch-badge">${esc(badge.text)}</span>${badge.sub ? `<span class="pt-badge-sub" data-testid="pitch-badge-sub">${esc(badge.sub)}</span>` : ''}</div>${toggle}</div>`;
      if (view === 'table') {
        // v3.3.22 대칭 2열 그대로
        const tableHtml = symDetailLineupHtml(m, d) || '';
        return `<div class="pt-view" data-view="table" data-testid="court-lineup" data-sport="${esc(model.sport)}" data-total-players="${model.total}" data-lineup-view="table">${bar}${tableHtml}</div>`;
      }
      return `<div class="pt-view" data-view="court" data-testid="court-lineup" data-sport="${esc(model.sport)}" data-total-players="${model.total}" data-lineup-view="court" data-variant="${model.variant}">${bar}${courtBoardHtml(m, model)}</div>`;
    }
  }
  const loading = detailStateOf(m.id) === 'idle' && (m.sport === 'basketball' || m.sport === 'volleyball' || m.sport === 'hockey');
  return courtEmptyHtml(m, loading ? 'loading' : (fallbackState || 'nodetail'));
}
// 데모(실데이터 로드 실패 시에만): 자동 생성 로스터도 같은 코트로
function demoCourtLineupHtml(m, kind) {
  const hr = ROSTERS[m.homeId] || [];
  const ar = ROSTERS[m.awayId] || [];
  if (!hr.length && !ar.length) return courtEmptyHtml(m, 'upcoming');
  const sport = courtSportOf(m);
  // 데모 로스터에는 득점 기록이 없어 항상 A안(평점 배지 없음)으로 깐다
  const variant = 'A';
  const model = courtModelBuild(m, null, variant, hr.slice(), ar.slice(), false);
  const note = kind === 'finished' ? '* 데모 기준 라인업입니다.' : kind === 'live' ? '* 데모 시나리오 기준 라인업입니다.' : '* 데모 시나리오 기준 예상 라인업입니다.';
  return `<div class="pt-view" data-view="court" data-testid="court-lineup" data-sport="${esc(sport)}" data-demo="1" data-total-players="${hr.length + ar.length}">${courtBoardHtml(m, model)}<p class="lineup-note">${esc(note)}</p></div>`;
}

function realStatsRows(m) {
  if (m && m.real) {
    const d = detailOf(m.id);
    // v3.3.27 — 축구(ESPN) 종료 결과 탭 최종 통계: detail.team_stats 원문 전부 연결
    if (m.sport === 'football') {
      if (d && d.team_stats) return footballResultStatRows(d.team_stats);
    } else if (m.sport === 'basketball' || m.sport === 'volleyball' || m.sport === 'hockey') {
      if (d) return detailTeamStatsRows(d);
    }
  }
  if (m && m.live && Array.isArray(m.live.realStats)) return m.live.realStats;
  if (m && m.result && Array.isArray(m.result.stats)) return m.result.stats;
  return [];
}
function liveStatsRows(match, sim) {
  if (match.real) return { rows: realStatsRows(match), meta: `${SPORT_NAME[match.sport]}` };
  const ct = match.live.clockType;
  const NEUTRAL = NEUTRAL_STAT_NAMES;
  if (ct === 'football') {
    const min = Math.min(90, sim.clock / 60);
    const s = footballStatsAt(match.live.statsCheckpoints, min);
    const cc = cardCounts(sim.events);
    return {
      rows: [
        { name: '점유율', home: s.possession.home, away: s.possession.away, unit: '%', direct: true },
        { name: '슈팅', home: s.shots.home, away: s.shots.away },
        { name: '유효슈팅', home: s.shotsOnGoal.home, away: s.shotsOnGoal.away },
        { name: '코너킥', home: s.corners.home, away: s.corners.away },
        { name: '파울', home: s.fouls.home, away: s.fouls.away, neutral: true },
        { name: '경고', home: cc.homeY, away: cc.awayY, neutral: true },
        { name: '퇴장', home: cc.homeR, away: cc.awayR, neutral: true },
      ],
      meta: `진행 ${Math.min(90, Math.floor(min))}분`,
    };
  }
  const span = match.live.endClock - match.live.startClock || 1;
  const prog = Math.max(0, Math.min(1, (sim.clock - match.live.startClock) / span));
  const rows = (match.live.statsStart || []).map((r, i) => {
    const e = (match.live.statsEnd || [])[i] || r;
    return { name: r.name, home: Math.round(r.home + (e.home - r.home) * prog), away: Math.round(r.away + (e.away - r.away) * prog), neutral: NEUTRAL.has(r.name) };
  });
  return { rows, meta: `${SPORT_NAME[match.sport]} · 진행 중` };
}

// v2.8.2 — 우열이 아닌 중립 지표 (파울·경고·실책 등): 막대를 같은 중립 색으로
const NEUTRAL_STAT_NAMES = new Set(['파울', '경고', '퇴장', '실책', '볼넷', '범실', '상대 범실', '턴오버']);
function statRowsHtml(rows) {
  return `<div class="stat-rows">${rows
    .map((r) => {
      const h = Math.max(0, Math.round(Number(r.home) || 0));
      const a = Math.max(0, Math.round(Number(r.away) || 0));
      const unit = r.unit || '';
      // v3.1.6 — homeLabel/awayLabel 이 있으면 막대 수치(home/away)와 별개로 표시 문자열을 바꾼다 (예: 3점슛 17/49)
      const hTxt = r.homeLabel != null ? String(r.homeLabel) : `${esc(fmtNum(r.home))}${unit}`;
      const aTxt = r.awayLabel != null ? String(r.awayLabel) : `${esc(fmtNum(r.away))}${unit}`;
      // v2.8.2 — 0 : 0 항목은 두 개의 빈 막대 대신 깔끔한 빈 기준선 하나로
      if (h === 0 && a === 0) {
        return `<div class="stat-row is-zero" data-stat="${esc(r.name)}">
        <div class="stat-head"><span class="stat-val home">0${unit}</span><span class="stat-name">${esc(r.name)}</span><span class="stat-val away">0${unit}</span></div>
        <div class="bars bars-zero" aria-hidden="true"></div>
      </div>`;
      }
      let hw;
      let aw;
      // v3.3.59 — 자유투·3점슛처럼 성공률(pct) 기준 막대(#31: 성공률 높은 쪽이 더 길게)
      const pctMode = r.unit === '%' || r.pct === true;
      if (pctMode) {
        hw = Math.min(100, h);
        aw = Math.min(100, a);
      } else {
        const max = Math.max(h, a, 1);
        hw = Math.round((h / max) * 100);
        aw = Math.round((a / max) * 100);
      }
      // v2.8.2 — 파울·경고·퇴장·실책·볼넷 같은 중립 지표는 우열처럼 진한 색 대신 같은 중립 색 막대
      const neutral = !!r.neutral || NEUTRAL_STAT_NAMES.has(r.name);
      return `<div class="stat-row${neutral ? ' is-neutral' : ''}" data-stat="${esc(r.name)}">
        <div class="stat-head"><span class="stat-val home">${esc(hTxt)}</span><span class="stat-name">${esc(r.name)}</span><span class="stat-val away">${esc(aTxt)}</span></div>
        <div class="bars"><div class="bar-half home"><div class="bar-fill" style="width:${hw}%"></div></div><div class="bar-half away"><div class="bar-fill" style="width:${aw}%"></div></div></div>
      </div>`;
    })
    .join('')}</div>`;
}

// -----------------------------------------------------------------------------
// 14-b. v2.3 종목별 '핵심 스페셜 기록' — 순수 경기 기록·첫 기록 통계
//   · LIVE 경기방 '통계' 탭 + 종료 리포트 '최종 통계' 맨 위에 표시
//   · LiveSim 이벤트가 들어올 때마다 자동 재계산 (updateLiveDom)
//   · 이력에 없는 기록은 지어내지 않고 '-'·'미발생'으로 정직하게 표기
// -----------------------------------------------------------------------------
function statRowByName(stats, name) {
  const row = (stats || []).find((s) => s.name === name);
  return row ? { home: Number(row.home) || 0, away: Number(row.away) || 0 } : null;
}
function sideShort(match, side) {
  if (side === 'home') return TEAMS[match.homeId].short;
  if (side === 'away') return TEAMS[match.awayId].short;
  return '';
}
function firstGoalFromKeyPlayers(players) {
  let best = null;
  for (const p of players || []) {
    const line = String(p.line || '');
    const m = line.match(/(\d+)'/);
    if (!m || !/골/.test(line)) continue;
    const min = Number(m[1]);
    if (!best || min < best.min) best = { min, name: p.name, teamId: p.teamId, line };
  }
  return best;
}
// -----------------------------------------------------------------------------
// 14-c. v2.5.0 — 구간별 점수표 (period score strip)
//   · LIVE 경기방: 스코어보드 아래 · 경기판 위 2줄(홈/원정) 초슬림 스트립
//   · 종료 리포트: 경기 히어로 아래 같은 스트립
//   · 통계 탭 상단 · 종료 최종 통계: 팀명 + 구간별 숫자 상세 표
//   · LiveSim 이벤트가 들어오면 updateLiveDom 이 자동 갱신
// -----------------------------------------------------------------------------
function periodParseInning(label) {
  const mm = String(label || '').match(/(\d+)\s*회\s*(초|말)/);
  if (!mm) return null;
  return { inning: Number(mm[1]), half: mm[2] === '초' ? 'top' : 'bottom' };
}

// v3.3.45 — 축구 구간 점수표 폴백: Worker 가 periods:null 로 내려도 전반·후반을 실제 값으로 채운다
//   · 전반 진행/하프타임: 전반 = 현재 점수, 후반 = '-' (아직 안 온 숫자를 지어내지 않음)
//   · 후반 진행/종료: 문자 중계의 골 시각으로 전반(<=45' · 45+N 포함) 누적 점수를 구하고 후반 = 현재 − 전반 (0 미만은 0)
//   · 골 기록이 없을 때 0:0 이면 0/0, 점수가 있는데 근거가 없으면 '-' 그대로 (정직)
function fbClockMin(t) {
  const s = String(t == null ? '' : t).trim().replace(/\u2032/g, "'");
  if (!s) return null;
  const plus = /^(\d+)\s*'\s*\+\s*(\d+)\s*'?$/.exec(s);
  if (plus) return { base: Number(plus[1]), add: Number(plus[2]), first: Number(plus[1]) <= 45 };
  const mm = /^(\d+)\s*'?$/.exec(s);
  if (mm) return { base: Number(mm[1]), add: 0, first: Number(mm[1]) <= 45 };
  return null;
}
function fbLogMin(t) {
  const lab = footballMinLabel(t);
  const s = String(lab == null ? '' : lab).trim().replace(/\u2032/g, "'");
  if (!s) return null;
  const plus = /^(\d+)\s*\+\s*(\d+)\s*'?$/.exec(s);
  if (plus) return { base: Number(plus[1]), add: Number(plus[2]), first: Number(plus[1]) <= 45 };
  const mm = /^(\d+)\s*'?$/.exec(s);
  if (mm) return { base: Number(mm[1]), add: 0, first: Number(mm[1]) <= 45 };
  return null;
}
function fbHalfNow(m) {
  const st = effectiveStatus(m);
  if (st === 'finished') return '2H';
  const clockTxt = String(m.realClock || '').trim();
  const shortTxt = String(m.realStatusShort || '').trim().toUpperCase();
  if (isHalftimeClockText(clockTxt) || shortTxt === 'HT' || isHalftimeClockText(shortTxt)) return '1H';
  const pm = fbClockMin(clockTxt);
  if (pm) return pm.first ? '1H' : '2H';
  if (shortTxt === '1H') return '1H';
  if (shortTxt === '2H' || shortTxt === 'FT' || shortTxt === 'AET' || shortTxt === 'PEN' || shortTxt === 'ET') return '2H';
  if (/전반/.test(clockTxt)) return '1H';
  if (/후반/.test(clockTxt)) return '2H';
  const sec = Number((m.live && m.live.startClock) || 0);
  if (sec > 0) return sec <= 45 * 60 ? '1H' : '2H';
  return '';
}
function fbFallbackPeriods(m, score) {
  if (!m || m.sport !== 'football' || !score) return null;
  const finished = effectiveStatus(m) !== 'live';
  const half = fbHalfNow(m);
  if (!half) return null;
  const H = Number(score.home) || 0;
  const A = Number(score.away) || 0;
  const base = { labels: ['전반', '후반'], total: { home: H, away: A }, totalLabel: '합계', rhe: null };
  if (half === '1H' && !finished) {
    return { ...base, home: [H, null], away: [A, null], cur: 0 };
  }
  const d = detailOf(m.id);
  const log = d && Array.isArray(d.scoringLog) ? d.scoringLog : null;
  let seen = false;
  let h1 = 0;
  let a1 = 0;
  if (log) {
    for (const r of log) {
      if (!r || typeof r !== 'object') continue;
      const k = String(r.k || '');
      if (k !== 'goal' && k !== 'og') continue;
      if (r.hs == null || r.as == null) continue;
      const hs = Number(r.hs);
      const as = Number(r.as);
      if (!Number.isFinite(hs) || !Number.isFinite(as)) continue;
      const pm = fbLogMin(r.t);
      if (!pm) continue;
      seen = true;
      if (pm.first) { h1 = hs; a1 = as; }
    }
  }
  if (seen) {
    return { ...base, home: [h1, Math.max(0, H - h1)], away: [a1, Math.max(0, A - a1)], cur: finished ? -1 : 1 };
  }
  if (H === 0 && A === 0) {
    return { ...base, home: [0, 0], away: [0, 0], cur: finished ? -1 : 1 };
  }
  return null;
}

function periodData(m, sim) {
  const live = m.live || null;

  // ── v3.1.0 실데이터 진행 중 경기: API-Sports 스냅샷 구간 점수를 그대로 표시 ──
  if (live && sim && sim.real) {
    const rp = live.realPeriods;
    if (!rp || !Array.isArray(rp.labels)) {
      // v3.3.45 — ESPN 축구는 periods:null 로 내려온다 → 시계·문자 중계로 전반/후반 폴백
      if (m.sport === 'football') {
        const fb = fbFallbackPeriods(m, sim.score);
        if (fb) return fb;
      }
      return null;
    }
    // v3.3.41 — 라벨 열 수와 행 셀 수를 100% 일치시킨다 (진행 중 periods.home 이 짧게 와도 빈 구간은 null 셀)
    const lbLabels = rp.labels.slice();
    const lbPad = (arr) => lbLabels.map((_, i) => (Array.isArray(arr) && i < arr.length && arr[i] != null ? arr[i] : null));
    const out = {
      labels: lbLabels,
      home: lbPad(rp.home),
      away: lbPad(rp.away),
      cur: typeof rp.cur === 'number' ? rp.cur : -1,
      total: null,
      totalLabel: m.sport === 'volleyball' ? '세트' : '합계',
      rhe: rp.rhe || null,
    };
    if (m.sport === 'football' || m.sport === 'basketball' || m.sport === 'volleyball' || m.sport === 'hockey') out.total = { home: sim.score.home, away: sim.score.away };
    if (m.sport === 'baseball' && !out.rhe) { out.total = { home: sim.score.home, away: sim.score.away }; out.totalLabel = '득점'; }
    return out;
  }

  // ── 종료 경기(정적 결과) ──────────────────────────────────────────────
  if (!live || !sim) {
    const rp = m.result && m.result.periods;
    if (!rp) {
      // v3.3.45 — 종료 축구도 periods 가 없으면 문자 중계 골 시각으로 전반/후반 폴백
      if (m.sport === 'football' && m.result && m.result.score) {
        const fb = fbFallbackPeriods(m, m.result.score);
        if (fb) return fb;
      }
      return null;
    }
    // v3.3.41 — 종료 경기도 라벨 열 수에 맞춰 빈 구간을 null 셀로 고정
    const lbLabels2 = rp.labels.slice();
    const lbPad2 = (arr) => lbLabels2.map((_, i) => (Array.isArray(arr) && i < arr.length && arr[i] != null ? arr[i] : null));
    const out = {
      labels: lbLabels2,
      home: lbPad2(rp.home),
      away: lbPad2(rp.away),
      cur: -1,
      total: null,
      totalLabel: '합계',
      rhe: null,
    };
    if (m.sport === 'basketball' || m.sport === 'football' || m.sport === 'hockey') out.total = { ...m.result.score };
    if (m.sport === 'volleyball') { out.total = { ...m.result.score }; out.totalLabel = '세트'; }
    if (m.sport === 'baseball') {
      const hits = statRowByName(m.result.stats, '안타') || { home: 0, away: 0 };
      const errs = statRowByName(m.result.stats, '실책') || { home: 0, away: 0 };
      out.rhe = { home: [m.result.score.home, hits.home, errs.home], away: [m.result.score.away, hits.away, errs.away] };
    }
    return out;
  }

  const ct = live.clockType;

  // ── 축구: 전반 · 후반 + 합계 ──────────────────────────────────────────
  if (ct === 'football') {
    let h1 = 0, a1 = 0, h2 = 0, a2 = 0;
    for (const ev of sim.events) {
      if (ev.type !== EVENT.GOAL || ev.detail === 'missed_penalty') continue;
      if (ev.side !== 'home' && ev.side !== 'away') continue;
      const min = ev.minute == null ? 0 : Number(ev.minute);
      const side = ev.detail === 'own' ? (ev.side === 'home' ? 'away' : 'home') : ev.side;
      if (min <= 45) { if (side === 'home') h1 += 1; else a1 += 1; }
      else { if (side === 'home') h2 += 1; else a2 += 1; }
    }
    const secondOn = sim.finished || sim.clock > 45 * 60;
    return {
      labels: ['전반', '후반'],
      home: [h1, secondOn ? h2 : null],
      away: [a1, secondOn ? a2 : null],
      cur: sim.finished ? -1 : (sim.clock <= 45 * 60 ? 0 : 1),
      total: { home: sim.score.home, away: sim.score.away },
      totalLabel: '합계',
      rhe: null,
    };
  }

  // ── 농구: 1Q·2Q·3Q·4Q (+OT) + 합계 ────────────────────────────────────
  if (ct === 'basketball') {
    const QT = 12 * 60;
    const ends = {};
    (live.anchorQuarters || []).forEach((q, i) => { if (q) ends[i + 1] = q; });
    for (const ev of sim.events) {
      if ((ev.type === 'QuarterEnd' || ev.type === 'FullTime') && ev.quarter && ev.scoreAfter) ends[ev.quarter] = ev.scoreAfter;
    }
    const maxQ = Math.max(4, ...Object.keys(ends).map(Number));
    const curClock = sim.finished ? live.endClock : sim.clock;
    const curQ = Math.min(maxQ, Math.max(1, Math.floor(Math.max(0, curClock - 1) / QT) + 1));
    const labels = [], home = [], away = [];
    let ph = 0, pa = 0, cur = -1;
    for (let q = 1; q <= maxQ; q++) {
      labels.push(q <= 4 ? `${q}Q` : q === 5 ? 'OT' : `OT${q - 4}`);
      if (ends[q]) { home.push(ends[q].home - ph); away.push(ends[q].away - pa); ph = ends[q].home; pa = ends[q].away; }
      else if (!sim.finished && q === curQ) { home.push(Math.max(0, sim.score.home - ph)); away.push(Math.max(0, sim.score.away - pa)); cur = q - 1; ph = sim.score.home; pa = sim.score.away; }
      else { home.push(null); away.push(null); }
    }
    return { labels, home, away, cur, total: { home: sim.score.home, away: sim.score.away }, totalLabel: '합계', rhe: null };
  }

  // ── 배구: 1S~5S + 세트 합계 ───────────────────────────────────────────
  if (ct === 'volleyball') {
    const finals = {};
    (live.anchorSetScores || []).forEach((sc, i) => { if (sc) finals[i + 1] = sc; });
    for (const ev of sim.events) {
      if (ev.type === 'SetEnd' && ev.setNo && ev.setPoints) finals[ev.setNo] = ev.setPoints;
    }
    const labels = ['1S', '2S', '3S', '4S', '5S'];
    const home = [], away = [];
    let cur = -1;
    const si = sim.finished ? null : sim.setInfo;
    for (let st = 1; st <= 5; st++) {
      if (finals[st]) { home.push(finals[st].home); away.push(finals[st].away); }
      else if (si && si.setNo === st) { home.push(si.home); away.push(si.away); cur = st - 1; }
      else { home.push(null); away.push(null); }
    }
    return { labels, home, away, cur, total: { home: sim.score.home, away: sim.score.away }, totalLabel: '세트', rhe: null };
  }

  // ── 야구: 1~9회 (+연장) + R·H·E ──────────────────────────────────────
  if (ct === 'baseball') {
    const base = live.anchorInningRuns || { home: [], away: [] };
    const home = [], away = [];
    for (let i = 0; i < 9; i++) { home.push(base.home[i] != null ? base.home[i] : null); away.push(base.away[i] != null ? base.away[i] : null); }
    let lastH = base.home.reduce((acc, v) => acc + (v || 0), 0);
    let lastA = base.away.reduce((acc, v) => acc + (v || 0), 0);
    let maxInn = 9;
    for (const ev of sim.events) {
      const pin = periodParseInning(ev.inningLabel);
      if (!pin) continue;
      if (pin.inning > maxInn) maxInn = pin.inning;
      if (!ev.scoreAfter) continue;
      const dh = ev.scoreAfter.home - lastH;
      const da = ev.scoreAfter.away - lastA;
      if (dh) home[pin.inning - 1] = (home[pin.inning - 1] || 0) + dh;
      if (da) away[pin.inning - 1] = (away[pin.inning - 1] || 0) + da;
      lastH = ev.scoreAfter.home; lastA = ev.scoreAfter.away;
    }
    for (let i = 9; i < maxInn; i++) { home.push(null); away.push(null); }
    const curPin = sim.finished ? null : periodParseInning(sim.inning);
    if (sim.finished) {
      for (let i = 0; i < maxInn - 1; i++) { if (home[i] == null) home[i] = 0; if (away[i] == null) away[i] = 0; }
    } else if (curPin) {
      for (let i = 0; i < curPin.inning - 1; i++) { if (home[i] == null) home[i] = 0; if (away[i] == null) away[i] = 0; }
      if (curPin.half === 'bottom') {
        if (away[curPin.inning - 1] == null) away[curPin.inning - 1] = 0; // 초(원정) 끝 → 0
        if (home[curPin.inning - 1] == null) home[curPin.inning - 1] = 0; // 진행 중인 말(홈) = 현재 0점부터
      } else {
        if (home[curPin.inning - 2] == null && curPin.inning > 1) home[curPin.inning - 2] = 0;
        if (away[curPin.inning - 1] == null) away[curPin.inning - 1] = 0;
      }
    }
    const labels = [];
    for (let i = 1; i <= maxInn; i++) labels.push(String(i));
    const stats = liveStatsRows(m, sim).rows;
    const hits = statRowByName(stats, '안타') || { home: 0, away: 0 };
    const errs = statRowByName(stats, '실책') || { home: 0, away: 0 };
    return {
      labels,
      home,
      away,
      cur: curPin ? curPin.inning - 1 : -1,
      total: null,
      totalLabel: 'R · H · E',
      rhe: { home: [sim.score.home, hits.home, errs.home], away: [sim.score.away, hits.away, errs.away] },
    };
  }
  return null;
}

function periodSig(pd) {
  if (!pd) return '';
  return JSON.stringify([pd.labels, pd.home, pd.away, pd.cur, pd.total, pd.rhe]);
}

function periodCell(v) {
  return v == null ? '-' : String(v);
}

function periodStripHtml(m, sim) {
  const pd = periodData(m, sim);
  if (!pd) return '';
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const isBase = !!pd.rhe;
  const cols = `minmax(46px, 0.9fr) repeat(${pd.labels.length}, minmax(24px, 0.62fr))` + (isBase ? '' : ' minmax(36px, 0.7fr)');
  const head = ['<span class="ps-h ps-team-h"></span>']
    .concat(pd.labels.map((l, i) => `<span class="ps-h${pd.cur === i ? ' is-cur' : ''}" data-i="${i}">${esc(l)}</span>`))
    .concat(isBase ? [] : [`<span class="ps-h ps-h-total">${esc(pd.totalLabel || '합계')}</span>`])
    .join('');
  const rowHtml = (side, team, arr, total) => [`<span class="ps-team ${side}"><i class="ps-dot"></i><b class="ps-team-n" title="${esc(team.name || team.short)}">${esc(team.short)}</b></span>`]
    .concat(pd.labels.map((_, i) => { const v = i < arr.length ? arr[i] : null; return `<span class="ps-n${v == null ? ' is-empty' : ''}" data-side="${side}" data-i="${i}">${periodCell(v)}</span>`; }))
    .concat(total == null ? [] : [`<span class="ps-n ps-total" data-side="${side}" data-total="1">${total}</span>`])
    .join('');
  const rowH = rowHtml('home', h, pd.home, isBase ? null : (pd.total ? pd.total.home : '-'));
  const rowA = rowHtml('away', a, pd.away, isBase ? null : (pd.total ? pd.total.away : '-'));
  let rhe = '';
  if (isBase) {
    rhe = `<div class="ps-rhe" data-testid="period-rhe">
      <div class="ps-rhe-row ps-rhe-head"><span>R</span><span>H</span><span>E</span></div>
      <div class="ps-rhe-row">${pd.rhe.home.map((v) => `<span class="ps-rhe-n">${periodCell(v)}</span>`).join('')}</div>
      <div class="ps-rhe-row">${pd.rhe.away.map((v) => `<span class="ps-rhe-n">${periodCell(v)}</span>`).join('')}</div>
    </div>`;
  }
  return `<section class="period-strip" id="periodStrip" data-testid="period-strip" data-sport="${esc(m.sport)}" data-ct="${esc(m.live ? m.live.clockType : m.sport)}" data-sig="${esc(periodSig(pd))}">
    <div class="ps-scroll" data-testid="period-scroll"><div class="ps-grid" style="--ps-cols:${cols};">${head}${rowH}${rowA}</div></div>
    ${rhe}
  </section>`;
}

function periodDetailHtml(m, sim) {
  const pd = periodData(m, sim);
  if (!pd) return '';
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const isBase = !!pd.rhe;
  // v3.1.6 — 360px에서도 스크롤 없이 팀명 + 구간 + 합계가 한눈에 보이게: 팀명 열을 넓히고 숫자 열은 fr 로 수축
  //   (야구는 이닝이 9개+ R·H·E 라 기존과 같이 가로 스크롤 유지 · CSS .period-detail[data-sport=baseball] .pd-grid)
  const cols = isBase
    ? `minmax(54px, 1.1fr) repeat(${pd.labels.length}, minmax(24px, 0.7fr)) repeat(3, minmax(22px, 0.6fr))`
    : `minmax(86px, 1.45fr) repeat(${pd.labels.length}, minmax(22px, 0.58fr)) minmax(36px, 0.72fr)`;
  const head = ['<span class="pd-h pd-team-h">팀</span>']
    .concat(pd.labels.map((l, i) => `<span class="pd-h${pd.cur === i ? ' is-cur' : ''}" data-i="${i}">${esc(l)}</span>`))
    .concat(isBase ? ['<span class="pd-h pd-h-total">R</span>', '<span class="pd-h pd-h-total">H</span>', '<span class="pd-h pd-h-total">E</span>'] : [`<span class="pd-h pd-h-total">${esc(pd.totalLabel || '합계')}</span>`])
    .join('');
  const rheArr = (side) => (isBase ? pd.rhe[side].map((v, k) => `<span class="pd-n pd-rhe" data-side="${side}" data-rhe="${k}">${periodCell(v)}</span>`).join('') : `<span class="pd-n pd-total" data-side="${side}">${pd.total ? pd.total[side] : '-'}</span>`);
  const rowHtml = (side, team, arr) => `<span class="pd-team ${side}">${emblem(team.id, 16)}<b>${esc(team.short)}</b></span>`
    + pd.labels.map((_, i) => { const v = i < arr.length ? arr[i] : null; return `<span class="pd-n${v == null ? ' is-empty' : ''}" data-side="${side}" data-i="${i}">${periodCell(v)}</span>`; }).join('')
    + rheArr(side);
  return `<div class="period-detail" data-testid="period-detail" data-sport="${esc(m.sport)}">
    <div class="pd-head"><h3>구간별 점수</h3><span class="sub">${isBase ? '이닝별 득점 · R(득점) · H(안타) · E(실책)' : (m.sport === 'volleyball' ? '세트별 점수 · 세트 합계' : '구간별 득점 · 합계')}</span></div>
    <div class="pd-scroll"><div class="pd-grid" style="--pd-cols:${cols};">${head}${rowHtml('home', h, pd.home)}${rowHtml('away', a, pd.away)}</div></div>
  </div>`;
}

function specialRecords(match, sim) {
  const h = TEAMS[match.homeId];
  const a = TEAMS[match.awayId];
  const out = [];
  const add = (key, label, value, sub) => out.push({ key, label, value: value == null || value === '' ? '-' : String(value), sub: sub || '' });
  const events = sim ? sim.events : [];
  const res = match.result || null;
  const rstats = res ? res.stats : null;
  const partialLedger = !!(sim && match.live && match.live.clockType !== 'football'); // 축구 외 종목은 중계 이벤트가 경기 도중부터 기록됨
  const none = (key, label) => add(key, label, partialLedger ? '-' : '미발생', partialLedger ? '중계 기록 없음' : '기록 없음');

  if (match.sport === 'football') {
    // 1) 코너킥 합계 (홈·원정)
    let corners = null;
    if (sim && match.live && match.live.statsCheckpoints) {
      const s = footballStatsAt(match.live.statsCheckpoints, Math.min(90, sim.clock / 60));
      if (s && s.corners) corners = { home: s.corners.home, away: s.corners.away };
    }
    if (!corners && rstats) corners = statRowByName(rstats, '코너킥');
    if (corners) add('corners', '코너킥 합계', `${corners.home} : ${corners.away}`, `${h.short} ${corners.home} · ${a.short} ${corners.away}`);
    else add('corners', '코너킥 합계', '-', '기록 없음');

    // 2) 첫 골
    const goals = events.filter((ev) => ev.type === EVENT.GOAL && ev.detail !== 'missed_penalty');
    if (goals.length) {
      const ev = goals[0];
      const scorerSide = ev.detail === 'own' ? (ev.side === 'home' ? 'away' : 'home') : ev.side;
      add('first-goal', '첫 골', `${minuteLabel(ev)} ${ev.player || ''}`.trim(), `${sideShort(match, scorerSide)}${ev.assist ? ` · 도움 ${ev.assist}` : ''}`);
    } else if (res && res.keyPlayers) {
      const fg = firstGoalFromKeyPlayers(res.keyPlayers);
      if (fg) add('first-goal', '첫 골', `${fg.min}' ${fg.name}`, `${TEAMS[fg.teamId].short} · ${fg.line.replace(/^\d+'\s*/, '')}`);
      else add('first-goal', '첫 골', '-', '득점 기록 없음');
    } else if (sim && sim.finished) {
      add('first-goal', '첫 골', '미발생', '무득점');
    } else {
      add('first-goal', '첫 골', '미발생', '아직 골 없음');
    }

    // 3) 첫 코너킥 — 체크포인트 사이 구간에서 처음 증가한 시점과 팀
    let firstCorner = null;
    if (sim && match.live && match.live.statsCheckpoints) {
      const maxMin = Math.min(90, sim.clock / 60);
      let prev = null;
      for (const cp of match.live.statsCheckpoints) {
        if (cp.minute > maxMin) break;
        const tot = cp.corners.home + cp.corners.away;
        const prevTot = prev ? prev.corners.home + prev.corners.away : 0;
        if (tot > 0 && prevTot === 0) {
          const dh = cp.corners.home - (prev ? prev.corners.home : 0);
          const da = cp.corners.away - (prev ? prev.corners.away : 0);
          const side = dh > 0 && da === 0 ? 'home' : da > 0 && dh === 0 ? 'away' : null;
          firstCorner = { minute: cp.minute, side };
          break;
        }
        prev = cp;
      }
    }
    if (firstCorner) add('first-corner', '첫 코너킥', `${firstCorner.minute}분 무렵`, firstCorner.side ? sideShort(match, firstCorner.side) : '양 팀');
    else add('first-corner', '첫 코너킥', '-', '기록 없음');

    // 4) 첫 경고(카드)
    const cards = events.filter((ev) => ev.type === EVENT.CARD);
    if (cards.length) {
      const ev = cards[0];
      const kind = ev.detail === 'red' ? '퇴장' : ev.detail === 'second_yellow' ? '경고 누적 퇴장' : '경고';
      add('first-card', '첫 경고', `${minuteLabel(ev)} ${ev.player || ''}`.trim(), `${sideShort(match, ev.side)} · ${kind}`);
    } else if (rstats && statRowByName(rstats, '경고')) {
      const c = statRowByName(rstats, '경고');
      add('first-card', '첫 경고', '-', `경고 ${h.short} ${c.home} · ${a.short} ${c.away}`);
    } else {
      none('first-card', '첫 경고');
    }

    // 5) 전반 점수
    if (sim) {
      const half = events.find((ev) => ev.type === EVENT.HALF);
      if (half || sim.clock >= 45 * 60 || sim.finished) {
        let hh = 0;
        let aa = 0;
        for (const ev of goals) {
          if (ev.minute == null || ev.minute > 45) continue;
          if (ev.detail === 'own') {
            if (ev.side === 'home') aa += 1;
            else hh += 1;
          } else if (ev.side === 'home') hh += 1;
          else if (ev.side === 'away') aa += 1;
        }
        add('half-score', '전반 점수', `${hh} : ${aa}`, `${h.short} · ${a.short}`);
      } else {
        add('half-score', '전반 점수', '-', '전반 진행 중');
      }
    } else {
      add('half-score', '전반 점수', '-', '이벤트 기록 없음');
    }
    return out;
  }

  if (match.sport === 'basketball') {
    // 1) 첫 3점슛
    const b3 = events.find((ev) => ev.type === 'Basket3');
    if (b3) add('first-three', '첫 3점슛', b3.player || '-', `${sideShort(match, b3.side)} · ${basketballClock(b3.at || 0)}`);
    else if (rstats) {
      const t3 = statRowByName(rstats, '3점슛 성공');
      add('first-three', '첫 3점슛', '-', t3 ? `3점슛 성공 ${h.short} ${t3.home} · ${a.short} ${t3.away}` : '이벤트 기록 없음');
    } else none('first-three', '첫 3점슛');

    // 2) 첫 2점/득점
    const firstScore = events.find((ev) => ['Basket2', 'Basket3', 'FreeThrow'].includes(ev.type));
    if (firstScore) add('first-score', '첫 득점', firstScore.player || '-', `${sideShort(match, firstScore.side)} · ${basketballClock(firstScore.at || 0)}`);
    else none('first-score', '첫 득점');

    // 3) 1쿼터 점수 — 1쿼터 종료 이벤트 · anchorQuarters(중계 시작 시점 이전 종료분) · 종료 경기 periods 순서로 찾는다
    const q1ev = events.find((ev) => ev.type === 'QuarterEnd' && Number(ev.quarter) === 1);
    const anchorQ1 = sim && match.live && Array.isArray(match.live.anchorQuarters) && match.live.anchorQuarters[0] ? match.live.anchorQuarters[0] : null;
    const rpQ1 = res && res.periods && Array.isArray(res.periods.home) && res.periods.home[0] != null && res.periods.away[0] != null ? { home: res.periods.home[0], away: res.periods.away[0] } : null;
    const q1 = q1ev && q1ev.scoreAfter ? q1ev.scoreAfter : anchorQ1 || rpQ1;
    if (q1) add('q1-score', '1쿼터 점수', `${q1.home} : ${q1.away}`, `${h.short} · ${a.short}`);
    else add('q1-score', '1쿼터 점수', '-', '1쿼터 기록 없음');

    // 4) 최다 리드 (이벤트 스코어 스냅샷 기준) / 종료 정적 데이터는 최종 점수차
    const scored = events.filter((ev) => ev.scoreAfter);
    if (scored.length) {
      let bestHome = { diff: 0, at: null };
      let bestAway = { diff: 0, at: null };
      for (const ev of scored) {
        const d = ev.scoreAfter.home - ev.scoreAfter.away;
        if (d > bestHome.diff) bestHome = { diff: d, at: ev.at };
        if (-d > bestAway.diff) bestAway = { diff: -d, at: ev.at };
      }
      if (sim && sim.clock != null) {
        const d = sim.score.home - sim.score.away;
        if (d > bestHome.diff) bestHome = { diff: d, at: sim.clock };
        if (-d > bestAway.diff) bestAway = { diff: -d, at: sim.clock };
      }
      if (bestHome.diff === 0 && bestAway.diff === 0) add('max-lead', '최다 리드', '-', '리드 없음');
      else if (bestHome.diff >= bestAway.diff) add('max-lead', '최다 리드', `${h.short} +${bestHome.diff}`, bestHome.at != null && bestHome.diff > 0 ? basketballClock(bestHome.at) : '');
      else add('max-lead', '최다 리드', `${a.short} +${bestAway.diff}`, bestAway.at != null && bestAway.diff > 0 ? basketballClock(bestAway.at) : '');
    } else if (res && res.score) {
      const d = res.score.home - res.score.away;
      if (d === 0) add('max-lead', '점수차', '0', '동점');
      else if (d > 0) add('max-lead', '점수차', `${h.short} +${d}`, `${res.score.home} : ${res.score.away}`);
      else add('max-lead', '점수차', `${a.short} +${-d}`, `${res.score.home} : ${res.score.away}`);
    } else add('max-lead', '최다 리드', '-', '기록 없음');

    // 5) 작전타임 사용
    if (sim) {
      const toHome = events.filter((ev) => ev.type === 'Timeout' && ev.side === 'home').length;
      const toAway = events.filter((ev) => ev.type === 'Timeout' && ev.side === 'away').length;
      add('timeouts', '작전타임 사용', `${toHome} : ${toAway}`, `${h.short} · ${a.short}`);
    } else {
      add('timeouts', '작전타임 사용', '-', '이벤트 기록 없음');
    }
    return out;
  }

  if (match.sport === 'baseball') {
    // 1) 5이닝 점수 — 이닝별 득점표(periodData) 또는 종료 경기 periods에서 1~5회 합계를 계산
    let i5 = null;
    if (sim) {
      const pd5 = periodData(match, sim);
      if (pd5 && pd5.labels.length >= 5 && pd5.home.slice(0, 5).every((v) => v != null) && pd5.away.slice(0, 5).every((v) => v != null)) {
        i5 = { home: pd5.home.slice(0, 5).reduce((x, y) => x + y, 0), away: pd5.away.slice(0, 5).reduce((x, y) => x + y, 0) };
      }
    }
    if (!i5 && res && res.periods && res.periods.home && res.periods.home.length >= 5 && res.periods.home.slice(0, 5).every((v) => v != null) && res.periods.away.slice(0, 5).every((v) => v != null)) {
      i5 = { home: res.periods.home.slice(0, 5).reduce((x, y) => x + y, 0), away: res.periods.away.slice(0, 5).reduce((x, y) => x + y, 0) };
    }
    if (i5) add('inning5', '5이닝 점수', `${i5.home} : ${i5.away}`, `${h.short} · ${a.short} (5회 종료)`);
    else add('inning5', '5이닝 점수', '-', '이닝별 기록 없음');

    // 2) 첫 볼넷
    const walk = events.find((ev) => ev.type === 'Walk');
    if (walk) add('first-walk', '첫 볼넷', walk.player || '-', `${walk.inningLabel || ''} · ${sideShort(match, walk.side)}`.trim());
    else if (sim) none('first-walk', '첫 볼넷');
    else add('first-walk', '첫 볼넷', '-', rstats && statRowByName(rstats, '볼넷') ? `볼넷 ${h.short} ${statRowByName(rstats, '볼넷').home} · ${a.short} ${statRowByName(rstats, '볼넷').away}` : '이벤트 기록 없음');

    // 3) 첫 안타
    const hit = events.find((ev) => ev.type === 'Hit');
    if (hit) add('first-hit', '첫 안타', hit.player || '-', `${hit.inningLabel || ''} · ${sideShort(match, hit.side)}`.trim());
    else if (sim) none('first-hit', '첫 안타');
    else add('first-hit', '첫 안타', '-', rstats && statRowByName(rstats, '안타') ? `안타 ${h.short} ${statRowByName(rstats, '안타').home} · ${a.short} ${statRowByName(rstats, '안타').away}` : '이벤트 기록 없음');

    // 4) 첫 득점
    const run = events.find((ev) => ['Hit', 'Homerun', 'Run'].includes(ev.type) && Number(ev.points) > 0);
    if (run) add('first-run', '첫 득점', `${run.player || ''} ${run.points || 1}타점`.trim(), `${run.inningLabel || ''} · ${sideShort(match, run.side)}`.trim());
    else if (sim) none('first-run', '첫 득점');
    else add('first-run', '첫 득점', '-', '이벤트 기록 없음');

    // 5) 홈런 합계
    if (sim) {
      const hrH = events.filter((ev) => ev.type === 'Homerun' && ev.side === 'home').reduce((n, ev) => n + (Number(ev.points) ? 1 : 0), 0);
      const hrA = events.filter((ev) => ev.type === 'Homerun' && ev.side === 'away').reduce((n, ev) => n + (Number(ev.points) ? 1 : 0), 0);
      add('homeruns', '홈런 합계', `${hrH} : ${hrA}`, `${h.short} · ${a.short}`);
    } else {
      const hr = rstats ? statRowByName(rstats, '홈런') : null;
      if (hr) add('homeruns', '홈런 합계', `${hr.home} : ${hr.away}`, `${h.short} · ${a.short}`);
      else add('homeruns', '홈런 합계', '-', '기록 없음');
    }
    return out;
  }

  // 배구 (volleyball)
  const rallies = events.filter((ev) => ev.type === 'Rally');
  const ace = rallies.find((ev) => ev.detail === 'ace');
  if (ace) add('first-ace', '첫 서브에이스', ace.player || '-', `${ace.setNo}세트 ${ace.setPoints ? `${ace.setPoints.home}-${ace.setPoints.away}` : ''} · ${sideShort(match, ace.side)}`.trim());
  else if (sim) none('first-ace', '첫 서브에이스');
  else add('first-ace', '첫 서브에이스', '-', rstats && statRowByName(rstats, '서브 에이스') ? `서브 에이스 ${h.short} ${statRowByName(rstats, '서브 에이스').home} · ${a.short} ${statRowByName(rstats, '서브 에이스').away}` : '이벤트 기록 없음');

  const block = rallies.find((ev) => ev.detail === 'block');
  if (block) add('first-block', '첫 블로킹', block.player || '-', `${block.setNo}세트 ${block.setPoints ? `${block.setPoints.home}-${block.setPoints.away}` : ''} · ${sideShort(match, block.side)}`.trim());
  else if (sim) none('first-block', '첫 블로킹');
  else add('first-block', '첫 블로킹', '-', rstats && statRowByName(rstats, '블로킹') ? `블로킹 ${h.short} ${statRowByName(rstats, '블로킹').home} · ${a.short} ${statRowByName(rstats, '블로킹').away}` : '이벤트 기록 없음');

  // 세트별 선취점 — 세트 첫 랠리(스코어 1-0/0-1)부터 기록된 세트만
  const setFirst = {};
  for (const ev of rallies) {
    if (!ev.setPoints) continue;
    const sp = ev.setPoints.home + ev.setPoints.away;
    if (sp === 1 && ev.setNo != null && setFirst[ev.setNo] == null) setFirst[ev.setNo] = ev.side;
  }
  const setNos = Object.keys(setFirst).map(Number).sort((x, y) => x - y);
  if (setNos.length) {
    const first = setNos[0];
    const rest = setNos.slice(1).map((s) => `${s}세트 ${sideShort(match, setFirst[s])}`).join(' · ');
    add('set-first', '세트별 선취점', `${first}세트 ${sideShort(match, setFirst[first])}`, rest || '기록된 세트 기준');
  } else {
    add('set-first', '세트별 선취점', '-', '세트 첫 점수 기록 없음');
  }

  if (sim) add('set-score', '세트 스코어', `${sim.score.home} : ${sim.score.away}`, `${h.short} · ${a.short}`);
  else if (res && res.score) add('set-score', '세트 스코어', `${res.score.home} : ${res.score.away}`, `${h.short} · ${a.short}`);
  else add('set-score', '세트 스코어', '-', '기록 없음');
  return out;
}

function specialRecordsHtml(match, sim) {
  // v2.6.0 — 값이 '-'인 빈 항목은 숨긴다 (기록이 있는 항목만 보여 주고, 전부 없으면 안내 문구)
  const all = specialRecords(match, sim);
  const items = all.filter((it) => it.value !== '-' && String(it.value).trim() !== '');
  const scope = sim && !sim.finished ? '중계 기록 기준' : '경기 기록 기준';
  return `<div class="special-block" data-testid="special-records" data-sport="${esc(match.sport)}" data-total="${items.length}">
    <div class="special-head"><h3>핵심 스페셜 기록</h3><span class="sub">${scope}${items.length < all.length ? ` · ${all.length}개 중 ${items.length}개 기록` : ''}</span></div>
    ${items.length
      ? `<div class="special-grid">${items
          .map((it) => `<div class="special-card" data-testid="special-${esc(it.key)}" data-key="${esc(it.key)}">
      <span class="sp-label">${esc(it.label)}</span>
      <strong class="sp-value">${esc(it.value)}</strong>
      <span class="sp-sub">${esc(it.sub || '')}</span>
    </div>`)
          .join('')}</div>`
      : '<div class="empty-card" data-testid="special-empty">아직 집계된 기록이 없어요. 중계가 진행되면 자동으로 채워집니다.</div>'}
  </div>`;
}

function timelineHtml(m) {
  const sim = simStore[m.id];
  if (!sim || !sim.events.length) return '<li class="tl-empty">아직 기록된 이벤트가 없어요. 경기가 시작되면 여기에 표시됩니다.</li>';
  return sim.events
    .slice()
    .reverse()
    .map((ev) => {
      const t = sportTimeline(m.live.clockType, ev);
      const sideName = ev.side === 'home' ? TEAMS[m.homeId].short : ev.side === 'away' ? TEAMS[m.awayId].short : '';
      const iconName = ['ball', 'card', 'swap', 'flag', 'play'].includes(t.icon) ? t.icon : 'dot';
      return `<li class="tl-item ${esc(t.kind || 'system')}">
        <span class="tl-min">${esc(t.minute || '')}</span>
        <span class="tl-ico">${ico(iconName, 14)}</span>
        <div class="tl-body"><div class="tl-text">${esc(t.text)}</div>${sideName ? `<div class="tl-side">${esc(sideName)}</div>` : ''}</div>
      </li>`;
    })
    .join('');
}

function liveFeedHtml(sim) {
  const items = sim.feed.filter((it) => it.kind !== 'fan' || !state.blockedUsers.includes(it.user));
  if (!items.length) return '<div class="empty">아직 중계가 없어요. 잠시만 기다려 주세요.</div>';
  return items.map(feedItemHtml).join('');
}

// v2.6.0 — 응원톡 탭 숫자 = 실제 화면에 보이는 응원톡 메시지(팬 + 내 메시지, 차단 제외) 수
function chatVisibleCount(sim) {
  if (!sim) return 0;
  return sim.feed.filter((it) => (it.kind === 'fan' || it.kind === 'me') && !(it.kind === 'fan' && state.blockedUsers.includes(it.user))).length;
}
// v2.7.0 — 탭에 보이는 숫자와 접근성 이름(aria-label)을 같은 값으로 계속 맞춘다
function syncChatCount(sim) {
  const n = chatVisibleCount(sim);
  const cnt = $('chatCount');
  if (cnt) cnt.textContent = String(n);
  const tabBtn = document.querySelector('[data-testid="live-tab-chat"]');
  if (tabBtn) tabBtn.setAttribute('aria-label', `응원톡 ${n}`);
  return n;
}

// v2.5.2 — 통계 탭 내용(구간별 상세 표 · 핵심 스페셜 기록 · 비교 바). 바뀔 때만 다시 그린다.
// v2.6.0 — 구간별 점수는 상단 periodStrip 한 곳으로 통일 (통계 탭 상세 표 중복 제거)
function statsBodyHtml(m, sim) {
  if (m.real) {
    const rows = realStatsRows(m);
    const meta = sim ? `${SPORT_NAME[m.sport]} · 진행 중` : `${SPORT_NAME[m.sport]} · 경기 종료`;
    return `<div class="stats-meta"><span><b>${esc(m.venue || m.leagueName)}</b></span><span>${esc(meta)}</span></div>${rows.length ? statRowsHtml(rows) : realDetailNoteHtml(m, 'real-no-stats')}`;
  }
  const stats = liveStatsRows(m, sim);
  return `<div class="stats-meta"><span><b>${esc(m.venue)}</b></span><span>${esc(stats.meta)}</span></div>${specialRecordsHtml(m, sim)}${statRowsHtml(stats.rows)}`;
}
function statsBodySig(m, sim) {
  if (m.real) {
    const rows = realStatsRows(m);
    const d = detailOf(m.id);
    return hashStr([periodSig(periodData(m, sim)), rows.map((r) => `${r.home}-${r.away}`).join(','), d ? `${d.updated_at}|${detailStateOf(m.id)}` : detailStateOf(m.id)].join('#'));
  }
  const pd = periodData(m, sim);
  const sr = specialRecords(m, sim)
    .map((it) => `${it.key}:${it.value}|${it.sub}`)
    .join(';');
  const stats = liveStatsRows(m, sim);
  const rr = stats.rows.map((r) => `${r.home}-${r.away}`).join(',');
  return hashStr([periodSig(pd), sr, rr, stats.meta].join('#'));
}

// v3.3.17 — 경기 상세 상단 상태 알약: 하프타임 휴식이면 '하프타임' (LIVE 대신)
function liveStateText(m, sim) {
  if (sim && sim.finished) return '경기 종료';
  if (isHalftimeMatch(m, null)) return HALFTIME_LABEL;
  return 'LIVE';
}
function liveScoreboardHtml(m, sim) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  // v3.3.0 — 팀 순위(실데이터)만 표시 · 응원 투표 바·응원방 접속자 수 제거
  const hs = teamStandingSummary(h);
  const as = teamStandingSummary(a);
  return `<section class="scoreboard mh-live is-${esc(m.sport)}" data-sport="${esc(m.sport)}" data-testid="live-scoreboard" data-real="${m.real ? '1' : '0'}" data-sync-pending="${sim.sync ? sim.sync.pending() : 0}">
    <div class="mh-live-top">
      <span class="match-hero-eyebrow">${leagueLabelHtml(m)}</span>
      <span class="sb-sync" id="liveSync" data-testid="live-sync" hidden></span>
      <span class="mh-live-pill" id="livePill"><i class="dot"></i><span id="liveState">${esc(liveStateText(m, sim))}</span></span>
    </div>
    <div class="sb-row">
      <div class="sb-team"><span class="sb-emblem">${emblem(m.homeId, 30)}</span><strong>${esc(h.short)}</strong>${hs ? `<em class="sb-rank" data-testid="sb-rank-home">${hs.rank}위</em>` : ''}</div>
      <div class="sb-center">
        <div class="sb-score" id="liveScore" data-testid="live-score" aria-live="polite"><span class="sb-num home" id="liveScoreHome" data-side="home">${esc(liveBoardScoreTexts(sim).home)}</span> <span class="score-colon">:</span> <span class="sb-num away" id="liveScoreAway" data-side="away">${esc(liveBoardScoreTexts(sim).away)}</span></div>
        <div class="sb-clock" id="liveClock" data-testid="live-clock">${esc(liveBoardClockText(sim))}</div>
      </div>
      <div class="sb-team"><span class="sb-emblem">${emblem(m.awayId, 30)}</span><strong>${esc(a.short)}</strong>${as ? `<em class="sb-rank" data-testid="sb-rank-away">${as.rank}위</em>` : ''}</div>
    </div>
    <div class="sb-ticker" id="liveTicker">${m.real ? countryFlagImg(m) : ''}${esc(m.real ? (sim.infoLine || '') : (sim.ticker || ''))}</div>
  </section>`;
}

function liveControlsHtml(sim) {
  if (sim && sim.real) {
    // v3.1.0 — 실데이터 경기는 자동 재생 시뮬레이션이 없다 (API-Sports 스냅샷을 그대로 표시)
    return `<p class="real-controls-note" data-testid="real-controls-note">경기 스코어와 진행 시간은 최신 상태로 유지됩니다.</p>`;
  }
  const playLabel = sim.finished ? `${ico('reset', 13)} 다시 보기` : sim.playing ? `${ico('pause', 13)} 일시정지` : `${ico('play', 13)} 재생`;
  return `<div class="controls" data-testid="sim-controls">
    <button class="ctl main" id="simToggle" type="button" data-act="sim-toggle" data-testid="sim-toggle">${playLabel}</button>
    <div class="speed-group" role="group" aria-label="재생 속도">
      ${[1, 5, 20]
        .map((s) => `<button class="speed ${sim.speed === s ? 'active' : ''}" type="button" data-act="sim-speed" data-speed="${s}" data-testid="speed-${s}">${s}×</button>`)
        .join('')}
    </div>
    <button class="ctl" id="simNext" type="button" data-act="sim-next" data-testid="sim-next" ${sim.finished ? 'disabled' : ''}>${ico('next', 13)} 다음 이벤트</button>
    <button class="ctl" type="button" data-act="sim-reset" data-testid="sim-reset">${ico('reset', 13)} 처음부터</button>
    <button class="ctl burst" id="simBurst" type="button" data-act="sim-burst" data-testid="sim-burst" title="득점 3건이 동시에 도착한 상황을 재현합니다">${ico('live', 13)} 묶음 수신 (3연속)</button>
  </div>`;
}

// ═════════════════════════════════════════════════════════════════════════════
// v3.3.42 — 움직이는 경기 중계판 (고화질 2.5D 코트 원화 + SVG 공·퍽 궤적 오버레이)
//   · 진행 중·종료 경기(배구·농구·축구·하키) 상세 상단: 구간 점수표(HTML table 고정 열)
//     → 고화질 2.5D 코트 원화(assets/court-*.png · 1344×756) → 컴팩트 점수 바
//   · 좌표는 원화 4장을 직접 열어 잰 1344×756 이미지 좌표(LB_GEO) 그대로 사용
//     (배구 코트 네 귀 / 농구 양쪽 림 / 축구·하키 양쪽 골문 / 하키 링크 내부)
//   · 실제 점수·구간 데이터만 사용. 공 좌표는 0원 공개 데이터에 없으므로 점수 변화 시
//     '득점 팀이 공격하는 쪽 림·골문·상대 코트로 날아가는 연출'(허구 수치 0)
//   · 홈 팀 = 화면 왼쪽 → 오른쪽으로 공격 (홈 득점 = 오른쪽 림/골문/오른쪽 상대 코트 착지)
//   · v3.3.41 하단 응원 바는 v3.3.42 에서 100% 제거 (응원 저장소·버튼·CSS·DOM 없음)
// ═════════════════════════════════════════════════════════════════════════════
const LB_SPORTS = new Set(['volleyball', 'basketball', 'football', 'hockey']);
const LB_W = 1344;
const LB_H = 756;
const LB_COURT_SRC = {
  volleyball: './assets/court-volleyball.png',
  basketball: './assets/court-basketball.png',
  football: './assets/court-football.png',
  hockey: './assets/court-hockey.png',
};
const LB_COURT_ALT = {
  volleyball: '배구 2.5D 코트',
  basketball: '농구 2.5D 코트',
  football: '축구 2.5D 피치',
  hockey: '하키 2.5D 링크',
};
// 원화(1344×756)에서 직접 잰 좌표 — 코트 네 귀(원근 보정용) · 림 · 골문
// v3.3.45 — 배구 코트 15° 입체 원화(1344×756)의 네 귀: A(왼쪽) + s·u(길이) + t·v(폭)
//   · 홈 = 화면 왼쪽(아래) 반코트(s<0.5) · 원정 = 오른쪽(위) 반코트(s>0.5) · 네트는 s=0.5 대각선
const LB_VB = { A: [229, 443], u: [596, -251], v: [288, 127], netTop: [200, 140] };
function lbVbPt(s, t) {
  const g = LB_VB;
  return [g.A[0] + s * g.u[0] + t * g.v[0], g.A[1] + s * g.u[1] + t * g.v[1]];
}
function lbVbNetTopY(t) {
  const g = LB_VB;
  return g.netTop[0] + g.netTop[1] * t;
}
const LB_GEO = {
  volleyball: { tl: [229, 443], tr: [825, 192], bl: [517, 570], br: [1113, 319] },
  basketball: { tl: [310, 254], tr: [1034, 254], bl: [165, 538], br: [1179, 538], rimL: [281, 264], rimR: [1063, 264] },
  football: { tl: [331, 249], tr: [1012, 249], bl: [214, 545], br: [1129, 545], goalL: [272, 360], goalR: [1072, 360] },
  hockey: { tl: [236, 262], tr: [1108, 262], bl: [184, 492], br: [1160, 492], goalL: [252, 368], goalR: [1092, 368] },
};
const LB_MEM = {};
let lbAnimSeq = 0;
let lbRunToken = 0;

function lbHash(s) {
  let h = 2166136261;
  const x = String(s);
  for (let i = 0; i < x.length; i++) {
    h ^= x.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function lbRnd(seed, i) {
  return ((lbHash(`${seed}:${i}`) % 10000) / 10000);
}
function lbClamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
// 코트 원근(사다리꼴) 안에서 가로 비율 f(0=왼쪽 선, 1=오른쪽 선)와 y의 이미지 x 좌표
function lbX(sport, f, y) {
  const g = LB_GEO[sport];
  const t = (y - g.tl[1]) / (g.bl[1] - g.tl[1]);
  const xl = g.tl[0] + (g.bl[0] - g.tl[0]) * t;
  const xr = g.tr[0] + (g.br[0] - g.tr[0]) * t;
  return xl + (xr - xl) * f;
}
function lbReduced() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (err) {
    return false;
  }
}
function lbBoardEnabled(m) {
  if (!m || !m.real || !LB_SPORTS.has(m.sport)) return false;
  const st = effectiveStatus(m);
  return (st === 'live' || st === 'finished') && !!(m.live || m.result);
}

// ── 구간 점수표 모델 (모든 종목: 헤더 열 수 == 데이터 셀 수 · 빈 구간은 null → '-' 셀) ──
const LB_PERIOD_DEFAULT = {
  volleyball: ['1S', '2S', '3S', '4S', '5S'],
  basketball: ['1Q', '2Q', '3Q', '4Q'],
  hockey: ['1P', '2P', '3P'],
  football: ['전반', '후반'],
};
function lbPeriods(m, sim) {
  const sport = m.sport;
  const pd = periodData(m, sim);
  let labels = pd && Array.isArray(pd.labels) && pd.labels.length ? pd.labels.slice() : (LB_PERIOD_DEFAULT[sport] || []).slice();
  // 종목별 최소 구간 열 보장 (진행 중 데이터가 짧게 내려와도 헤더·행 열 수가 고정된다)
  const min = LB_PERIOD_DEFAULT[sport] || [];
  if (labels.length < min.length) labels = min.slice();
  // 야구 등 기본 라벨이 없는 종목은 받은 라벨 그대로
  if (!labels.length && pd && Array.isArray(pd.labels)) labels = pd.labels.slice();
  const at = (arr, i) => (arr && i < arr.length && arr[i] !== undefined && arr[i] !== null ? arr[i] : null);
  const home = labels.map((_, i) => at(pd && pd.home, i));
  const away = labels.map((_, i) => at(pd && pd.away, i));
  let cur = pd && typeof pd.cur === 'number' && pd.cur >= 0 && pd.cur < labels.length ? pd.cur : -1;
  // v3.3.42 — 배구는 마지막 열이 '세트' 승수임을 이름으로 명확히 (농구·하키·축구는 '합계')
  const totalLabel = sport === 'volleyball' ? '세트' : '합계';
  return { labels, home, away, cur, total: pd && pd.total ? pd.total : null, totalLabel };
}
function lbScorePair(m, sim) {
  const st = effectiveStatus(m);
  if (st === 'live') {
    if (m.sport === 'volleyball') {
      const s = (sim && sim.setInfo) || (m.live && m.live.anchorSet) || { setNo: 1, home: 0, away: 0 };
      const sets = sim ? sim.score : (m.live && m.live.anchorScore) || { home: 0, away: 0 };
      return { big: { home: Number(s.home) || 0, away: Number(s.away) || 0 }, total: { home: Number(sets.home) || 0, away: Number(sets.away) || 0 } };
    }
    const sc = (sim && sim.score) || (m.live && m.live.anchorScore) || (m.result && m.result.score) || { home: 0, away: 0 };
    return { big: { home: Number(sc.home) || 0, away: Number(sc.away) || 0 }, total: { home: Number(sc.home) || 0, away: Number(sc.away) || 0 } };
  }
  const sc = (m.result && m.result.score) || (sim && sim.score) || { home: 0, away: 0 };
  return { big: { home: Number(sc.home) || 0, away: Number(sc.away) || 0 }, total: { home: Number(sc.home) || 0, away: Number(sc.away) || 0 } };
}
function lbBadgeText(m, sim) {
  if (effectiveStatus(m) === 'finished') return '경기 종료';
  if (isHalftimeMatch(m, null)) return HALFTIME_LABEL;
  if (m.sport === 'volleyball') {
    const s = (sim && sim.setInfo) || (m.live && m.live.anchorSet) || { setNo: 1 };
    return `${Number(s.setNo) || 1}세트`;
  }
  const rc = sim ? liveClockText(sim) : (m.realClock || '');
  return String(rc || 'LIVE').trim() || 'LIVE';
}

function lbPeriodTableHtml(m, pd, sc) {
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const n = pd.labels.length;
  const vb = m.sport === 'volleyball';
  const teamPct = 24;
  const totPct = vb ? 14 : 13;
  const numPct = n ? (100 - teamPct - totPct) / n : 0;
  // v3.3.42 — 배구: 마지막 '세트' 열에서 세트 승수가 많은 쪽을 강조
  const leadSide = vb ? (sc.total.home > sc.total.away ? 'home' : sc.total.away > sc.total.home ? 'away' : '') : '';
  const cols = `<colgroup><col style="width:${teamPct}%">${pd.labels.map(() => `<col style="width:${numPct.toFixed(3)}%">`).join('')}<col style="width:${totPct}%"></colgroup>`;
  const head = `<tr><th class="lb-th-team" scope="col"><span class="lb-sr">팀</span></th>${pd.labels.map((l, i) => `<th class="lb-th${i === pd.cur ? ' is-cur' : ''}" scope="col" data-i="${i}">${esc(l)}</th>`).join('')}<th class="lb-th lb-th-total${vb ? ' is-sets' : ''}" scope="col" data-testid="lb-total-head">${esc(pd.totalLabel || '합계')}</th></tr>`;
  const row = (side, team, arr, tot) => {
    const cells = pd.labels.map((_, i) => {
      const raw = i < arr.length ? arr[i] : null;
      // v3.3.59 — 현재 쿼터(pd.cur) 뒤의 아직 시작하지 않은 쿼터가 0으로 내려오면 '-'로 표시(실제 0득점과 구분 · KBL·WKBL·NBA 공통)
      const v = raw === 0 && pd.cur >= 0 && i > pd.cur ? null : raw;
      return `<td class="lb-td${i === pd.cur ? ' is-cur' : ''}${v == null ? ' is-empty' : ''}" data-side="${side}" data-i="${i}" data-future="${raw === 0 && pd.cur >= 0 && i > pd.cur ? '1' : '0'}">${v == null ? '-' : esc(String(v))}</td>`;
    }).join('');
    const totCls = `lb-td lb-td-total${vb ? ' is-sets' : ''}${vb && leadSide === side ? ' is-lead' : ''}`;
    return `<tr class="lb-tr ${side}" data-side="${side}"><th class="lb-td-team" scope="row"><i class="lb-tdot ${side}" aria-hidden="true"></i><span class="lb-tshort">${esc(team.short || team.name || '')}</span></th>${cells}<td class="${totCls}" data-side="${side}" data-total="1">${tot == null ? '-' : esc(String(tot))}</td></tr>`;
  };
  // v3.3.44 — 농구·배구는 세로 구분선 하나 더 둔 '총점'(홈 + 원정 합계 점수) 칸을 합계/세트 바로 옆에 붙인다
  const gt = lbGrandTotal(m, pd, sc);
  const gtotal = gt
    ? `<div class="lb-gtotal" data-testid="lb-grand-total" data-sport="${esc(m.sport)}" data-value="${gt.value == null ? '' : esc(String(gt.value))}"><span class="lb-gt-head">총점</span><strong class="lb-gt-num${gt.value == null ? ' is-empty' : ''}" data-testid="lb-grand-total-num">${gt.value == null ? '-' : esc(String(gt.value))}</strong></div>`
    : '';
  return `<div class="lb-ptable-wrap${gt ? ' has-gt' : ''}"><table class="lb-ptable${vb ? ' is-vb' : ''}" data-testid="lb-period-table" data-sport="${esc(m.sport)}" data-labels="${n}" data-cols="${n + 2}" data-total-label="${esc(pd.totalLabel || '합계')}">${cols}<thead>${head}</thead><tbody>${row('home', h, pd.home, sc.total.home)}${row('away', a, pd.away, sc.total.away)}</tbody></table>${gtotal}</div>`;
}
// v3.3.44 — '총점': 농구 = 홈+원정 현재/최종 합계 점수 · 배구 = 세트 승수가 아닌 실제 세트별 득점 합(값이 있는 세트만 · 없으면 null → '-')
function lbGrandTotal(m, pd, sc) {
  if (!m) return null;
  if (m.sport === 'basketball') {
    const h = Number(sc && sc.total ? sc.total.home : NaN);
    const a = Number(sc && sc.total ? sc.total.away : NaN);
    if (!Number.isFinite(h) || !Number.isFinite(a)) return null;
    return { value: h + a };
  }
  if (m.sport === 'volleyball') {
    let sum = 0;
    let used = 0;
    const labels = pd && Array.isArray(pd.labels) ? pd.labels : [];
    for (let i = 0; i < labels.length; i++) {
      const hv = pd.home ? pd.home[i] : null;
      const av = pd.away ? pd.away[i] : null;
      if (hv != null && Number.isFinite(Number(hv))) { sum += Number(hv); used += 1; }
      if (av != null && Number.isFinite(Number(av))) { sum += Number(av); used += 1; }
    }
    return used ? { value: sum } : { value: null };
  }
  return null;
}

// ── 고화질 2.5D 코트 원화(1344×756) + 그 위 SVG 궤적 오버레이 ───────────────────
function lbBallShape(sport) {
  if (sport === 'volleyball') {
    return `<g class="lb-ball lb-ball-vb" data-role="lb-ball" style="opacity:0"><circle r="28" fill="#FFD35C" stroke="#9E741F" stroke-width="2.8"/><path d="M-21.3 -10.8 Q0 0 21.3 -10.8 M-21.3 10.8 Q0 0 21.3 10.8 M0 -27.2 Q-8 0 0 27.2 M-22.8 0 Q0 -7.4 22.8 0" fill="none" stroke="#B8862B" stroke-width="3.4" opacity="0.85"/><circle r="27" fill="none" stroke="#FFF1BE" stroke-width="1.8" opacity="0.55"/></g>`;
  }
  if (sport === 'basketball') {
    return `<g class="lb-ball lb-ball-bb" data-role="lb-ball" style="opacity:0"><circle r="25" fill="#F07A3C" stroke="#4A2109" stroke-width="2.6"/><path d="M-24 0 H24 M0 -24.6 V24.6 M-17 -17.4 Q0 0 17 -17.4 M-17 17.4 Q0 0 17 17.4" fill="none" stroke="#4A2109" stroke-width="3" opacity="0.8"/></g>`;
  }
  if (sport === 'football') {
    return `<g class="lb-ball lb-ball-fb" data-role="lb-ball" style="opacity:0"><circle r="17" fill="#FFFFFF" stroke="#16241C" stroke-width="2.4"/><path d="M0 -8.2 L7.8 -2.6 L4.8 6.6 L-4.8 6.6 L-7.8 -2.6 Z" fill="#1D2B22" opacity="0.9"/><circle r="16.2" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity="0.5"/></g>`;
  }
  return `<g class="lb-ball lb-puck" data-role="lb-ball" style="opacity:0"><ellipse rx="21" ry="10.6" fill="#0B1220" stroke="#8497AE" stroke-width="2.6"/><ellipse cx="0" cy="-2.4" rx="14.4" ry="6.4" fill="#1B2635" opacity="0.92"/></g>`;
}
function lbCourtHtml(m) {
  const sport = m.sport;
  const src = LB_COURT_SRC[sport] || '';
  const alt = LB_COURT_ALT[sport] || '경기장';
  // 하키 링크는 밝은 아이스라 흰 궤적이 안 보여서 짙은 남색 궤적 사용
  const trailCol = sport === 'hockey' ? '#1E3A5F' : '#FFF6DA';
  return `<div class="lb-court-frame" data-sport="${esc(sport)}">
      <img class="lb-court-img" src="${src}" alt="${esc(alt)}" width="${LB_W}" height="${LB_H}" draggable="false" decoding="async" data-testid="lb-court-img" data-sport="${esc(sport)}">
      ${lbTerritoryHtml(m)}
      <svg class="lb-court-svg" viewBox="0 0 ${LB_W} ${LB_H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" data-testid="lb-court-svg">
        <path class="lb-trail" data-role="lb-trail" fill="none" stroke="${trailCol}" stroke-width="7.6" stroke-linecap="round" opacity="0"/>
        <g data-role="lb-ground"></g>
        ${lbBallShape(sport)}
        <g data-role="lb-fx"></g>
      </svg>
    </div>`;
}

// ── 공·퍽 궤적: 득점 팀이 공격하는 쪽 림/골문/상대 코트로 날아가는 3차 베지어 곡선 ──
// 꼭짓점(t=0.5)이 apexY 가 되도록 위쪽 제어점 두 개의 높이를 푼다
function lbArc(p0, p1, apexY, bend) {
  const hh = (0.5 * (p0[1] + p1[1]) - apexY) / 0.75;
  const dx = p1[0] - p0[0];
  const k = bend == null ? 0.2 : bend;
  return { c1: [p0[0] + dx * k, p0[1] - hh], c2: [p1[0] - dx * k, p1[1] - hh] };
}
function lbGoalPoint(sport, side) {
  const g = LB_GEO[sport];
  if (sport === 'basketball') return side === 'away' ? g.rimL.slice() : g.rimR.slice();
  if (sport === 'football') return side === 'away' ? g.goalL.slice() : g.goalR.slice();
  if (sport === 'hockey') return side === 'away' ? g.goalL.slice() : g.goalR.slice();
  return null;
}
function lbFlight(sport, side, points, seed) {
  const p = Math.max(1, Number(points) || 1);
  const isHome = side !== 'away';
  const r1 = lbRnd(seed, 1);
  const r2 = lbRnd(seed, 2);
  const r3 = lbRnd(seed, 3);
  const r4 = lbRnd(seed, 4);
  const r5 = lbRnd(seed, 5);
  if (sport === 'volleyball') {
    // v3.3.45 — 15° 입체 코트: 홈은 왼쪽(아래) 반코트에서 네트(s=0.5)를 넘어 오른쪽(위) 상대 코트에 착지 · 원정은 반대
    let s0;
    let t0;
    let s1;
    let t1;
    if (isHome) {
      s0 = 0.08 + r1 * 0.12;
      t0 = 0.30 + r2 * 0.40;
      s1 = 0.64 + r3 * 0.22;
      t1 = 0.24 + r4 * 0.52;
    } else {
      s0 = 0.92 - r1 * 0.12;
      t0 = 0.30 + r2 * 0.40;
      s1 = 0.36 - r3 * 0.22;
      t1 = 0.24 + r4 * 0.52;
    }
    const start = lbVbPt(s0, t0);
    const land = lbVbPt(s1, t1);
    const tCross = t0 + ((t1 - t0) * (0.5 - s0)) / (s1 - s0);
    const apexY = lbVbNetTopY(Math.max(0, Math.min(1, tCross))) - (18 + r5 * 22);
    const a = lbArc(start, land, apexY, 0.2);
    return { start, c1: a.c1, c2: a.c2, land, dur: 900, label: '+1' };
  }
  if (sport === 'basketball') {
    const land = lbGoalPoint('basketball', side);
    let f;
    let sy;
    let dur;
    let apex;
    if (p >= 3) {
      // 3점: 3점 라인 밖(호 바깥) · 사이드 쪽에서
      f = isHome ? 0.56 + r1 * 0.08 : 0.44 - r1 * 0.08;
      sy = r2 > 0.5 ? 286 + r3 * 32 : 474 + r3 * 32;
      apex = 168 + r5 * 26;
      dur = 880;
    } else if (p === 2) {
      // 2점: 3점 라인 안쪽 · 림과 가까운 거리
      f = isHome ? 0.70 + r1 * 0.11 : 0.30 - r1 * 0.11;
      sy = 326 + r2 * 140;
      apex = 178 + r5 * 24;
      dur = 720;
    } else {
      // 자유투: 자유투 라인(원화에서 x≈922 → f 0.789) 정면
      f = isHome ? 0.789 : 0.211;
      sy = 380 + r2 * 28;
      apex = 200 + r5 * 16;
      dur = 620;
    }
    const start = [lbX('basketball', f, sy), sy];
    const a = lbArc(start, land, apex, 0.22);
    return { start, c1: a.c1, c2: a.c2, land, dur, label: `+${p}점` };
  }
  if (sport === 'football') {
    const land = lbGoalPoint('football', side);
    const f = isHome ? 0.56 + r1 * 0.18 : 0.44 - r1 * 0.18;
    const sy = 300 + r2 * 190;
    const start = [lbX('football', f, sy), sy];
    const a = lbArc(start, land, Math.min(start[1], land[1]) - (46 + r3 * 30), 0.2);
    return { start, c1: a.c1, c2: a.c2, land, dur: 820, label: 'GOAL' };
  }
  const land = lbGoalPoint('hockey', side);
  const f = isHome ? 0.58 + r1 * 0.18 : 0.42 - r1 * 0.18;
  const sy = 300 + r2 * 160;
  const start = [lbX('hockey', f, sy), sy];
  const a = lbArc(start, land, Math.min(start[1], land[1]) - (16 + r3 * 12), 0.24);
  return { start, c1: a.c1, c2: a.c2, land, dur: 740, label: 'GOAL' };
}
function lbEaseFrames(p0, c1, c2, p1, n = 30) {
  const frames = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1];
    frames.push({ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)` });
  }
  return frames;
}

function lbScoreBarHtml(m, sim, sc, badgeTxt, plan) {
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const stNow = effectiveStatus(m);
  const live = stNow === 'live';
  const hs = teamStandingSummary(h);
  const as = teamStandingSummary(a);
  const subbed = (state.subscribedMatches || []).includes(m.id);
  // v3.3.59 — 종료 경기 점수 색: 승자 강조 / 패자 muted / 무승부는 양쪽 동일
  let hCls = '', aCls = '';
  if (stNow === 'finished') {
    const hv = Number(sc.big.home), av = Number(sc.big.away);
    if (hv > av) { hCls = ' is-win'; aCls = ' is-lose'; }
    else if (av > hv) { aCls = ' is-win'; hCls = ' is-lose'; }
    else { hCls = ' is-draw'; aCls = ' is-draw'; }
  }
  // v3.3.59 — 종료 경기에는 관심 경기 알림 벨을 두지 않는다
  const bellHtml = stNow === 'finished' ? '' : `<button class="lb-bell${subbed ? ' on' : ''}" type="button" data-act="lb-bell" data-match="${esc(m.id)}" aria-pressed="${subbed}" aria-label="${esc(h.short || '')} 대 ${esc(a.short || '')} 관심 경기 알림 ${subbed ? '끄기' : '켜기'}" data-testid="lb-bell">${ico(subbed ? 'bellFill' : 'bell', 16)}</button>`;
  return `<div class="lb-scorebar" id="liveScore" data-testid="${live ? 'live-scoreboard' : 'final-score'}" data-sport="${esc(m.sport)}" data-status="${esc(stNow)}">
    <div class="lb-side home">
      <span class="lb-emb">${emblem(m.homeId, 42)}</span>
      <div class="lb-col">
        <span class="lb-tline"><strong class="lb-tname">${esc(h.short || h.name || '')}</strong>${hs && hs.rank ? `<em class="lb-trank">${hs.rank}위</em>` : ''}</span>
        <span class="lb-big home${hCls}" id="liveScoreHome" data-side="home" data-result="${hCls ? hCls.trim().replace('is-', '') : ''}">${sc.big.home}</span>
      </div>
    </div>
    <div class="lb-center">
      <span class="lb-pill" data-testid="lb-badge"><i class="lb-dot" aria-hidden="true"></i>${esc(badgeTxt)}</span>
      ${bellHtml}
    </div>
    <div class="lb-side away">
      <div class="lb-col">
        <span class="lb-tline"><strong class="lb-tname">${esc(a.short || a.name || '')}</strong>${as && as.rank ? `<em class="lb-trank">${as.rank}위</em>` : ''}</span>
        <span class="lb-big away${aCls}" id="liveScoreAway" data-side="away" data-result="${aCls ? aCls.trim().replace('is-', '') : ''}">${sc.big.away}</span>
      </div>
      <span class="lb-emb">${emblem(m.awayId, 42)}</span>
    </div>
  </div>`;
}

function lbBoardInfo(m, sim) {
  const st = effectiveStatus(m);
  const live = st === 'live';
  const pd = lbPeriods(m, sim);
  const sc = lbScorePair(m, sim);
  const d = detailOf(m.id);
  let softSide = null;
  let softPoints = 1;
  const log = d && Array.isArray(d.scoringLog) ? d.scoringLog.filter((x) => x && typeof x === 'object') : null;
  if (log && log.length) {
    const last = log[log.length - 1];
    const side = (last.h === 1 || last.h === true || last.s === 'home') ? 'home' : (last.h === 0 || last.h === false || last.s === 'away') ? 'away' : null;
    if (side) {
      softSide = side;
      const c = Number(last.c) || 1;
      softPoints = m.sport === 'basketball' ? (c >= 3 ? 3 : c === 2 ? 2 : 1) : 1;
    }
  }
  if (!softSide) {
    softSide = sc.big.home >= sc.big.away ? 'home' : 'away';
    softPoints = m.sport === 'basketball' ? 2 : 1;
  }
  return { live, pd, sc, d, softSide, softPoints };
}
function lbPlanPlay(m, sim, info) {
  const id = m.id;
  const mem = LB_MEM[id] || (LB_MEM[id] = { sig: '', prev: null, playing: null, glow: null });
  const now = Date.now();
  const big = info.sc.big;
  const setNo = info.live && m.sport === 'volleyball' ? Number(((sim && sim.setInfo) || (m.live && m.live.anchorSet) || {}).setNo) || 1 : null;
  const sig = [
    effectiveStatus(m),
    big.home, big.away,
    info.pd.labels.join('/'),
    info.pd.home.map((v) => (v == null ? '-' : v)).join(','),
    info.pd.away.map((v) => (v == null ? '-' : v)).join(','),
    info.pd.cur, setNo,
  ].join('|');
  let play = '';
  let side = info.softSide;
  let points = info.softPoints;
  let soft = false;
  if (mem.playing && now < mem.playing.until) {
    play = 'resume';
    side = mem.playing.side;
    points = mem.playing.points;
    soft = mem.playing.soft;
  } else if (!mem.sig) {
    // v3.3.47 — 첫 진입은 기준선만 기록한다. 입장 연출·가짜 GOAL 배지·is-pop 없음(0:0 경기에서도).
    //   실제 득점 델타(mem.sig !== sig && dh>0 || da>0)가 생길 때만 play='score' 로 재생한다.
    mem.sig = sig;
    mem.prev = { home: big.home, away: big.away, setNo };
    mem.playing = null;
    mem.glow = null;
  } else if (mem.sig !== sig) {
    const prev = mem.prev || { home: big.home, away: big.away, setNo };
    const dh = big.home - prev.home;
    const da = big.away - prev.away;
    const sameSet = m.sport !== 'volleyball' || prev.setNo === setNo;
    let trig = false;
    if (sameSet && dh >= 0 && da >= 0 && (dh > 0 || da > 0)) {
      side = dh >= da ? 'home' : 'away';
      points = Math.max(1, side === 'home' ? dh : da);
      trig = true;
    }
    mem.sig = sig;
    mem.prev = { home: big.home, away: big.away, setNo };
    if (trig) {
      play = 'score';
      soft = false;
      mem.playing = { side, points, soft: false, until: now + 1700 };
      // v3.3.53 — 이 실제 점수 변동에서만 코트 테두리 라이트업 1.5초 (첫 진입은 위 !mem.sig 분기라 여기 오지 않는다)
      mem.glow = { side: side === 'away' ? 'away' : 'home', until: now + LB_GLOW_MS };
    }
  } else {
    mem.prev = { home: big.home, away: big.away, setNo };
  }
  return { play, side, points, soft };
}

// v3.3.45 — 축구 라이브 카드 현황: team_stats(옐로·레드) · scoringLog(yellow·red 이벤트) · m.cards 중 큰 값(0 은 정직하게 0)
function lbCardsOf(m) {
  if (!m || m.sport !== 'football') return null;
  const out = { home: { y: 0, r: 0 }, away: { y: 0, r: 0 } };
  const d = detailOf(m.id);
  if (d && Array.isArray(d.scoringLog)) {
    for (const r of d.scoringLog) {
      if (!r || typeof r !== 'object') continue;
      const k = String(r.k || '');
      if (k !== 'yellow' && k !== 'red') continue;
      const side = r.s === 'home' ? 'home' : r.s === 'away' ? 'away' : '';
      if (!side) continue;
      if (k === 'yellow') out[side].y += 1;
      else out[side].r += 1;
    }
  }
  if (d && d.team_stats) {
    for (const side of ['home', 'away']) {
      const st = d.team_stats[side] || {};
      if (st.yellowCards != null) out[side].y = Math.max(out[side].y, lbFxNum(st.yellowCards));
      if (st.redCards != null) out[side].r = Math.max(out[side].r, lbFxNum(st.redCards));
    }
  }
  if (m.cards) {
    for (const side of ['home', 'away']) {
      const st = m.cards[side] || {};
      if (st.y != null) out[side].y = Math.max(out[side].y, lbFxNum(st.y));
      if (st.r != null) out[side].r = Math.max(out[side].r, lbFxNum(st.r));
    }
  }
  return out;
}
// v3.3.46 — 축구 피치 프레임 미니 카드 배지: 좌상단(홈)·우상단(원정) 두 필로 분리 (각각 프로스티드 다크 필 · 미니 베벨 옐로/레드 사각형 2종 · 이모지 0)
//   · 예정·시작 전에는 숨김 · 3D 연출 재생 중(body.lb-fx-live)에는 자동 숨김
function lbCourtCardsHtml(m) {
  if (!m || m.sport !== 'football' || !m.real) return '';
  const st = effectiveStatus(m);
  if (st !== 'live' && st !== 'finished') return '';
  const c = lbCardsOf(m);
  if (!c) return '';
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const num = (v, kind) => `<b data-card="${kind}"${v ? '' : ' class="is-zero"'}>${v}</b>`;
  const pill = (side, s, tm, fallback) => `<span class="lb-cards-pill ${side}" data-testid="lb-cards-${side}" data-side="${side}" data-y="${s.y}" data-r="${s.r}" aria-label="${esc(tm.short || fallback)} 옐로 ${s.y} 레드 ${s.r}"><i class="lb-mini is-y" aria-hidden="true"></i>${num(s.y, 'y')}<i class="lb-mini is-r" aria-hidden="true"></i>${num(s.r, 'r')}</span>`;
  return `<div class="lb-cards" data-testid="lb-cards" data-split="home-left-away-right" data-home-y="${c.home.y}" data-home-r="${c.home.r}" data-away-y="${c.away.y}" data-away-r="${c.away.r}" aria-label="카드 현황 · ${esc(h.short || '홈')} 옐로 ${c.home.y} 레드 ${c.home.r}, ${esc(a.short || '원정')} 옐로 ${c.away.y} 레드 ${c.away.r}">${pill('home', c.home, h, '홈')}${pill('away', c.away, a, '원정')}</div>`;
}

// ═════════════════════════════════════════════════════════════════════════════
// v3.3.48 — 중계판 실시간 영역 오버레이 (축구 점유율 · 하키 유효슈팅/페이스오프)
//   · 값은 실제 /detail/ team_stats 원문만 — 없으면(null · 합계 0) 오버레이를 통째로 숨긴다(허구 수치 0)
//   · 홈(왼쪽) 글로우 틴트 + 원정(오른쪽) 글로우 틴트 · 경계선은 원화 1344×756 의 원근 사다리꼴 분할선 그대로
//   · 경계선 위 줄다리기 화살표: homePct 만큼 긴 홈 화살표(▶)와 awayPct 만큼 긴 원정 화살표(◀)가 경계선에서 맞선다
//   · 값이 바뀌면 clip-path · left · width 가 1.1s cubic-bezier(.22,1,.36,1) 로 부드럽게 이동
//   · 예정 경기 · 값 없음 = 숨김 · 3D 연출(body.lb-fx-live) 중 자동 숨김
// ═════════════════════════════════════════════════════════════════════════════
const LB_TERR_W = 1344;
const LB_TERR_H = 756;
// 하키 링크 안쪽 아이스 경계(둥근 캡) — court-hockey.png(1344×756)에서 직접 잰 경계점 그대로
const LB_TERR_HK_RINK = 'M320 237 L1030 237 L1051 239 L1080 248 L1112 262 L1139 280 L1153 300 L1160 320 L1167 340 L1175 360 L1182 380 L1189 400 L1195 420 L1198 440 L1193 460 L1175 480 L1139 500 L1102 510 L1040 512 L310 512 L240 510 L204 500 L168 480 L155 460 L150 440 L147 420 L154 400 L161 380 L168 360 L176 340 L183 320 L190 300 L204 280 L232 260 L293 240 Z';
const LB_TERR_HK_CLIP = 'polygon(23.810% 31.349%, 76.637% 31.349%, 78.199% 31.614%, 80.357% 32.804%, 82.738% 34.656%, 84.747% 37.037%, 85.789% 39.683%, 86.310% 42.328%, 86.830% 44.974%, 87.426% 47.619%, 87.946% 50.265%, 88.467% 52.910%, 88.914% 55.556%, 89.137% 58.201%, 88.765% 60.847%, 87.426% 63.492%, 84.747% 66.138%, 81.994% 67.460%, 77.381% 67.725%, 23.065% 67.725%, 17.857% 67.460%, 15.179% 66.138%, 12.500% 63.492%, 11.533% 60.847%, 11.161% 58.201%, 10.938% 55.556%, 11.458% 52.910%, 11.979% 50.265%, 12.500% 47.619%, 13.095% 44.974%, 13.616% 42.328%, 14.137% 39.683%, 15.179% 37.037%, 17.262% 34.392%, 21.801% 31.746%)';
// 분할 사다리꼴: tl·tr = 위 기준선 양 끝, bl·br = 아래 기준선 양 끝 (f=0 왼쪽 끝 → f=1 오른쪽 끝)
const LB_TERR_GEO = {
  football: {
    tl: [331, 249], tr: [1012, 249], br: [1129, 545], bl: [214, 545],
    barY: 297, dotY: 377,
    outline: 'M331 249 L1012 249 L1129 545 L214 545 Z',
    clip: 'polygon(24.628% 32.937%, 75.298% 32.937%, 84.003% 72.090%, 15.923% 72.090%)',
  },
  hockey: {
    tl: [147, 237], tr: [1198, 237], br: [1198, 512], bl: [147, 512],
    barY: 300, dotY: 379,
    outline: LB_TERR_HK_RINK,
    clip: LB_TERR_HK_CLIP,
  },
};
const LB_TERR_MEM = {};

// 실제 /detail/ team_stats → { pct(홈 0~100), ht/at(표시 정수), label, src } · 값이 없으면 null
//   축구 = team_stats.home/away.possession (합 100 정규화) · 하키 = shots 비율(둘 다 > 0) → 없으면 faceoffPercent
function lbMomentumOf(m) {
  if (!m || (m.sport !== 'football' && m.sport !== 'hockey')) return null;
  const st = effectiveStatus(m);
  if (st !== 'live' && st !== 'finished') return null;
  const d = detailOf(m.id);
  const ts = d && d.team_stats;
  if (!ts || typeof ts !== 'object') return null;
  const h = ts.home || {};
  const a = ts.away || {};
  const num = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  const pair = (k) => {
    const hv = num(h[k]);
    const av = num(a[k]);
    return hv !== null && av !== null ? [hv, av] : null;
  };
  let hp = null;
  let ap = null;
  let label = '';
  let src = '';
  if (m.sport === 'football') {
    const p = pair('possession');
    if (p && p[0] >= 0 && p[1] >= 0 && p[0] + p[1] > 0) { hp = p[0]; ap = p[1]; label = '점유율'; src = 'possession'; }
  } else {
    const s = pair('shots');
    if (s && s[0] > 0 && s[1] > 0) { hp = s[0]; ap = s[1]; label = '유효슈팅'; src = 'shots'; }
    else {
      const fo = pair('faceoffPercent');
      if (fo && fo[0] >= 0 && fo[1] >= 0 && fo[0] + fo[1] > 0) { hp = fo[0]; ap = fo[1]; label = '페이스오프'; src = 'faceoffPercent'; }
    }
  }
  if (hp === null || ap === null) return null;
  const sum = hp + ap;
  if (!(sum > 0)) return null;
  const pct = (hp / sum) * 100;
  const ht = Math.round(pct);
  return { pct, ht, at: 100 - ht, label, src };
}

// 줄다리기 화살표 가로행(그 y 에서의 필드 왼끝~오른끝) — 화살표 접합점이 경계선과 정확히 같아진다
function lbTerritoryTugBox(sport) {
  const g = LB_TERR_GEO[sport] || LB_TERR_GEO.football;
  const y = g.barY;
  const xl = sport === 'hockey' ? g.bl[0] : lbX(sport, 0, y);
  const xr = sport === 'hockey' ? g.br[0] : lbX(sport, 1, y);
  return {
    left: `${((xl / LB_TERR_W) * 100).toFixed(3)}%`,
    width: `${(((xr - xl) / LB_TERR_W) * 100).toFixed(3)}%`,
    top: `${((y / LB_TERR_H) * 100).toFixed(3)}%`,
  };
}

function lbTerritoryHtml(m) {
  const mo = lbMomentumOf(m);
  if (!mo) return '';
  const sport = m.sport;
  const g = LB_TERR_GEO[sport];
  const box = lbTerritoryTugBox(sport);
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const edge = `<svg class="lb-terr-edge" viewBox="0 0 ${LB_TERR_W} ${LB_TERR_H}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="lb-terr-halo" d="${g.outline}"/><path class="lb-terr-line" d="${g.outline}"/></svg>`;
  return `<div class="lb-terr" data-testid="lb-momentum" data-sport="${esc(sport)}" data-match="${esc(m.id)}" data-label="${esc(mo.label)}" data-kind="${esc(mo.src)}" data-home-pct="${mo.pct.toFixed(1)}" data-away-pct="${(100 - mo.pct).toFixed(1)}" data-home-text="${mo.ht}" data-away-text="${mo.at}" role="img" aria-label="실시간 ${esc(mo.label)} · ${esc(h.short || '홈')} ${mo.ht}% 대 ${esc(a.short || '원정')} ${mo.at}%">
      <div class="lb-terr-clip" style="clip-path:${g.clip}">
        <div class="lb-terr-side home"><i class="lb-terr-glow"></i>${edge}</div>
        <div class="lb-terr-side away"><i class="lb-terr-glow"></i>${edge}</div>
        <div class="lb-terr-tug" style="left:${box.left};width:${box.width};top:${box.top}">
          <div class="lb-tug-arrow home" data-testid="lb-tug-home" data-side="home"><i class="lb-tug-shaft"></i><i class="lb-tug-head"></i></div>
          <div class="lb-tug-arrow away" data-testid="lb-tug-away" data-side="away"><i class="lb-tug-head"></i><i class="lb-tug-shaft"></i></div>
        </div>
        <div class="lb-terr-div" data-testid="lb-terr-div"></div>
        <i class="lb-terr-dot" data-testid="lb-terr-dot"></i>
      </div>
      <div class="lb-terr-pill" data-testid="lb-terr-pill"><b class="lb-tp home">${mo.ht}%</b><span class="lb-tl">${esc(mo.label)}</span><b class="lb-tp away">${mo.at}%</b></div>
    </div>`;
}

// 값 f(홈 %) 하나로 모든 기하(밴드 clip-path · 경계선 · 중심 점 · 줄다리기 화살표 · 글로우 폭)를 맞춘다
function lbTerritoryPaint(el, pct) {
  if (!el) return;
  const g = LB_TERR_GEO[el.dataset.sport] || LB_TERR_GEO.football;
  const f = lbClamp(Number(pct) / 100, 0, 1);
  const xT = g.tl[0] + (g.tr[0] - g.tl[0]) * f;
  const xB = g.bl[0] + (g.br[0] - g.bl[0]) * f;
  const yT = g.tl[1];
  const yB = g.bl[1];
  const k = (xB - xT) / (yB - yT);
  const px = (x) => `${((x / LB_TERR_W) * 100).toFixed(3)}%`;
  const py = (y) => `${((y / LB_TERR_H) * 100).toFixed(3)}%`;
  // 1) 홈(왼쪽)·원정(오른쪽) 밴드 — 경계선은 위 기준선 (xT,yT) 에서 아래 기준선 (xB,yB) 로 잇는 원근 직선
  const x0 = xT - k * yT;
  const x1 = xT + k * (LB_TERR_H - yT);
  const home = el.querySelector('.lb-terr-side.home');
  const away = el.querySelector('.lb-terr-side.away');
  if (home) home.style.clipPath = `polygon(0% 0%, ${px(x0)} 0%, ${px(x1)} 100%, 0% 100%)`;
  if (away) away.style.clipPath = `polygon(${px(x0)} 0%, 100% 0%, 100% 100%, ${px(x1)} 100%)`;
  // 2) 글로우 틴트 — 폭이 경계선(중간 높이)까지 차오른다
  const xM = (xT + xB) / 2;
  const glowH = el.querySelector('.lb-terr-side.home .lb-terr-glow');
  const glowA = el.querySelector('.lb-terr-side.away .lb-terr-glow');
  if (glowH) glowH.style.width = px(xM);
  if (glowA) glowA.style.width = px(LB_TERR_W - xM);
  // 3) 경계선(발광 세로선) — (xT,yT) 와 (xB,yB) 를 잇는다
  const div = el.querySelector('.lb-terr-div');
  if (div) {
    const cx = (xT + xB) / 2;
    const cy = (yT + yB) / 2;
    const len = Math.hypot(xB - xT, yB - yT);
    const deg = (Math.atan2(-(xB - xT), yB - yT) * 180) / Math.PI;
    div.style.left = px(cx);
    div.style.top = py(cy);
    div.style.height = py(len);
    div.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(3)}deg)`;
  }
  // 4) 중심 점 — 필드 한가운데(원근 중심 y=dotY)에서 경계선 위
  const dot = el.querySelector('.lb-terr-dot');
  if (dot) {
    dot.style.left = px(xT + k * (g.dotY - yT));
    dot.style.top = py(g.dotY);
  }
  // 5) 줄다리기 화살표 — 홈은 왼쪽 끝에서 경계선까지(homePct), 원정은 오른쪽 끝에서 경계선까지(awayPct)
  const hp = el.querySelector('.lb-tug-arrow.home');
  const ap = el.querySelector('.lb-tug-arrow.away');
  if (hp) hp.style.width = `${(f * 100).toFixed(2)}%`;
  if (ap) ap.style.width = `${((1 - f) * 100).toFixed(2)}%`;
}

// 렌더 직후: 첫 값은 바로 적용 · 이전 값이 있고 실제로 달라졌으면 이전 위치에서 시작해 현재 값으로 transition
function lbTerritoryMount(m) {
  const el = document.querySelector('[data-testid="lb-momentum"]');
  if (!el) return;
  const key = el.dataset.match || '';
  const pct = Number(el.dataset.homePct);
  if (!Number.isFinite(pct)) return;
  const label = el.dataset.label || '';
  const prev = LB_TERR_MEM[key];
  lbTerritoryPaint(el, pct);
  const changed = !!(prev && prev.label === label && Math.abs(prev.pct - pct) >= 0.05);
  if (changed && !lbReduced()) {
    // 이전 값 스타일을 먼저 확정(강제 리플로) → 다음 프레임에 현재 값 → CSS transition 이 그 사이를 부드럽게 이동
    lbTerritoryPaint(el, prev.pct);
    void el.offsetWidth;
    requestAnimationFrame(() => {
      const cur = document.querySelector('[data-testid="lb-momentum"]');
      if (cur === el) lbTerritoryPaint(el, pct);
    });
    LB_TERR_MEM[key] = { pct, label, moves: (prev.moves || 0) + 1, from: prev.pct, at: Date.now() };
  } else {
    LB_TERR_MEM[key] = { pct, label, moves: prev && prev.label === label ? prev.moves || 0 : 0, at: Date.now() };
  }
  el.dataset.moves = String(LB_TERR_MEM[key].moves || 0);
}
if (typeof window !== 'undefined') {
  // 검증용 훅 — v3.3.45 __tlPlayFx 와 같은 내부 재생 API
  window.__tlTerritory = { paint: lbTerritoryPaint, mount: lbTerritoryMount, mem: LB_TERR_MEM, of: lbMomentumOf };
}

// ═════════════════════════════════════════════════════════════════════════════
// v3.3.54 — 득점 팀 코트 테두리 라이트업만 유지 (v3.3.53 의 연속 득점 핫 배지 · 경기 흐름 파도 그래프 2종 제거)
//   득점 팀 코트 테두리 라이트업: 실제 점수 변동(lbPlanPlay 의 'score' 델타) 때만,
//      득점 팀 방향(홈=왼쪽 · 원정=오른쪽) 테두리가 팀 컬러(없으면 홈 청록/파랑 · 원정 코랄/레드)로 1.5초 발광 후 페이드
//      · 첫 진입(!mem.sig) 에서는 절대 발동하지 않는다 (v3.3.47 기준선 규칙)
// ═════════════════════════════════════════════════════════════════════════════
const LB_GLOW_MS = 1500;
const LB_GLOW_FALLBACK = { home: [69, 211, 194], away: [255, 122, 99] };
const LB_GLOW = { plays: 0, last: null, skippedReduced: 0 };
function lbHexRgb(hex) {
  const h = String(hex == null ? '' : hex).trim().replace('#', '');
  if (/^[0-9a-fA-F]{3}$/.test(h)) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  if (/^[0-9a-fA-F]{6}$/.test(h)) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  return null;
}
// 득점 팀 컬러: /detail 의 공식 팀 컬러(d[side].color)가 배경 위에서 읽히는 색일 때만 쓰고, 없으면 기본색
function lbTeamGlowColor(m, side) {
  const d = detailOf(m.id);
  const cand = d && d[side] ? d[side].color : '';
  const rgb = lbHexRgb(cand);
  if (rgb) {
    const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    const mx = Math.max(rgb[0], rgb[1], rgb[2]);
    const mn = Math.min(rgb[0], rgb[1], rgb[2]);
    const sat = mx ? (mx - mn) / mx : 0;
    if (lum >= 0.16 && lum <= 0.82 && sat >= 0.25) return rgb;
  }
  return (LB_GLOW_FALLBACK[side] || LB_GLOW_FALLBACK.home).slice();
}
// ① 코트 테두리 라이트업 재생 — mountLiveBoard 에서만 호출(첫 진입·종료 경기 호출 0)
function lbGlowPlay(m, root, side, ms) {
  if (lbReduced()) { LB_GLOW.skippedReduced += 1; return false; }
  const el = root.querySelector('[data-testid="lb-court-glow"]');
  if (!el) return false;
  const rgb = lbTeamGlowColor(m, side);
  el.style.setProperty('--glow-c', rgb.join(', '));
  el.style.animationDuration = `${Math.max(200, Math.round(ms))}ms`;
  el.classList.add('is-on', side);
  LB_GLOW.plays += 1;
  LB_GLOW.last = { match: m.id, side, ms: Math.round(ms), rgb: rgb.join(','), at: Date.now() };
  return true;
}

function liveBoardHtml(m, sim) {
  if (!lbBoardEnabled(m)) return '';
  const st = effectiveStatus(m);
  const live = st === 'live';
  const info = lbBoardInfo(m, sim);
  const plan = lbPlanPlay(m, sim, info);
  const badgeTxt = lbBadgeText(m, sim);
  const summary = live ? '' : (m.result && m.result.summary ? m.result.summary : '');
  const metaParts = [];
  if (summary) metaParts.push(summary);
  metaParts.push(`${fmtDate(m.kickoff)} ${fmtTime(m.kickoff)}`);
  if (m.venue) metaParts.push(m.venue);
  // v3.3.53 — 실제 점수 변동 직후 1.5초 동안만 코트 테두리 라이트업(첫 진입·종료 경기엔 없음)
  const gm = LB_MEM[m.id];
  let glowSide = '';
  let glowMs = 0;
  if (gm && gm.glow && gm.glow.until > Date.now()) {
    glowSide = gm.glow.side === 'away' ? 'away' : 'home';
    glowMs = Math.round(gm.glow.until - Date.now());
  }
  return `<section class="lb-board${live ? ' is-live' : ' is-finished'}" id="liveBoard" data-testid="live-board" data-match="${esc(m.id)}" data-sport="${esc(m.sport)}" data-status="${live ? 'live' : 'finished'}" data-play="${plan.play}" data-side="${plan.side}" data-points="${plan.points}" data-soft="${plan.soft ? '1' : '0'}" data-soft-side="${info.softSide}" data-soft-points="${info.softPoints}" data-glow="${esc(glowSide)}" data-glow-ms="${glowMs}" data-reduced="0" aria-label="움직이는 경기 중계판">
    <div class="lb-eyebrow"><span class="lb-league">${leagueLabelHtml(m)}</span></div>
    ${lbPeriodTableHtml(m, info.pd, info.sc)}
    <div class="lb-stage" data-sport="${esc(m.sport)}">
      ${lbCourtHtml(m)}
      ${lbCourtCardsHtml(m)}
      ${glowSide ? `<i class="lb-court-glow" data-testid="lb-court-glow" data-side="${esc(glowSide)}" aria-hidden="true"></i>` : ''}
      <span class="lb-badge" data-role="lb-badge" aria-hidden="true"></span>
    </div>
    ${lbScoreBarHtml(m, sim, info.sc, badgeTxt, plan)}
    ${live ? '' : `<p class="lb-fin-meta" data-testid="finished-meta">${esc(metaParts.join(' · '))}</p>`}
  </section>`;
}

// ── 실시간 기록 카드 (배구·WKBL 등 팀 주요 지표 비교 바 · 실제 detail.team_stats 만) ──
function lbTeamStatRows(m) {
  const d = detailOf(m.id);
  if (d && d.team_stats) {
    if (m.sport === 'volleyball' || m.sport === 'basketball' || m.sport === 'hockey') {
      const rows = detailTeamStatsRows(d);
      if (rows.length) return rows;
    }
    if (m.sport === 'football') {
      const rows = footballResultStatRows(d.team_stats);
      if (rows.length) return rows;
    }
  }
  if (m.live && Array.isArray(m.live.realStats)) return m.live.realStats;
  if (m.result && Array.isArray(m.result.stats)) return m.result.stats;
  return [];
}
const LB_STAT_PICK = {
  volleyball: ['공격 성공률', '블로킹', '서브 성공', '디그', '범실', '득점', '세트', '리시브'],
  basketball: ['야투', '3점슛', '자유투', '리바운드', '어시스트', '스틸', '블록', '턴오버'],
  hockey: ['유효슈팅', '페이스오프', '파워플레이', '히트', '블로킹', '페널티 시간', '턴오버'],
  football: ['점유율', '슈팅', '유효슈팅', '코너킥', '파울', '경고 / 퇴장', '오프사이드', '선방'],
};
function lbPickStatRows(sport, rows) {
  const order = LB_STAT_PICK[sport] || [];
  const out = [];
  for (const name of order) {
    const r = (rows || []).find((x) => x && x.name === name);
    if (r) out.push(r);
  }
  if (out.length) return out.slice(0, sport === 'volleyball' ? 5 : 6);
  return (rows || []).slice(0, 6);
}
function lbRecordCardHtml(m, sim) {
  if (!LB_SPORTS.has(m.sport)) return '';
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const all = lbTeamStatRows(m);
  const rows = lbPickStatRows(m.sport, all);
  if (rows.length) {
    return `<section class="card lb-record-card" data-testid="lb-record-card" data-sport="${esc(m.sport)}" data-rows="${rows.length}">
      <div class="card-head"><h2>${ico('poll', 15)} 팀 주요 지표</h2><span class="cmp-legend"><i class="cmp-dot home"></i>${esc(h.short || '')} <i class="cmp-dot away"></i>${esc(a.short || '')}</span></div>
      ${statRowsHtml(rows)}
    </section>`;
  }
  const st = detailStateOf(m.id);
  const loading = st === 'idle';
  return `<section class="card lb-record-card is-empty" data-testid="lb-record-card" data-sport="${esc(m.sport)}" data-empty="1">
    <div class="card-head"><h2>${ico('poll', 15)} 팀 주요 지표</h2></div>
    <p class="lb-record-empty" data-testid="lb-record-empty">${loading ? '팀 기록을 불러오는 중…' : '아직 표시할 팀 기록이 없어요.'}</p>
  </section>`;
}
function lbLiveChatPanelHtml(m, sim) {
  // v3.3.42 — 실시간 중계(농구·축구·하키 문자 중계 타임라인) / 실시간 기록(배구·WKBL 팀 주요 지표 비교 바)
  const parts = [];
  if (m.sport !== 'volleyball') parts.push(detailScoringLogCardHtml(m, null, { mode: 'live' }));
  parts.push(lbRecordCardHtml(m, sim));
  return parts.join('');
}

// ── 애니메이션 실행 (WAAPI · prefers-reduced-motion 존중) ─────────────────────
const LB_NS = 'http://www.w3.org/2000/svg';
function lbEl(tag, attrs) {
  const el = document.createElementNS(LB_NS, tag);
  if (attrs) Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
  return el;
}
function lbRunAnim(root, side, points, opts = {}) {
  if (!root) return;
  const token = ++lbRunToken;
  root._lbToken = token;
  const sport = root.dataset.sport;
  const seed = `${root.dataset.match}:${side}:${points}:${++lbAnimSeq}`;
  const fl = lbFlight(sport, side, points, seed);
  const ball = root.querySelector('[data-role="lb-ball"]');
  const trail = root.querySelector('[data-role="lb-trail"]');
  const ground = root.querySelector('[data-role="lb-ground"]');
  const fx = root.querySelector('[data-role="lb-fx"]');
  const badge = root.querySelector('[data-role="lb-badge"]');
  const reduced = lbReduced();
  root.dataset.lastPlay = `${side}:${points}`;
  root.dataset.playing = '1';
  if (badge) {
    badge.textContent = fl.label;
    badge.style.left = `${((fl.land[0] / LB_W) * 100).toFixed(2)}%`;
    badge.style.top = `${((fl.land[1] / LB_H) * 100).toFixed(2)}%`;
  }
  if (!opts.soft) {
    const numEl = root.querySelector(side === 'home' ? '#liveScoreHome' : '#liveScoreAway');
    if (numEl) {
      numEl.classList.remove('is-pop');
      void numEl.offsetWidth;
      numEl.classList.add('is-pop');
    }
  }
  const done = () => {
    if (root._lbToken !== token) return;
    root.classList.remove('is-playing');
    root.dataset.playing = '0';
  };
  clearTimeout(root._lbDone);
  clearTimeout(root._lbBadgeTimer);
  try {
    root.getAnimations({ subtree: true }).forEach((a) => {
      // v3.3.53 — 코트 테두리 라이트업(.lb-court-glow) 애니메이션은 점수 궤적 재생이 취소하지 않는다
      const t = a && a.effect ? a.effect.target : null;
      if (t && t.closest && t.closest('.lb-court-glow')) return;
      a.cancel();
    });
  } catch (err) {
    /* ignore */
  }
  if (reduced) {
    root.dataset.reduced = '1';
    if (badge) {
      badge.style.animationDelay = '0ms';
      badge.classList.remove('show');
      void badge.offsetWidth;
      badge.classList.add('show');
    }
    root._lbDone = setTimeout(() => {
      if (root._lbToken !== token) return;
      if (badge) badge.classList.remove('show');
      done();
    }, 1400);
    return;
  }
  root.classList.add('is-playing');
  if (ball && typeof ball.animate === 'function') {
    ball.animate(lbEaseFrames(fl.start, fl.c1, fl.c2, fl.land), { duration: fl.dur, easing: 'linear', fill: 'both' });
    ball.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1, offset: 0.94 }, { opacity: 0 }],
      { duration: fl.dur, fill: 'both' }
    );
  }
  if (trail) {
    const d = `M ${fl.start[0].toFixed(1)} ${fl.start[1].toFixed(1)} C ${fl.c1[0].toFixed(1)} ${fl.c1[1].toFixed(1)} ${fl.c2[0].toFixed(1)} ${fl.c2[1].toFixed(1)} ${fl.land[0].toFixed(1)} ${fl.land[1].toFixed(1)}`;
    trail.setAttribute('d', d);
    let len = 900;
    try {
      len = trail.getTotalLength() || 900;
    } catch (err) {
      len = 900;
    }
    trail.style.strokeDasharray = `${len} ${len}`;
    trail.style.strokeDashoffset = `${len}`;
    if (typeof trail.animate === 'function') {
      trail.animate(
        [
          { strokeDashoffset: len, opacity: 0.9 },
          { strokeDashoffset: 0, opacity: 0.9, offset: 0.9 },
          { strokeDashoffset: 0, opacity: 0 },
        ],
        { duration: fl.dur + 560, easing: 'cubic-bezier(.3,.1,.5,1)', fill: 'both' }
      );
    }
  }
  // 착지 그림자 (배구 — 황금빛 공이 코트에 닿는 순간 아래에 깔리는 옅은 그림자)
  if (ground) {
    ground.innerHTML = '';
    if (sport === 'volleyball') {
      // v3.3.45 — 15° 입체 코트: 그림자를 코트 길이축(-23°)에 맞춰 눕힌 타원으로
      const sh = lbEl('ellipse', { cx: fl.land[0], cy: fl.land[1] + 8, rx: 42, ry: 15, fill: '#2A0E00', opacity: '0' });
      sh.setAttribute('class', 'lb-shadow');
      sh.style.transformBox = 'fill-box';
      sh.style.transformOrigin = 'center';
      ground.appendChild(sh);
      if (typeof sh.animate === 'function') {
        sh.animate(
          [
            { opacity: 0, transform: 'rotate(-23deg) scale(0.4)' },
            { opacity: 0.36, transform: 'rotate(-23deg) scale(1)', offset: 0.3 },
            { opacity: 0.24, transform: 'rotate(-23deg) scale(1)', offset: 0.78 },
            { opacity: 0, transform: 'rotate(-23deg) scale(1)' },
          ],
          { duration: 940, delay: fl.dur - 30, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'both' }
        );
      }
    }
  }
  if (fx) {
    fx.innerHTML = '';
    const ringCol = sport === 'volleyball' ? '#FFE27A' : sport === 'basketball' ? '#FFE7A8' : sport === 'hockey' ? '#FF6B6B' : '#FFE08A';
    const ringR = sport === 'hockey' ? 26 : sport === 'football' ? 32 : 28;
    for (let i = 0; i < 3; i++) {
      const c = lbEl('circle', { cx: fl.land[0], cy: fl.land[1], r: ringR, fill: 'none', stroke: ringCol, 'stroke-width': '6' });
      c.setAttribute('class', 'lb-ripple');
      c.style.transformBox = 'fill-box';
      c.style.transformOrigin = 'center';
      fx.appendChild(c);
      if (typeof c.animate === 'function') {
        c.animate(
          [
            { opacity: 0, transform: 'scale(0.3)' },
            { opacity: 0.95, transform: 'scale(1)', offset: 0.18 },
            { opacity: 0, transform: 'scale(3.2)', offset: 1 },
          ],
          { duration: 920, delay: fl.dur - 40 + i * 130, easing: 'cubic-bezier(.2,.65,.25,1)', fill: 'both' }
        );
      }
    }
    // 농구 — 림 둘레 파동 (원근에 맞춘 타원)
    if (sport === 'basketball') {
      const rimWave = lbEl('ellipse', { cx: fl.land[0], cy: fl.land[1], rx: 44, ry: 17, fill: 'none', stroke: '#FFB25C', 'stroke-width': '6.4' });
      rimWave.setAttribute('class', 'lb-rim-pulse');
      rimWave.style.transformBox = 'fill-box';
      rimWave.style.transformOrigin = 'center';
      fx.appendChild(rimWave);
      if (typeof rimWave.animate === 'function') {
        rimWave.animate(
          [
            { opacity: 0, transform: 'scale(0.55)' },
            { opacity: 0.95, transform: 'scale(1)', offset: 0.2 },
            { opacity: 0, transform: 'scale(1.9)', offset: 1 },
          ],
          { duration: 760, delay: fl.dur - 50, easing: 'cubic-bezier(.2,.65,.25,1)', fill: 'both' }
        );
      }
    }
    // 축구·하키 — 골문 플래시
    if (sport === 'football' || sport === 'hockey') {
      const flash = lbEl('circle', { cx: fl.land[0], cy: fl.land[1], r: sport === 'hockey' ? 56 : 64, fill: sport === 'hockey' ? '#FF6B6B' : '#FFE08A', opacity: '0' });
      flash.setAttribute('class', 'lb-goal-flash');
      flash.style.transformBox = 'fill-box';
      flash.style.transformOrigin = 'center';
      fx.appendChild(flash);
      if (typeof flash.animate === 'function') {
        flash.animate(
          [{ opacity: 0, transform: 'scale(0.5)' }, { opacity: 0.5, transform: 'scale(1)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.6)' }],
          { duration: 920, delay: fl.dur - 60, fill: 'both' }
        );
      }
    }
  }
  if (badge) {
    // 공이 착지(림·골문 도착)하는 순간에 배지가 톡 올라온다
    badge.style.animationDelay = `${Math.max(0, fl.dur - 150)}ms`;
    badge.classList.remove('show');
    void badge.offsetWidth;
    badge.classList.add('show');
    root._lbBadgeTimer = setTimeout(() => {
      if (root._lbToken !== token) return;
      if (badge) badge.classList.remove('show');
    }, fl.dur + 1500);
  }
  root._lbDone = setTimeout(done, fl.dur + 1500);
}
function mountLiveBoard(m) {
  const root = $('liveBoard');
  if (!root || !m || root.dataset.match !== m.id) return;
  // v3.3.53 — 실제 점수 변동 직후 코트 테두리 라이트업 1.5초 (첫 진입은 data-glow 가 비어 호출 0 · v3.3.47 규칙)
  try {
    const gSide = root.dataset.glow === 'away' ? 'away' : root.dataset.glow === 'home' ? 'home' : '';
    const gMs = Number(root.dataset.glowMs) || 0;
    if (gSide && gMs > 0) lbGlowPlay(m, root, gSide, gMs);
  } catch (err) {
    /* 라이트업 실패는 화면 표시에 영향을 주지 않는다 */
  }
  const play = root.dataset.play || '';
  const mem = LB_MEM[m.id];
  if (mem && mem.playing && Date.now() >= mem.playing.until) mem.playing = null;
  if (!play) return;
  const side = root.dataset.side === 'away' ? 'away' : 'home';
  const points = Number(root.dataset.points) || 1;
  const soft = root.dataset.soft === '1' || play === 'first';
  const delay = play === 'first' ? 480 : play === 'resume' ? 140 : 160;
  setTimeout(() => {
    const cur = $('liveBoard');
    if (!cur || cur.dataset.match !== m.id) return;
    // v3.3.44 — 축구·하키 실시간 득점은 대형 3D 연출이 궤적·배지까지 대신한다(작은 SVG 공 궤적과 겹치지 않게)
    // v3.3.45 — 농구 3점슛(+3)도 대형 3-POINTER 3D 가 대신한다 (1·2점 점수는 기존 공 궤적 유지)
    const big3d = play === 'score' && ((m.sport === 'football' || m.sport === 'hockey') || (m.sport === 'basketball' && points === 3));
    if (big3d) {
      const numEl = cur.querySelector(side === 'home' ? '#liveScoreHome' : '#liveScoreAway');
      if (numEl) {
        numEl.classList.remove('is-pop');
        void numEl.offsetWidth;
        numEl.classList.add('is-pop');
      }
      return;
    }
    lbRunAnim(cur, side, points, { soft });
  }, delay);
}

// ═════════════════════════════════════════════════════════════════════════════
// v3.3.44 — 대형 3D 입체 연출(축구 4종 · 하키 2종) + Web Audio 합성 효과음(0원)
//   · 축구: GOAL! · YELLOW CARD · RED CARD · VAR CHECK / 하키: GOAL! · POWER PLAY
//   · 2.5D 피치·링크 위에 60fps CSS 3D(원근 틸트·플립·펀치 스케일·스페큘러 스윕·둘레 글로우) ~2.2초
//   · 효과음: MY 알림음 ON(feedSoundOn) · 첫 제스처에서 언락된 AudioContext · prefers-reduced-motion 이면 무음
//   · 자동 트리거: 열려 있는 진행 중 경기의 '새' 이벤트만(첫 진입·기존 이력·중복 재생 0)
// ═════════════════════════════════════════════════════════════════════════════
const LB_FX3D_MS = 2250;
// v3.3.45 — 축구 PENALTY · 배구 SERVICE ACE · 농구 3-POINTER 장면형 3D 추가 (배구·농구는 기존 일반 연출 pill 도 함께)
const LB_FX3D_ORDER = {
  football: ['goal', 'yellow', 'red', 'var', 'penalty'],
  hockey: ['goal', 'pp'],
  volleyball: ['point', 'ace'],
  basketball: ['score', 'three'],
};
const LB_FX3D_LABEL = { goal: 'GOAL', yellow: 'YELLOW', red: 'RED', var: 'VAR', penalty: 'PENALTY', pp: 'POWER PLAY', point: '일반', ace: 'ACE', score: '일반', three: '3PT' };
const LB_FX = { plays: 0, byKind: {}, sounds: 0, soundByKind: {}, lastKind: '', lastSound: '', lastSilent: '', lastError: '', lastAt: 0, active: '', until: 0, timer: 0, clearTimer: 0, queue: [], lastSync: null };
const LB_FX_MEM = {};

function lbFxId(sport, kind) {
  if (sport === 'football') return kind === 'goal' ? 'fb-goal' : kind === 'yellow' ? 'fb-yellow' : kind === 'red' ? 'fb-red' : kind === 'var' ? 'fb-var' : kind === 'penalty' ? 'fb-penalty' : '';
  if (sport === 'hockey') return kind === 'goal' ? 'hk-goal' : kind === 'pp' ? 'hk-pp' : '';
  if (sport === 'volleyball') return kind === 'ace' ? 'vb-ace' : '';
  if (sport === 'basketball') return kind === 'three' ? 'bk-3pt' : '';
  return '';
}
function lbFxSub(parts) {
  return (parts || []).filter((x) => x != null && String(x).trim() !== '').map((x) => String(x).trim()).join(' · ');
}
function lbFxNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

// ── 3D 연출 마크업 (인라인 SVG 베벨 · 글래스 플레이트 · 스페큘러 스윕) ──────────
function lbFxSoccerSvg() {
  return `<svg class="fx3d-ball-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="fx3d-ball-g" cx="34%" cy="26%" r="82%">
        <stop offset="0" stop-color="#FFFFFF"/><stop offset=".42" stop-color="#EDF2F8"/><stop offset=".76" stop-color="#B4C0CF"/><stop offset="1" stop-color="#6E7C8F"/>
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="46" fill="url(#fx3d-ball-g)" stroke="#5E6B7D" stroke-width="2"/>
    <path d="M50 21 L66 33 L60 51 L40 51 L34 33 Z" fill="#1A2331"/>
    <path d="M50 21 L50 6 M66 33 L80 27 M60 51 L70 67 M40 51 L30 67 M34 33 L20 27" fill="none" stroke="#1A2331" stroke-width="3.4" opacity=".82"/>
    <path d="M34 33 L22 40 M66 33 L78 40 M60 51 L62 74 M40 51 L38 74" fill="none" stroke="#25303F" stroke-width="2.6" opacity=".6"/>
    <path d="M16 56 Q20 74 36 84 M84 56 Q80 74 64 84" fill="none" stroke="#26313F" stroke-width="2.4" opacity=".55"/>
    <ellipse cx="34" cy="27" rx="17" ry="8.6" fill="#FFFFFF" opacity=".78" transform="rotate(-30 34 27)"/>
    <circle cx="50" cy="50" r="44.4" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity=".55"/>
  </svg>`;
}
function lbFxPuckSvg() {
  return `<svg class="fx3d-puck-svg" viewBox="0 0 120 72" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="fx3d-puck-g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4A5668"/><stop offset=".45" stop-color="#1A2230"/><stop offset="1" stop-color="#070B11"/>
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="51" rx="54" ry="19" fill="#04070C"/>
    <rect x="6" y="27" width="108" height="24" fill="#0A0F17"/>
    <ellipse cx="60" cy="27" rx="54" ry="19" fill="url(#fx3d-puck-g)" stroke="#67788E" stroke-width="2"/>
    <ellipse cx="60" cy="27" rx="41" ry="12.5" fill="none" stroke="#2B3747" stroke-width="2.2"/>
    <ellipse cx="48" cy="21" rx="20" ry="5.4" fill="#FFFFFF" opacity=".22"/>
  </svg>`;
}
function lbFxShieldSvg() {
  return `<svg class="fx3d-shield-svg" viewBox="0 0 160 170" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="fx3d-sh-chrome" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#FFFFFF"/><stop offset=".22" stop-color="#C6D6EC"/><stop offset=".5" stop-color="#7E95B6"/><stop offset=".76" stop-color="#E8F1FC"/><stop offset="1" stop-color="#8FA5C4"/>
      </linearGradient>
      <linearGradient id="fx3d-sh-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#2E6FE0"/><stop offset=".45" stop-color="#173C92"/><stop offset="1" stop-color="#0A1C4E"/>
      </linearGradient>
      <linearGradient id="fx3d-sh-slash" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset=".5" stop-color="#CFE6FF" stop-opacity=".9"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="M80 12 L146 30 V82 C146 116 120 142 80 158 C40 142 14 116 14 82 V30 Z" fill="url(#fx3d-sh-chrome)"/>
    <path d="M80 12 L146 30 V82 C146 116 120 142 80 158 C40 142 14 116 14 82 V30 Z" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".8"/>
    <path d="M80 22 L136 37 V82 C136 111 114 133 80 147 C46 133 24 111 24 82 V37 Z" fill="url(#fx3d-sh-glass)"/>
    <path d="M80 22 L136 37 V82 C136 111 114 133 80 147 C46 133 24 111 24 82 V37 Z" fill="none" stroke="#9CC4FF" stroke-width="2.4" opacity=".9"/>
    <path d="M36 96 L112 40 L128 45 L52 110 Z" fill="url(#fx3d-sh-slash)" opacity=".6"/>
    <path d="M52 36 L58 140 M108 36 L102 140" stroke="#8FB7F0" stroke-width="3" opacity=".45"/>
    <path d="M62 52 L80 66 L98 52 L92 94 L80 106 L68 94 Z" fill="none" stroke="#BFD9FF" stroke-width="2.6" opacity=".62"/>
  </svg>`;
}
function lbFxPlate(o) {
  const st = `--cx:${o.cx};--cy:${o.cy};--pw:${o.w};--ts:${o.ts};--acc:${o.acc};--ry:${o.ry == null ? '-22deg' : o.ry};--rx:${o.rx == null ? '12deg' : o.rx};--rz:${o.rz == null ? '-4deg' : o.rz}`;
  return `<div class="fx3d-plate${o.cls ? ` ${o.cls}` : ''}" style="${st}">
      <i class="fx3d-accent" aria-hidden="true"></i>
      <strong class="fx3d-title">${esc(o.title)}</strong>
      ${o.sub ? `<span class="fx3d-sub">${esc(o.sub)}</span>` : ''}
      <i class="fx3d-sheen" aria-hidden="true"></i>
    </div>`;
}
// ── v3.3.45 — 장면형 3D 연출 공통 헬퍼 (발광 점 궤적 · 글래스 배너 + 아래 언더라인 · 장면 원화 SVG) ──
function lbFxMixHex(a, b, t) {
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const pa = hex(a);
  const pb = hex(b);
  const k = Math.max(0, Math.min(1, t));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}
// 이차 베지어 곡선을 따라 점들이 순서대로 켜지는 '발광 점 궤적' (transform·opacity 만 사용)
function lbFxDots(o) {
  const n = o.n || 18;
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const x = u * u * o.p0[0] + 2 * u * t * o.c[0] + t * t * o.p1[0];
    const y = u * u * o.p0[1] + 2 * u * t * o.c[1] + t * t * o.p1[1];
    const delay = Math.round(o.delay + o.span * Math.pow(t, 0.94));
    const size = (o.size || 1) * (0.78 + 0.6 * t);
    const col = o.grad ? lbFxMixHex(o.grad[0], o.grad[1], t) : (o.color || '#FFE08A');
    out.push(`<i class="fx3d-dot${o.cls ? ` ${o.cls}` : ''}" style="left:${((x / 1344) * 100).toFixed(2)}%;top:${((y / 756) * 100).toFixed(2)}%;--d:${delay}ms;--s:${size.toFixed(2)};--c:${col}"></i>`);
  }
  return out.join('');
}
// 프프스트 글라스 배너(제목 + 선택 부제) + 배너 바로 아래 발광 언더라인 바
function lbFxBanner(o) {
  return `<div class="fx3d-banner" style="--cx:${o.cx};--cy:${o.cy};--pw:${o.w};--acc:${o.acc};--ul:${o.ul || '10%'}">
      <div class="fx3d-plate is-banner" style="--ts:${o.ts}">
        <strong class="fx3d-title">${esc(o.title)}</strong>
        ${o.sub ? `<span class="fx3d-sub">${esc(o.sub)}</span>` : ''}
        <i class="fx3d-sheen" aria-hidden="true"></i>
      </div>
      <i class="fx3d-ul" aria-hidden="true"></i>
    </div>`;
}
function lbFxReticleSvg() {
  return `<svg class="fx3d-ret-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <circle cx="50" cy="50" r="30" fill="none" stroke="#FFD27A" stroke-width="4.6"/>
    <circle cx="50" cy="50" r="16" fill="none" stroke="#FFE9B8" stroke-width="3.4" opacity=".9"/>
    <path d="M50 2 V16 M50 84 V98 M2 50 H16 M84 50 H98" fill="none" stroke="#FFD27A" stroke-width="4.6" stroke-linecap="round"/>
  </svg>`;
}
function lbFxVolleySvg() {
  return `<svg class="fx3d-vb-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="fxVbBallG" cx="34%" cy="26%" r="82%">
        <stop offset="0" stop-color="#FFFFFF"/><stop offset=".4" stop-color="#FFF6DE"/><stop offset=".74" stop-color="#E7D29A"/><stop offset="1" stop-color="#9C7F44"/>
      </radialGradient>
    </defs>
    <circle cx="60" cy="60" r="55" fill="url(#fxVbBallG)" stroke="#8C743E" stroke-width="2"/>
    <g fill="none" stroke="#C2A25C" stroke-width="3.2" stroke-linecap="round" opacity=".95">
      <path d="M60 6 C 36 30 31 56 42 112"/>
      <path d="M60 6 C 88 26 94 52 82 112"/>
      <path d="M9 50 C 30 60 46 62 60 74 C 76 62 94 55 112 50"/>
      <path d="M16 88 C 34 80 50 84 62 98 C 76 84 92 78 106 80"/>
      <path d="M60 6 C 52 28 57 44 60 74"/>
    </g>
    <ellipse cx="41" cy="31" rx="19" ry="10" fill="#FFFFFF" opacity=".82" transform="rotate(-28 41 31)"/>
    <circle cx="60" cy="60" r="53" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity=".5"/>
  </svg>`;
}
function lbFxBkbSvg() {
  return `<svg class="fx3d-bk-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="fxBkBallG" cx="34%" cy="28%" r="80%">
        <stop offset="0" stop-color="#FFC182"/><stop offset=".42" stop-color="#F17D30"/><stop offset=".8" stop-color="#C9541A"/><stop offset="1" stop-color="#8A360D"/>
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="47" fill="url(#fxBkBallG)" stroke="#7C2F0A" stroke-width="2"/>
    <path d="M3 50 H97 M50 3 V97 M18 16 Q50 50 82 16 M18 84 Q50 50 82 84 M10 28 Q50 44 90 28 M10 72 Q50 56 90 72" fill="none" stroke="#56200A" stroke-width="3.1" opacity=".85"/>
    <ellipse cx="35" cy="28" rx="18" ry="9" fill="#FFFFFF" opacity=".5" transform="rotate(-28 35 28)"/>
    <circle cx="50" cy="50" r="45" fill="none" stroke="#FFD9A8" stroke-width="1.6" opacity=".45"/>
  </svg>`;
}
// 축구 PENALTY — 밤 경기장 골대 정면 장면 (하늘·관중석·조명탑·골대·네트·잔디·라인)
function lbFxFloodBank(cx, cy, rot) {
  let dots = '';
  for (const ry of [-15, 0, 15]) for (const rx of [-39, -13, 13, 39]) dots += `<circle cx="${rx}" cy="${ry}" r="5.6" fill="#F4FAFF" opacity=".95"/>`;
  return `<g transform="translate(${cx} ${cy}) rotate(${rot})">
      <ellipse cx="0" cy="0" rx="122" ry="78" fill="url(#fxPenLamp)"/>
      <rect x="-52" y="-27" width="104" height="54" rx="7" fill="#0A1524" opacity=".82"/>
      ${dots}
    </g>`;
}
function lbFxPenScene() {
  return `<svg class="fx3d-art fx3d-art-pen" viewBox="0 0 1344 756" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="fxPenSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#02060C"/><stop offset=".3" stop-color="#061220"/><stop offset=".62" stop-color="#0A1B2E"/><stop offset=".625" stop-color="#174A2B"/><stop offset="1" stop-color="#08200F"/>
      </linearGradient>
      <radialGradient id="fxPenHalo" cx="50%" cy="4%" r="66%">
        <stop offset="0" stop-color="#86B8EA" stop-opacity=".34"/><stop offset=".45" stop-color="#3B6CA4" stop-opacity=".12"/><stop offset="1" stop-color="#0A1422" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="fxPenLamp" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#EAF5FF" stop-opacity=".9"/><stop offset=".3" stop-color="#A9CDF6" stop-opacity=".42"/><stop offset="1" stop-color="#7FB0E8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="fxPenTier" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0F2036"/><stop offset="1" stop-color="#07111E"/>
      </linearGradient>
      <linearGradient id="fxPenGrass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#256038"/><stop offset=".32" stop-color="#184A2A"/><stop offset=".72" stop-color="#0E301B"/><stop offset="1" stop-color="#06170C"/>
      </linearGradient>
      <linearGradient id="fxPenGrain" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3E8F5A" stop-opacity=".26"/><stop offset=".5" stop-color="#2A6B42" stop-opacity=".06"/><stop offset="1" stop-color="#08200F" stop-opacity=".55"/>
      </linearGradient>
      <linearGradient id="fxPenFrame" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#F6FAFD"/><stop offset=".46" stop-color="#C3D0DD"/><stop offset="1" stop-color="#E9F0F7"/>
      </linearGradient>
      <linearGradient id="fxPenFrameV" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#B9C7D6"/><stop offset="1" stop-color="#8FA0B2"/>
      </linearGradient>
      <linearGradient id="fxPenNetShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0B1828" stop-opacity=".72"/><stop offset=".34" stop-color="#0B1828" stop-opacity=".34"/><stop offset="1" stop-color="#0B1828" stop-opacity=".06"/>
      </linearGradient>
      <pattern id="fxPenNet" width="18" height="17" patternUnits="userSpaceOnUse" patternTransform="skewX(-3)">
        <path d="M0 0H18M0 0V17" fill="none" stroke="#E6F0FA" stroke-opacity=".6" stroke-width="1.25"/>
      </pattern>
      <pattern id="fxPenNetTop" width="15" height="9" patternUnits="userSpaceOnUse">
        <path d="M0 0H15M0 0V9" fill="none" stroke="#DCE8F4" stroke-opacity=".4" stroke-width="1"/>
      </pattern>
      <radialGradient id="fxPenVign" cx="50%" cy="54%" r="74%">
        <stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".66"/>
      </radialGradient>
    </defs>
    <rect width="1344" height="756" fill="url(#fxPenSky)"/>
    <rect width="1344" height="474" fill="url(#fxPenHalo)"/>
    <path d="M560 0 L784 0 L1060 474 L284 474 Z" fill="#BFDDFF" opacity=".045"/>
    <path d="M0 168 Q672 92 1344 168 L1344 236 Q672 178 0 236 Z" fill="#0E1E33"/>
    <path d="M0 168 Q672 92 1344 168" fill="none" stroke="#2B4C6E" stroke-width="2.4" opacity=".7"/>
    <path d="M0 236 Q672 178 1344 236 L1344 268 Q672 214 0 268 Z" fill="#0A1728"/>
    <path d="M0 268 Q672 214 1344 268 L1344 450 L0 450 Z" fill="url(#fxPenTier)"/>
    <path d="M0 268 Q672 214 1344 268" fill="none" stroke="#1B3552" stroke-width="2" opacity=".8"/>
    <g fill="#0E2036" opacity=".75">
      <rect x="70" y="284" width="24" height="164"/><rect x="250" y="278" width="24" height="170"/><rect x="520" y="270" width="24" height="178"/>
      <rect x="800" y="270" width="24" height="178"/><rect x="1070" y="278" width="24" height="170"/><rect x="1250" y="284" width="24" height="164"/>
    </g>
    ${lbFxFloodBank(196, 70, -32)}${lbFxFloodBank(1148, 70, 32)}
    <rect y="450" width="1344" height="22" fill="#091524"/>
    <line x1="0" y1="450" x2="1344" y2="450" stroke="#1F3A57" stroke-width="1.6" opacity=".8"/>
    <rect y="470" width="1344" height="286" fill="url(#fxPenGrass)"/>
    <rect y="470" width="1344" height="22" fill="#2F7A48" opacity=".2"/>
    <rect y="514" width="1344" height="46" fill="#0B2A17" opacity=".3"/>
    <rect y="560" width="1344" height="62" fill="#2A6E40" opacity=".12"/>
    <rect y="622" width="1344" height="62" fill="#071E0F" opacity=".36"/>
    <rect y="684" width="1344" height="72" fill="#245F38" opacity=".1"/>
    <rect y="470" width="1344" height="70" fill="#A8D0FF" opacity=".05"/>
    <rect y="470" width="1344" height="286" fill="url(#fxPenGrain)"/>
    <rect y="474" width="1344" height="4.6" fill="#E8F1EA" opacity=".72"/>
    <rect y="517" width="1344" height="4.2" fill="#E8F1EA" opacity=".44"/>
    <polygon points="396,264 948,264 948,474 396,474" fill="url(#fxPenNet)"/>
    <polygon points="396,264 948,264 948,474 396,474" fill="url(#fxPenNetShade)"/>
    <polygon points="358,252 396,264 396,474 358,478" fill="url(#fxPenNet)" opacity=".8"/>
    <polygon points="986,252 948,264 948,474 986,478" fill="url(#fxPenNet)" opacity=".8"/>
    <polygon points="358,250 986,250 948,264 396,264" fill="url(#fxPenNetTop)"/>
    <polygon points="358,250 986,250 948,264 396,264" fill="#0B1828" opacity=".5"/>
    <polygon points="360,253 984,253 984,478 360,478" fill="url(#fxPenNet)" opacity=".15"/>
    <rect x="342" y="236" width="660" height="17" rx="2.5" fill="url(#fxPenFrame)"/>
    <rect x="342" y="249" width="660" height="4" fill="#7E8FA2" opacity=".5"/>
    <rect x="344" y="236" width="16" height="246" rx="2.5" fill="url(#fxPenFrameV)"/>
    <rect x="984" y="236" width="16" height="246" rx="2.5" fill="url(#fxPenFrameV)"/>
    <rect x="341" y="235.6" width="662" height="2.4" fill="#FFFFFF" opacity=".8"/>
    <rect width="1344" height="756" fill="url(#fxPenVign)"/>
  </svg>`;
}
// v3.3.45 — 배구 SERVICE ACE: 15° 입체 코트 위 서브 궤적 (홈 서브 = 아래 왼쪽 → 위 오른쪽 코트 · 원정 서브는 반대)
function lbVbAcePath(side) {
  const away = side === 'away';
  const s0 = away ? 0.93 : 0.07;
  const t0 = away ? 0.50 : 0.52;
  const s1 = away ? 0.20 : 0.80;
  const t1 = away ? 0.58 : 0.40;
  const start = lbVbPt(s0, t0);
  const land = lbVbPt(s1, t1);
  const tCross = t0 + ((t1 - t0) * (0.5 - s0)) / (s1 - s0);
  const apexY = lbVbNetTopY(Math.max(0, Math.min(1, tCross))) - 26;
  const a = lbArc(start, land, apexY, 0.2);
  const k0 = away ? 0.72 : 1.02;
  const k1 = away ? 1.04 : 0.78;
  return { start, c1: a.c1, c2: a.c2, land, k0, k1 };
}
function lbVbCubic(p, t) {
  const u = 1 - t;
  return [
    u * u * u * p.start[0] + 3 * u * u * t * p.c1[0] + 3 * u * t * t * p.c2[0] + t * t * t * p.land[0],
    u * u * u * p.start[1] + 3 * u * u * t * p.c1[1] + 3 * u * t * t * p.c2[1] + t * t * t * p.land[1],
  ];
}
function lbFxDotsCubic(o) {
  const n = o.n || 22;
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const q = lbVbCubic(o.p, t);
    const delay = Math.round(o.delay + o.span * Math.pow(t, 0.92));
    const sc = (o.scale0 + (o.scale1 - o.scale0) * t) * (o.size || 1);
    const col = lbFxMixHex(o.grad[0], o.grad[1], t);
    out.push(`<i class="fx3d-dot${o.cls ? ` ${o.cls}` : ''}" style="left:${((q[0] / 1344) * 100).toFixed(2)}%;top:${((q[1] / 756) * 100).toFixed(2)}%;--d:${delay}ms;--s:${sc.toFixed(2)};--c:${col}"></i>`);
  }
  return out.join('');
}
// 3D 호스트가 뜬 뒤 공을 궤적 위로 날린다 (WAAPI · transform/opacity 만)
function lbFxVbAceAnim(host, info) {
  if (!host || lbReduced()) return;
  const el = host.querySelector('.fx3d-vb-ball-in');
  if (!el || typeof el.animate !== 'function') return;
  const p = lbVbAcePath(info && info.side === 'away' ? 'away' : 'home');
  const px2cqw = 100 / 1344;
  const frames = [];
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const q = lbVbCubic(p, t);
    const dx = (q[0] - p.land[0]) * px2cqw;
    const dy = (q[1] - p.land[1]) * px2cqw;
    const k = p.k0 + (p.k1 - p.k0) * t;
    frames.push({ offset: +(t * 0.54).toFixed(4), transform: `translate(${dx.toFixed(2)}cqw, ${dy.toFixed(2)}cqw) scale(${k.toFixed(3)})` });
  }
  frames.push({ offset: 0.59, transform: `translate(0, .5cqw) scale(${(p.k1 * 1.06).toFixed(3)}, ${(p.k1 * 0.92).toFixed(3)})` });
  frames.push({ offset: 0.66, transform: `translate(0, .3cqw) scale(${p.k1.toFixed(3)})` });
  frames.push({ offset: 1, transform: `translate(0, .3cqw) scale(${p.k1.toFixed(3)})` });
  try {
    el.animate(frames, { duration: LB_FX3D_MS, easing: 'linear', fill: 'both' });
  } catch (err) { /* ignore */ }
}
// 농구 3-POINTER — 우드 코트·양쪽 골대(백보드·림·네트·지지대) 장면
function lbFxThreeScene() {
  const planks = [];
  for (let i = 1; i <= 15; i++) {
    const t = i / 16;
    const y = 256 + Math.pow(t, 1.22) * 278;
    const k = (y - 256) / 278;
    const xl = 312 + (166 - 312) * k;
    const xr = 1032 + (1180 - 1032) * k;
    planks.push(`<line x1="${xl.toFixed(1)}" y1="${y.toFixed(1)}" x2="${xr.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#7A4A24" stroke-opacity=".26" stroke-width="1.5"/>`);
  }
  const arc = (cx, cy, rx, ry, a0, a1, n) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + (a1 - a0) * (i / n)) * Math.PI) / 180;
      pts.push(`${(cx + rx * Math.cos(a)).toFixed(1)} ${(cy + ry * Math.sin(a)).toFixed(1)}`);
    }
    return `M ${pts[0]} L ${pts.slice(1).join(' L ')}`;
  };
  const arcR = arc(1055, 256, 222, 258, 180, 68, 22);
  const arcL = arc(289, 256, 222, 258, 0, 112, 22);
  const hoop = `
    <polygon points="1098,230 1150,250 1146,268 1096,248" fill="url(#fxBkMetal)"/>
    <polygon points="1146,250 1164,254 1156,392 1138,388" fill="url(#fxBkMetal)"/>
    <polygon points="1128,390 1224,424 1220,458 1124,424" fill="url(#fxBkMetal2)"/>
    <polygon points="1076,203 1100,232 1092,284 1068,254" fill="rgba(190,215,240,.3)" stroke="#EAF2FA" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="1079,226 1088,238 1084,266 1075,252" fill="none" stroke="#FF9A4A" stroke-width="2.4"/>
    <line x1="1060" y1="256" x2="1072" y2="257" stroke="#FF8A3D" stroke-width="4"/>
    <ellipse cx="1040" cy="256" rx="22" ry="8.5" fill="none" stroke="#FF7A2A" stroke-width="4.2"/>
    <path d="M1020 258 L1032 288 M1030 261 L1038 289 M1040 262 L1043 290 M1050 261 L1048 289 M1060 258 L1054 286 M1024 272 H1056 M1028 281 H1052" fill="none" stroke="#F3F6F9" stroke-width="1.6" opacity=".85"/>`;
  const marks = `
    <line x1="940" y1="322" x2="940" y2="331"/><line x1="970" y1="322" x2="970" y2="331"/><line x1="1000" y1="322" x2="1000" y2="330"/>
    <line x1="940" y1="403" x2="940" y2="413"/><line x1="970" y1="403" x2="970" y2="413"/><line x1="1000" y1="403" x2="1000" y2="413"/><line x1="1030" y1="402" x2="1030" y2="412"/>`;
  return `<svg class="fx3d-art fx3d-art-bk" viewBox="0 0 1344 756" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="fxBkBg" cx="50%" cy="38%" r="74%">
        <stop offset="0" stop-color="#16243A"/><stop offset=".55" stop-color="#0C1526"/><stop offset="1" stop-color="#070C17"/>
      </radialGradient>
      <linearGradient id="fxBkFloor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#22314A"/><stop offset="1" stop-color="#121B2A"/>
      </linearGradient>
      <linearGradient id="fxBkWood" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#D19A5E"/><stop offset=".5" stop-color="#BE8248"/><stop offset="1" stop-color="#9C6231"/>
      </linearGradient>
      <radialGradient id="fxBkWoodSheen" cx="50%" cy="26%" r="52%">
        <stop offset="0" stop-color="#FFE2B4" stop-opacity=".34"/><stop offset=".5" stop-color="#FFD49A" stop-opacity=".1"/><stop offset="1" stop-color="#FFD49A" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="fxBkMetal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#9AAABD"/><stop offset=".5" stop-color="#65758A"/><stop offset="1" stop-color="#2F3C4E"/>
      </linearGradient>
      <linearGradient id="fxBkMetal2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3C4A5E"/><stop offset="1" stop-color="#1A2433"/>
      </linearGradient>
      <clipPath id="fxBkWoodClip"><polygon points="312,256 1032,256 1180,534 166,534"/></clipPath>
      <radialGradient id="fxBkVign" cx="50%" cy="48%" r="76%">
        <stop offset=".56" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".62"/>
      </radialGradient>
    </defs>
    <rect width="1344" height="756" fill="url(#fxBkBg)"/>
    <polygon points="84,548 1260,548 1260,567 84,567" fill="#0B121D"/>
    <polygon points="298,250 1032,250 1260,548 84,548" fill="url(#fxBkFloor)"/>
    <polygon points="298,250 1032,250 1260,548 84,548" fill="none" stroke="#2A3A50" stroke-width="1.8" opacity=".8"/>
    <line x1="84" y1="548" x2="1260" y2="548" stroke="#33465E" stroke-width="2.2" opacity=".7"/>
    <polygon points="312,256 1032,256 1180,534 166,534" fill="url(#fxBkWood)"/>
    <g clip-path="url(#fxBkWoodClip)">
      ${planks.join('')}
      <ellipse cx="690" cy="330" rx="460" ry="130" fill="url(#fxBkWoodSheen)"/>
    </g>
    <g fill="none" stroke="#F7F0E6" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" opacity=".92">
      <polygon points="312,256 1032,256 1180,534 166,534"/>
      <line x1="672" y1="256" x2="672" y2="534"/>
      <ellipse cx="672" cy="372" rx="82" ry="32"/>
      <path d="${arcR}"/><path d="${arcL}"/>
      <polygon points="905,333 1012,331 1080,402 905,400"/>
      <polygon points="439,333 332,331 264,402 439,400"/>
      <path d="M905 334 A80 33 0 0 0 905 400"/>
      <path d="M905 334 A80 33 0 0 1 905 400" stroke-dasharray="9 9"/>
      <path d="M439 334 A80 33 0 0 1 439 400"/>
      <path d="M439 334 A80 33 0 0 0 439 400" stroke-dasharray="9 9"/>
      <ellipse cx="1040" cy="388" rx="36" ry="14"/>
      <ellipse cx="304" cy="388" rx="36" ry="14"/>
    </g>
    <g stroke="#F7F0E6" stroke-width="2.6" opacity=".85" stroke-linecap="round">
      ${marks}
      <g transform="translate(1344 0) scale(-1 1)">${marks}</g>
    </g>
    ${hoop}
    <g transform="translate(1344 0) scale(-1 1)">${hoop}</g>
    <rect width="1344" height="756" fill="url(#fxBkVign)"/>
  </svg>`;
}

function lbFxHtml(id, info) {
  const o = info || {};
  const sub = o.sub || '';
  if (id === 'fb-goal') {
    const home = o.side === 'home';
    const gx = home ? '79.8%' : '20.2%';
    const gy = '47.6%';
    const dx = home ? '23.8cqw' : '-23.8cqw';
    return `<div class="fx3d fx3d-fb-goal">
      <i class="fx3d-glow is-gold" aria-hidden="true"></i>
      <i class="fx3d-shock" style="--gx:${gx};--gy:${gy}" aria-hidden="true"><i class="fx3d-flare"></i><i class="fx3d-ring r1"></i><i class="fx3d-ring r2"></i><i class="fx3d-ring r3"></i></i>
      <div class="fx3d-ball" style="left:${gx};top:${gy}"><i class="fx3d-ball-in" style="--dx:${dx};--dy:4.3cqw">${lbFxSoccerSvg()}</i></div>
      ${lbFxPlate({ cx: '54%', cy: '33%', w: '54%', ts: '10.6cqw', acc: '#FFC94A', ry: home ? '22deg' : '-22deg', rz: home ? '4deg' : '-4deg', title: 'GOAL!', sub })}
    </div>`;
  }
  if (id === 'fb-yellow') {
    return `<div class="fx3d fx3d-fb-yellow">
      <i class="fx3d-glow is-amber" aria-hidden="true"></i>
      <i class="fx3d-card is-yellow" aria-hidden="true"><i class="fx3d-card-face"><i class="fx3d-card-gloss"></i><i class="fx3d-sheen"></i></i></i>
      ${lbFxPlate({ cx: '67%', cy: '51%', w: '56%', ts: '7.2cqw', acc: '#FFC94A', ry: '-16deg', rx: '10deg', rz: '-2deg', title: 'YELLOW CARD', sub })}
    </div>`;
  }
  if (id === 'fb-red') {
    return `<div class="fx3d fx3d-fb-red">
      <i class="fx3d-glow is-red" aria-hidden="true"></i>
      <i class="fx3d-pitchglow is-red" aria-hidden="true"></i>
      <i class="fx3d-card is-red" aria-hidden="true"><i class="fx3d-card-face"><i class="fx3d-card-gloss"></i><i class="fx3d-sheen"></i></i></i>
      ${lbFxPlate({ cx: '50%', cy: '66%', w: '52%', ts: '9.8cqw', acc: '#FF5A62', ry: '-12deg', rx: '10deg', rz: '0deg', title: 'RED CARD', sub })}
    </div>`;
  }
  if (id === 'fb-var') {
    return `<div class="fx3d fx3d-fb-var">
      <i class="fx3d-glow is-cyan" aria-hidden="true"></i>
      <div class="fx3d-vset" aria-hidden="true"><i class="fx3d-vback"></i><i class="fx3d-vframe"><i class="fx3d-vscan"></i></i></div>
      ${lbFxPlate({ cx: '46%', cy: '47%', w: '56%', ts: '8.4cqw', acc: '#54E1FF', ry: '20deg', rx: '12deg', rz: '-3deg', title: 'VAR CHECK', sub })}
    </div>`;
  }
  if (id === 'hk-goal') {
    const home = o.side !== 'away';
    const gx = home ? '81.25%' : '18.75%';
    const gy = '48.7%';
    const dx = home ? '-21cqw' : '21cqw';
    const sx = home ? '55%' : '45%';
    const clx = home ? '66%' : '4%';
    return `<div class="fx3d fx3d-hk-goal${home ? '' : ' is-left'}">
      <i class="fx3d-glow is-red" aria-hidden="true"></i>
      <i class="fx3d-creaselight" style="left:${clx}" aria-hidden="true"></i>
      <div class="fx3d-puck" style="left:${gx};top:${gy}"><i class="fx3d-puck-trail" aria-hidden="true"></i><i class="fx3d-puck-in" style="--dx:${dx};--dy:2.4cqw">${lbFxPuckSvg()}</i></div>
      ${lbFxPlate({ cx: home ? '73%' : '27%', cy: '30%', w: '48%', ts: '8.6cqw', acc: '#FF4D5A', ry: home ? '16deg' : '-16deg', rx: '12deg', rz: home ? '3deg' : '-3deg', title: 'GOAL!', sub, cls: 'is-hk' })}
      <div class="fx3d-siren" style="left:${sx};top:30%" aria-hidden="true"><i class="fx3d-siren-halo"></i><i class="fx3d-siren-beam b1"></i><i class="fx3d-siren-beam b2"></i><i class="fx3d-siren-dome"></i><i class="fx3d-siren-base"></i></div>
    </div>`;
  }
  if (id === 'fb-penalty') {
    // v3.3.45 — 골대 정면 밤 경기장 장면 + 글라스 PENALTY 배너 + 황금 십자 조준링·발광 점 궤적
    return `<div class="fx3d fx3d-fb-penalty is-scene">
      <i class="fx3d-cam" aria-hidden="true">
        ${lbFxPenScene()}
        <i class="fx3d-pen-ring"><i class="fx3d-pen-tk l"></i><i class="fx3d-pen-tk r"></i><i class="fx3d-pen-tk b"></i></i>
        <i class="fx3d-pen-ball">${lbFxSoccerSvg()}</i>
        ${lbFxDots({ p0: [676, 548], c: [760, 372], p1: [905, 312], n: 18, delay: 340, span: 1020, size: 1.0, grad: ['#FFE9A8', '#FFB43C'] })}
        <i class="fx3d-pen-ret">${lbFxReticleSvg()}</i>
        <i class="fx3d-pen-burst"></i>
        <i class="fx3d-pen-flash"></i>
      </i>
      ${lbFxBanner({ cx: '50%', cy: '15.4%', w: '50%', ts: '6.9cqw', acc: '#FFC94A', title: 'PENALTY', sub, ul: '10%' })}
      <i class="fx3d-glow is-gold" aria-hidden="true"></i>
    </div>`;
  }
  if (id === 'vb-ace') {
    // v3.3.45 — 15° 입체 배구 코트(실제 코트 원화) 위에 시안·골드 발광 점 궤적 + 임팩트 스파크
    //   · 홈 서브 = 화면 아래 왼쪽 코트 → 대각 네트 위 → 위 오른쪽(원정) 코트 착지 · 원정 서브는 반대
    const side = o.side === 'away' ? 'away' : 'home';
    const p = lbVbAcePath(side);
    const lx = ((p.land[0] / 1344) * 100).toFixed(2);
    const ly = ((p.land[1] / 756) * 100).toFixed(2);
    return `<div class="fx3d fx3d-vb-ace is-scene" data-side="${side}">
      <i class="fx3d-cam" aria-hidden="true">
        <i class="fx3d-vb-shade"></i>
        ${lbFxDotsCubic({ p, n: 24, delay: 150, span: 900, size: 1.0, grad: ['#86EEFF', '#FFE8A6'], scale0: p.k0, scale1: p.k1 })}
        <i class="fx3d-vb-spark" style="left:calc(${lx}% - 6.5cqw);top:calc(${ly}% - 4.5cqw)"></i>
        <i class="fx3d-vb-ring r1" style="left:calc(${lx}% - 7.2cqw);top:calc(${ly}% - 2.6cqw)"></i>
        <i class="fx3d-vb-ring r2" style="left:calc(${lx}% - 7.2cqw);top:calc(${ly}% - 2.6cqw)"></i>
        <i class="fx3d-vb-ball" style="left:calc(${lx}% - 4.7cqw);top:calc(${ly}% - 4.7cqw);--k1:${p.k1}"><i class="fx3d-vb-ball-in">${lbFxVolleySvg()}</i></i>
      </i>
      ${lbFxBanner({ cx: '50%', cy: '19.5%', w: '45%', ts: '5.4cqw', acc: '#FFD35C', title: 'SERVICE ACE', sub, ul: '25%' })}
      <i class="fx3d-glow is-gold" aria-hidden="true"></i>
    </div>`;
  }
  if (id === 'bk-3pt') {
    // v3.3.45 — 농구 3-POINTER 장면 + 골든·오렌지 발광 점 궤적 + 림 충격파
    return `<div class="fx3d fx3d-bk-3pt is-scene">
      <i class="fx3d-cam" aria-hidden="true">
        ${lbFxThreeScene()}
        ${lbFxDots({ p0: [700, 346], c: [900, 40], p1: [1038, 248], n: 22, delay: 160, span: 880, size: 0.98, grad: ['#FFE08A', '#FF8A3D'] })}
        <i class="fx3d-bk-flash"></i>
        <i class="fx3d-bk-ring r1"></i>
        <i class="fx3d-bk-ring r2"></i>
        <i class="fx3d-bk-ball"><i class="fx3d-bk-ball-in">${lbFxBkbSvg()}</i></i>
      </i>
      ${lbFxBanner({ cx: '50.5%', cy: '58.6%', w: '40%', ts: '5.3cqw', acc: '#FF8A3D', title: '3-POINTER', sub, ul: '12%' })}
      <i class="fx3d-glow is-amber" aria-hidden="true"></i>
    </div>`;
  }
  if (id === 'hk-pp') {
    return `<div class="fx3d fx3d-hk-pp">
      <i class="fx3d-glow is-ice" aria-hidden="true"></i>
      <i class="fx3d-rinkglow" aria-hidden="true"></i>
      <div class="fx3d-shield" aria-hidden="true"><i class="fx3d-shield-in">${lbFxShieldSvg()}</i></div>
      ${lbFxPlate({ cx: '50%', cy: '66%', w: '62%', ts: '7.6cqw', acc: '#7FD8FF', ry: '0deg', rx: '8deg', rz: '0deg', title: 'POWER PLAY', sub, cls: 'is-pp' })}
    </div>`;
  }
  return '';
}

// ── 경기 상태 프로브: 점수 · 카드(경고/퇴장) · VAR · 하키 파워플레이 ───────────────
function lbFxProbe(m) {
  const sport = m.sport;
  const d = detailOf(m.id);
  const sc0 = (m.live && m.live.anchorScore) || m.score || { home: 0, away: 0 };
  const st = {
    sport,
    score: { home: lbFxNum(sc0.home), away: lbFxNum(sc0.away) },
    yellow: { home: 0, away: 0 },
    red: { home: 0, away: 0 },
    pp: { home: 0, away: 0 },
    ace: { home: 0, away: 0 },
    vars: [],
    pens: [],
    three: [],
    deck: { goal: {}, yellow: { home: [], away: [] }, red: { home: [], away: [] } },
    logReady: false,
    statsReady: false,
    cardsReady: !!(m.cards && (m.cards.home || m.cards.away)),
  };
  if (d && Array.isArray(d.scoringLog)) {
    st.logReady = sport === 'basketball' ? d.scoringLog.length > 0 : true;
    if (sport === 'football') {
      d.scoringLog.forEach((r, i) => {
        if (!r || typeof r !== 'object') return;
        const k = String(r.k || '');
        if (k !== 'goal' && k !== 'og' && k !== 'yellow' && k !== 'red' && k !== 'var' && k !== 'pen') return;
        const side = r.s === 'home' ? 'home' : r.s === 'away' ? 'away' : '';
        const minute = footballMinLabel(r.t) || '';
        const x = String(r.x == null ? '' : r.x);
        const segs = x.split(' · ');
        let rest = segs.length > 1 ? segs.slice(1).join(' · ') : x;
        let reason = '';
        const di = rest.indexOf(' — ');
        if (di !== -1) { reason = rest.slice(di + 3).trim(); rest = rest.slice(0, di); }
        let player = rest;
        const pi = player.indexOf(' (');
        if (pi !== -1) player = player.slice(0, pi);
        player = player.trim();
        if (k === 'goal' || k === 'og') {
          const hs = r.hs == null ? null : Number(r.hs);
          const as = r.as == null ? null : Number(r.as);
          if (hs != null && as != null && Number.isFinite(hs) && Number.isFinite(as)) {
            st.score.home = Math.max(st.score.home, hs);
            st.score.away = Math.max(st.score.away, as);
            st.deck.goal[`${hs}:${as}`] = { minute, player, og: k === 'og', side };
          }
        } else if (k === 'yellow' || k === 'red') {
          if (side) st.deck[k][side].push({ minute, player, reason, side });
        } else if (k === 'var') {
          st.vars.push({ key: `var:${minute}:${x}:${i}`, minute, text: rest || x, side });
        } else if (k === 'pen') {
          // v3.3.45 — 페널티 부여(페널티킥) 이벤트
          st.pens.push({ key: `pen:${minute || i}`, minute, text: x, side, won: /유도/.test(x), i });
        }
      });
      // 같은 시각에 양 팀 행(유도·파울) 2줄이 함께 오면 '유도' 쪽 1건으로 합친다
      const penByKey = {};
      for (const p of st.pens) {
        const cur = penByKey[p.key];
        if (!cur || (p.won && !cur.won)) penByKey[p.key] = p;
      }
      st.pens = Object.keys(penByKey).map((k) => penByKey[k]);
    } else if (sport === 'basketball') {
      // v3.3.45 — 농구 3점슛 성공(c===3) 이벤트
      d.scoringLog.forEach((r, i) => {
        if (!r || typeof r !== 'object') return;
        if (Number(r.c) !== 3) return;
        if (r.hs == null || r.as == null) return;
        const hs = Number(r.hs);
        const as = Number(r.as);
        if (!Number.isFinite(hs) || !Number.isFinite(as)) return;
        const side = Number(r.h) === 1 ? 'home' : Number(r.h) === 0 ? 'away' : (r.s === 'away' ? 'away' : 'home');
        const per = String(r.p == null ? '' : r.p).trim();
        const q = /^Q(\d+)$/i.test(per) ? `${per.slice(1)}쿼터` : /^OT(\d+)$/i.test(per) ? `연장${per.slice(2)}` : per === 'OT' ? '연장' : per;
        const rsec = Number(r.r);
        const clock = per && Number.isFinite(rsec) && rsec >= 0 ? `${Math.floor(rsec / 60)}:${pad2(rsec % 60)}` : '';
        const player = String(r.n == null ? '' : r.n).trim();
        st.three.push({ key: `three:${hs}:${as}`, side, hs, as, minute: [q, clock].filter(Boolean).join(' '), player, i });
      });
    } else if (sport === 'hockey') {
      d.scoringLog.forEach((r) => {
        if (!r || typeof r !== 'object') return;
        const hs = r.hs == null ? null : Number(r.hs);
        const as = r.as == null ? null : Number(r.as);
        if (hs == null || as == null || !Number.isFinite(hs) || !Number.isFinite(as)) return;
        st.score.home = Math.max(st.score.home, hs);
        st.score.away = Math.max(st.score.away, as);
        const per = String(r.p || '');
        const pm = /^(\d+)\s*피리어드$/.exec(per);
        const period = pm ? `${pm[1]}P` : (per === '연장' ? 'OT' : per === '승부차기' ? 'SO' : per);
        const rsec = Number(r.r) || 0;
        const clock = rsec > 0 ? `${Math.floor(rsec / 60)}:${pad2(rsec % 60)}` : '';
        const player = String(r.n || '').split(' (도움')[0].trim();
        st.deck.goal[`${hs}:${as}`] = { period, clock, player, pp: Number(r.pp) === 1, side: Number(r.h) === 1 ? 'home' : 'away' };
      });
    }
  }
  if (sport === 'football') {
    // 세부 로그의 경고·퇴장 개수(홈/원정) — m.cards 집계와 큰 쪽을 쓴다
    st.yellow.home = st.deck.yellow.home.length;
    st.yellow.away = st.deck.yellow.away.length;
    st.red.home = st.deck.red.home.length;
    st.red.away = st.deck.red.away.length;
  }
  if (sport === 'football' && st.cardsReady) {
    const cy = (s) => lbFxNum(((m.cards || {})[s] || {}).y);
    const cr = (s) => lbFxNum(((m.cards || {})[s] || {}).r);
    st.yellow.home = Math.max(st.yellow.home, cy('home'));
    st.yellow.away = Math.max(st.yellow.away, cy('away'));
    st.red.home = Math.max(st.red.home, cr('home'));
    st.red.away = Math.max(st.red.away, cr('away'));
  }
  if (sport === 'hockey' && d && d.team_stats && d.team_stats.home && d.team_stats.away) {
    const ts = d.team_stats;
    if (ts.home.powerPlayOpportunities != null || ts.away.powerPlayOpportunities != null) {
      st.statsReady = true;
      st.pp.home = lbFxNum(ts.home.powerPlayOpportunities);
      st.pp.away = lbFxNum(ts.away.powerPlayOpportunities);
    }
  }
  if (sport === 'volleyball' && d && d.team_stats && d.team_stats.home && d.team_stats.away
    && (d.team_stats.home.serve !== undefined || d.team_stats.away.serve !== undefined)) {
    // v3.3.45 — 배구 서브 성공(서브 에이스) 누적 개수
    st.statsReady = true;
    st.ace.home = lbFxNum(d.team_stats.home.serve);
    st.ace.away = lbFxNum(d.team_stats.away.serve);
  }
  return st;
}
function bkThreeSub(ev, score) {
  if (ev) {
    if (ev.player) return lbFxSub([ev.minute, ev.player]);
    return lbFxSub([ev.minute, `${ev.hs} : ${ev.as}`]);
  }
  return score ? `${score.home} : ${score.away}` : '';
}
function lbFxGoalEvent(m, st, side, key) {
  const scoreTxt = `${st.score.home} : ${st.score.away}`;
  const dkey = String(key || '').replace(/^goal:/, '');
  const ev = st.deck.goal[dkey] || null;
  if (m.sport === 'football') {
    const sub = lbFxSub([ev && ev.minute, ev && ev.player ? `${ev.player}${ev.og ? ' 자책골' : ''}` : (ev && ev.og ? '자책골' : ''), scoreTxt]);
    return { id: 'fb-goal', info: { side, sub } };
  }
  const hm = ev ? [ev.period, ev.clock].filter(Boolean).join(' ') : '';
  const sub = lbFxSub([hm, ev && ev.player, scoreTxt]);
  return { id: 'hk-goal', info: { side, sub } };
}

// ── 실시간 자동 트리거: 열린 경기방에서 '새' 이벤트만 1회 재생 ───────────────────
function lbFxSync(m) {
  if (!m || !m.real) return;
  const sport = m.sport;
  if (sport !== 'football' && sport !== 'hockey' && sport !== 'volleyball' && sport !== 'basketball') return;
  const root = $('liveBoard');
  if (!root || root.dataset.match !== m.id) return;
  if (effectiveStatus(m) !== 'live') return;
  const now = Date.now();
  const st = lbFxProbe(m);
  const mem = LB_FX_MEM[m.id];
  if (!mem) {
    // 첫 관측 — 이미 지나간 점수·카드·이력은 '본 것'으로만 기록(초기 로드 재생 0)
    const nm = { score: { ...st.score }, yellow: { ...st.yellow }, red: { ...st.red }, pp: { ...st.pp }, ace: { ...st.ace }, seen: {}, logBase: st.logReady, statBase: st.statsReady };
    for (const v of st.vars) nm.seen[v.key] = 1;
    for (const p of st.pens) nm.seen[p.key] = 1;
    for (const t of st.three) nm.seen[t.key] = 1;
    LB_FX_MEM[m.id] = nm;
    LB_FX.lastSync = { matchId: m.id, fresh: 0, first: true, at: now };
    return;
  }
  const fresh = [];
  if (st.score.home !== mem.score.home || st.score.away !== mem.score.away) {
    const prev = mem.score;
    mem.score = { ...st.score };
    const dh = st.score.home - prev.home;
    const da = st.score.away - prev.away;
    if (sport === 'football' || sport === 'hockey') {
      const key = `goal:${st.score.home}:${st.score.away}`;
      if (dh >= 0 && da >= 0 && (dh > 0 || da > 0) && !mem.seen[key]) {
        mem.seen[key] = now;
        fresh.push(lbFxGoalEvent(m, st, dh >= da ? 'home' : 'away', key));
      }
    } else if (sport === 'basketball' && !st.logReady) {
      // 상세 문자 중계가 없을 때만: 한쪽 점수가 정확히 +3 이면 3점슛으로 감지 (0점 점프 오탐 방지)
      for (const pair of [['home', dh], ['away', da]]) {
        const side = pair[0];
        const dlt = pair[1];
        if (dlt !== 3) continue;
        const key = `three:${st.score.home}:${st.score.away}`;
        if (mem.seen[key]) continue;
        mem.seen[key] = now;
        const ev = st.three.find((t) => t.key === key) || null;
        fresh.push({ id: 'bk-3pt', info: { side, sub: bkThreeSub(ev, st.score) } });
      }
    }
  }
  // 세부 로그·통계가 처음 도착할 때 그때까지의 이력은 재생하지 않는다
  if (st.logReady && !mem.logBase) {
    mem.logBase = true;
    for (const side of ['home', 'away']) {
      for (let n = 1; n <= st.yellow[side]; n++) mem.seen[`yellow:${side}:${n}`] = now;
      for (let n = 1; n <= st.red[side]; n++) mem.seen[`red:${side}:${n}`] = now;
    }
    for (const v of st.vars) mem.seen[v.key] = now;
    for (const p of st.pens) mem.seen[p.key] = now;
    for (const t of st.three) mem.seen[t.key] = now;
  }
  if (st.statsReady && !mem.statBase) {
    mem.statBase = true;
    for (const side of ['home', 'away']) {
      for (let n = 1; n <= st.pp[side]; n++) mem.seen[`pp:${side}:${n}`] = now;
      for (let n = 1; n <= st.ace[side]; n++) mem.seen[`ace:${side}:${n}`] = now;
    }
    mem.ace = { ...st.ace };
  }
  if (sport === 'football') {
    for (const side of ['home', 'away']) {
      for (const kind of ['yellow', 'red']) {
        const cnt = st[kind][side];
        if (cnt <= mem[kind][side]) continue;
        for (let n = mem[kind][side] + 1; n <= cnt; n++) {
          const key = `${kind}:${side}:${n}`;
          if (mem.seen[key]) continue;
          mem.seen[key] = now;
          const ev = st.deck[kind][side][n - 1] || null;
          fresh.push({ id: kind === 'yellow' ? 'fb-yellow' : 'fb-red', info: { sub: lbFxSub([ev && ev.minute, ev && ev.player ? `${ev.player}${ev.reason ? ` (${ev.reason})` : ''}` : '']) } });
        }
        mem[kind][side] = cnt;
      }
    }
    for (const v of st.vars) {
      if (mem.seen[v.key]) continue;
      mem.seen[v.key] = now;
      fresh.push({ id: 'fb-var', info: { sub: lbFxSub([v.minute, v.text]) } });
    }
    for (const p of st.pens) {
      if (mem.seen[p.key]) continue;
      mem.seen[p.key] = now;
      const team = TEAMS[p.side === 'home' ? m.homeId : m.awayId] || {};
      fresh.push({ id: 'fb-penalty', info: { sub: lbFxSub([p.minute, team.short ? `${team.short} 페널티킥` : '페널티킥']) } });
    }
  } else if (sport === 'hockey') {
    for (const side of ['home', 'away']) {
      const cnt = st.pp[side];
      if (cnt <= mem.pp[side]) continue;
      for (let n = mem.pp[side] + 1; n <= cnt; n++) {
        const key = `pp:${side}:${n}`;
        if (mem.seen[key]) continue;
        mem.seen[key] = now;
        const team = TEAMS[side === 'home' ? m.homeId : m.awayId] || {};
        fresh.push({ id: 'hk-pp', info: { sub: lbFxSub([m.realClock || '', team.short ? `${team.short} 파워플레이` : '']) } });
      }
      mem.pp[side] = cnt;
    }
  } else if (sport === 'volleyball') {
    // v3.3.45 — 서브 성공(서브 에이스) 누적 증가만 1회씩 재생 (첫 관측·기존 이력 0)
    if (!mem.ace) mem.ace = { home: 0, away: 0 };
    for (const side of ['home', 'away']) {
      const cnt = st.ace[side];
      if (cnt <= mem.ace[side]) continue;
      for (let n = mem.ace[side] + 1; n <= cnt; n++) {
        const key = `ace:${side}:${n}`;
        if (mem.seen[key]) continue;
        mem.seen[key] = now;
        const team = TEAMS[side === 'home' ? m.homeId : m.awayId] || {};
        fresh.push({ id: 'vb-ace', info: { side, sub: team.short ? `${team.short} 서브 에이스` : '서브 에이스' } });
      }
      mem.ace[side] = cnt;
    }
  } else if (sport === 'basketball') {
    // v3.3.45 — 문자 중계의 3점슛 성공(c===3) 항목이 새로 생길 때만 1회씩 재생
    if (st.logReady) {
      for (const t of st.three) {
        if (mem.seen[t.key]) continue;
        mem.seen[t.key] = now;
        fresh.push({ id: 'bk-3pt', info: { side: t.side, sub: bkThreeSub(t, st.score) } });
      }
    }
  }
  LB_FX.lastSync = { matchId: m.id, fresh: fresh.length, at: now };
  for (const f of fresh) lbFxEnqueue(f.id, f.info);
}

// ── 재생 큐 · 표시 ────────────────────────────────────────────────────────────
function lbFxEnqueue(id, info, opts) {
  if (!id) return false;
  if (opts && opts.now) { LB_FX.queue.length = 0; clearTimeout(LB_FX.timer); LB_FX.timer = 0; LB_FX.until = 0; return lbFxShow(id, info || {}); }
  LB_FX.queue.push({ id, info: info || {} });
  if (LB_FX.timer) return true;
  lbFxPump();
  return true;
}
function lbFxPump() {
  const now = Date.now();
  if (LB_FX.active && now < LB_FX.until) {
    LB_FX.timer = setTimeout(lbFxPump, Math.max(100, LB_FX.until - now + 60));
    return;
  }
  const next = LB_FX.queue.shift();
  if (!next) { LB_FX.timer = 0; return; }
  lbFxShow(next.id, next.info);
  LB_FX.timer = setTimeout(lbFxPump, LB_FX3D_MS + 80);
}
// 3D 연출 호스트(전역 fixed 레이어)를 지금 경기판(.lb-court-frame) 위에 정확히 겹쳐 놓는다
//   · 화면이 다시 그려져도(상세 도착·실시간 폴링) 연출 DOM 이 바뀌지 않아 애니메이션이 끊기지 않는다
function lbFxAnchor() {
  const host = document.getElementById('lbFxHost');
  if (!host) return false;
  const root = $('liveBoard');
  const frame = root ? root.querySelector('.lb-court-frame') : null;
  if (!frame) return false;
  const r = frame.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  host.style.left = `${Math.round(r.left)}px`;
  host.style.top = `${Math.round(r.top)}px`;
  host.style.width = `${Math.round(r.width)}px`;
  host.style.height = `${Math.round(r.height)}px`;
  return true;
}
function lbFxHide() {
  clearTimeout(LB_FX.clearTimer);
  const host = document.getElementById('lbFxHost');
  if (host) { host.classList.remove('is-on', 'is-static'); host.innerHTML = ''; host.dataset.kind = ''; host.hidden = true; }
  if (typeof document !== 'undefined' && document.body) document.body.classList.remove('lb-fx-live');
  const r = $('liveBoard');
  if (r && r.dataset.fx) r.dataset.fx = '';
  LB_FX.active = '';
  LB_FX.until = 0;
}
function lbFxShow(id, info) {
  const root = $('liveBoard');
  const host = document.getElementById('lbFxHost');
  if (!root || !host) return false;
  const reduced = lbReduced();
  const now = Date.now();
  if (!lbFxAnchor()) return false;
  host.hidden = false;
  host.innerHTML = lbFxHtml(id, info || {});
  if (id === 'vb-ace') lbFxVbAceAnim(host, info || {});
  host.dataset.kind = id;
  host.classList.toggle('is-static', reduced);
  host.classList.add('is-on');
  root.dataset.fx = id;
  document.body.classList.add('lb-fx-live');
  LB_FX.active = id;
  LB_FX.until = now + (reduced ? 1400 : LB_FX3D_MS);
  LB_FX.plays += 1;
  LB_FX.byKind[id] = (LB_FX.byKind[id] || 0) + 1;
  LB_FX.lastKind = id;
  LB_FX.lastAt = now;
  clearTimeout(LB_FX.clearTimer);
  LB_FX.clearTimer = setTimeout(() => {
    if (LB_FX.active === id) lbFxHide();
  }, reduced ? 1450 : LB_FX3D_MS + 60);
  const soundOn = feedSoundOn() && !reduced;
  if (soundOn) {
    if (lbFxSound(id)) {
      LB_FX.sounds += 1;
      LB_FX.soundByKind[id] = (LB_FX.soundByKind[id] || 0) + 1;
      LB_FX.lastSound = id;
      LB_FX.lastSilent = '';
    } else LB_FX.lastSilent = 'ctx-failed';
  } else {
    LB_FX.lastSilent = reduced ? 'reduced-motion' : (!feedSoundOn() ? 'muted' : 'silent');
  }
  return true;
}

// 스크롤·리사이즈 중에도 연출 레이어가 경기판 위에 붙어 있게 한다
if (typeof window !== 'undefined') {
  window.addEventListener('scroll', () => { if (LB_FX.active) lbFxAnchor(); }, true);
  window.addEventListener('resize', () => { if (LB_FX.active) lbFxAnchor(); });
}

// ── Web Audio 합성 효과음 6종 (0원 · 오프라인) ──────────────────────────────────
let _lbFxNoise = null;
function lbFxNoiseBuffer(ctx) {
  try {
    if (_lbFxNoise && _lbFxNoise.sampleRate === ctx.sampleRate) return _lbFxNoise;
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let s = 22695477;
    for (let i = 0; i < len; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; data[i] = (s / 2147483648) - 1; }
    _lbFxNoise = buf;
    return buf;
  } catch (err) { return null; }
}
function lbFxWhistle(ctx, t0, at, dur, freq, amp) {
  try {
    const s = t0 + at;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, s);
    osc.frequency.linearRampToValueAtTime(freq * 1.025, s + 0.03);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(38, s);
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(95, s);
    lfo.connect(lg);
    lg.connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, s);
    g.gain.linearRampToValueAtTime(amp, s + 0.012);
    g.gain.setValueAtTime(amp, s + Math.max(0.03, dur - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(s);
    lfo.start(s);
    osc.stop(s + dur + 0.03);
    lfo.stop(s + dur + 0.03);
  } catch (err) { /* ignore */ }
}
function lbFxSound(id) {
  try {
    const ctx = ensureChimeCtx();
    if (!ctx) return false;
    const t0 = ctx.currentTime + 0.012;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.9, t0);
    master.connect(ctx.destination);
    const tone = (o) => {
      const at = t0 + (o.at || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f0, at);
      if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(o.f1, at + (o.sweep || o.dur));
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(o.amp, at + (o.attack == null ? 0.01 : o.attack));
      if (o.hold) g.gain.setValueAtTime(o.amp, at + o.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, at + o.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(at);
      osc.stop(at + o.dur + 0.05);
    };
    if (id === 'fb-goal') {
      // 골 임팩트 + 골망 피니시 + 관중 함성 스웰
      tone({ type: 'sine', f0: 172, f1: 52, sweep: 0.22, dur: 0.34, amp: 0.42, attack: 0.004 });
      tone({ type: 'triangle', f0: 1320, f1: 880, sweep: 0.18, dur: 0.26, amp: 0.07, attack: 0.005 });
      const buf = lbFxNoiseBuffer(ctx);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(520, t0);
        bp.frequency.linearRampToValueAtTime(1400, t0 + 0.5);
        bp.Q.setValueAtTime(0.7, t0);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.34, t0 + 0.22);
        g.gain.setValueAtTime(0.3, t0 + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);
        src.connect(bp);
        bp.connect(g);
        g.connect(master);
        src.start(t0);
        src.stop(t0 + 1.45);
      }
    } else if (id === 'hk-goal') {
      // 아레나 골 호른 블라스트
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1250, t0);
      f.frequency.linearRampToValueAtTime(850, t0 + 1.15);
      f.Q.setValueAtTime(0.8, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.2, t0 + 0.035);
      g.gain.setValueAtTime(0.2, t0 + 0.82);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);
      f.connect(g);
      g.connect(master);
      [[116.54, 0.55, 1], [146.83, 0.5, 1.004], [174.61, 0.35, 0.998], [233.08, 0.26, 1.002]].forEach(([fr, amp, det]) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(fr * det, t0);
        osc.frequency.linearRampToValueAtTime(fr * det * 0.992, t0 + 1.25);
        const og = ctx.createGain();
        og.gain.setValueAtTime(amp, t0);
        osc.connect(og);
        og.connect(f);
        osc.start(t0);
        osc.stop(t0 + 1.3);
      });
    } else if (id === 'fb-yellow') {
      // 짧고 또렷한 심판 휘슬 한 번
      lbFxWhistle(ctx, t0, 0, 0.24, 2880, 0.15);
    } else if (id === 'fb-red') {
      // 드라마틱한 두 번 휘슬 + 낮은 울림
      lbFxWhistle(ctx, t0, 0, 0.3, 2760, 0.16);
      lbFxWhistle(ctx, t0, 0.34, 0.38, 2620, 0.17);
      tone({ type: 'sine', f0: 128, f1: 70, sweep: 0.4, dur: 0.55, amp: 0.2, attack: 0.01 });
    } else if (id === 'fb-var') {
      // 은은한 확인 차임
      [[987.77, 0, 0.9, 0.09], [1318.51, 0.13, 1.05, 0.08], [1975.53, 0.25, 0.8, 0.035]].forEach(([fr, at, dur, amp]) => tone({ type: 'sine', f0: fr, dur, amp, at, attack: 0.01 }));
    } else if (id === 'fb-penalty') {
      // v3.3.45 — 날카로운 심판 휘슬 두 번 + 긴장감 있는 심장 박동(낮은 드럼)
      lbFxWhistle(ctx, t0, 0, 0.2, 2960, 0.16);
      lbFxWhistle(ctx, t0, 0.25, 0.34, 2880, 0.15);
      [[0.62, 0.24], [0.84, 0.15], [1.16, 0.22], [1.38, 0.14], [1.7, 0.2], [1.92, 0.12]].forEach(([at, amp]) => {
        tone({ type: 'sine', f0: 78, f1: 42, sweep: 0.16, dur: 0.24, amp, attack: 0.008, at });
      });
    } else if (id === 'vb-ace') {
      // v3.3.45 — 짧은 스파이크 타격 슬랩 + 맑고 짧은 임팩트 핑
      tone({ type: 'triangle', f0: 520, f1: 1560, sweep: 0.16, dur: 0.18, amp: 0.06, attack: 0.01, at: 0 });
      const buf = lbFxNoiseBuffer(ctx);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2100, t0 + 0.16);
        bp.Q.setValueAtTime(1.1, t0 + 0.16);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0 + 0.16);
        g.gain.linearRampToValueAtTime(0.4, t0 + 0.172);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
        src.connect(bp);
        bp.connect(g);
        g.connect(master);
        src.start(t0 + 0.16);
        src.stop(t0 + 0.34);
      }
      [[1567.98, 0.19, 0.6, 0.12], [2093.0, 0.2, 0.8, 0.09], [2637.02, 0.205, 0.5, 0.05]].forEach(([fr, at, dur, amp]) => tone({ type: 'sine', f0: fr, dur, amp, at, attack: 0.006 }));
      tone({ type: 'sine', f0: 96, f1: 54, sweep: 0.14, dur: 0.2, amp: 0.2, attack: 0.005, at: 0.16 });
    } else if (id === 'bk-3pt') {
      // v3.3.45 — 깨끗한 네트 스위시 + 밝게 상승하는 스팅
      const buf = lbFxNoiseBuffer(ctx);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(4200, t0 + 0.04);
        bp.frequency.linearRampToValueAtTime(1800, t0 + 0.34);
        bp.Q.setValueAtTime(0.9, t0 + 0.04);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0 + 0.04);
        g.gain.linearRampToValueAtTime(0.26, t0 + 0.07);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
        src.connect(bp);
        bp.connect(g);
        g.connect(master);
        src.start(t0 + 0.04);
        src.stop(t0 + 0.44);
      }
      [[880, 0.02, 0.16, 0.09], [1174.66, 0.1, 0.18, 0.1], [1567.98, 0.19, 0.34, 0.11]].forEach(([fr, at, dur, amp]) => tone({ type: 'triangle', f0: fr, dur, amp, at, attack: 0.008 }));
      tone({ type: 'sine', f0: 132, f1: 62, sweep: 0.16, dur: 0.24, amp: 0.26, attack: 0.005, at: 0 });
    } else if (id === 'hk-pp') {
      // 낮은 얼음 차임
      [[392.0, 0, 1.2, 0.11], [587.33, 0.1, 1.3, 0.08], [783.99, 0.22, 1.1, 0.04]].forEach(([fr, at, dur, amp]) => {
        tone({ type: 'sine', f0: fr, dur, amp, at, attack: 0.012 });
        tone({ type: 'sine', f0: fr * 1.006, dur, amp: amp * 0.45, at, attack: 0.012 });
      });
    } else {
      return false;
    }
    feedChime.synthPlays += 1;
    feedChime.lastSource = 'fx3d';
    feedChime.lastSound = id;
    feedChime.plays += 1;
    return true;
  } catch (err) {
    LB_FX.lastError = String((err && err.message) || err);
    return false;
  }
}

function lbFxPreviewInfo(m, sport, kind) {
  if (!m) return {};
  let st = null;
  try { st = lbFxProbe(m); } catch (err) { st = null; }
  const scoreTxt = st ? `${st.score.home} : ${st.score.away}` : '';
  if (sport === 'football') {
    if (kind === 'goal') {
      const key = st ? `goal:${st.score.home}:${st.score.away}` : '';
      const ev = st && st.deck.goal[key] ? st.deck.goal[key] : null;
      return { side: 'away', sub: lbFxSub([ev && ev.minute, ev && ev.player ? `${ev.player}${ev.og ? ' 자책골' : ''}` : '', ev ? scoreTxt : '']) };
    }
    if (kind === 'yellow' || kind === 'red') {
      const lists = st ? st.deck[kind] : null;
      const all = lists ? lists.home.concat(lists.away) : [];
      const ev = all.length ? all[all.length - 1] : null;
      return { sub: ev ? lbFxSub([ev.minute, ev.player ? `${ev.player}${ev.reason ? ` (${ev.reason})` : ''}` : '']) : '' };
    }
    if (kind === 'var') {
      const ev = st && st.vars.length ? st.vars[st.vars.length - 1] : null;
      return { sub: ev ? lbFxSub([ev.minute, ev.text]) : '' };
    }
    if (kind === 'penalty') {
      const ev = st && st.pens.length ? st.pens[st.pens.length - 1] : null;
      const team = ev ? TEAMS[ev.side === 'away' ? m.awayId : m.homeId] || {} : null;
      return { sub: lbFxSub([ev && ev.minute, team && team.short ? `${team.short} 페널티킥` : '페널티킥']) };
    }
  }
  if (sport === 'volleyball' && kind === 'ace') {
    const side = st && st.ace.away > st.ace.home ? 'away' : 'home';
    const team = TEAMS[side === 'home' ? m.homeId : m.awayId] || {};
    return { side, sub: team.short ? `${team.short} 서브 에이스` : '서브 에이스' };
  }
  if (sport === 'basketball' && kind === 'three') {
    const ev = st && st.three.length ? st.three[st.three.length - 1] : null;
    return { side: ev ? ev.side : 'home', sub: bkThreeSub(ev, st ? st.score : null) };
  }
  if (sport === 'hockey') {
    if (kind === 'goal') {
      const key = st ? `goal:${st.score.home}:${st.score.away}` : '';
      const ev = st && st.deck.goal[key] ? st.deck.goal[key] : null;
      const hm = ev ? [ev.period, ev.clock].filter(Boolean).join(' ') : '';
      return { side: 'home', sub: lbFxSub([hm, ev && ev.player, ev ? scoreTxt : '']) };
    }
    if (kind === 'pp') {
      const side = st && st.pp.away > st.pp.home ? 'away' : 'home';
      const team = TEAMS[side === 'home' ? m.homeId : m.awayId] || {};
      return { sub: team.short ? `${team.short} 파워플레이` : '' };
    }
  }
  return {};
}
// v3.3.45 — 연출 직접 재생 API (화면 버튼 제거 후 실시간 자동 트리거·검증용 내부 경로)
const LB_FX_ID_KIND = { 'fb-goal': ['football', 'goal'], 'fb-yellow': ['football', 'yellow'], 'fb-red': ['football', 'red'], 'fb-var': ['football', 'var'], 'fb-penalty': ['football', 'penalty'], 'hk-goal': ['hockey', 'goal'], 'hk-pp': ['hockey', 'pp'], 'vb-ace': ['volleyball', 'ace'], 'bk-3pt': ['basketball', 'three'] };
function lbFxPlayById(id, opts) {
  const o = opts || {};
  const kk = LB_FX_ID_KIND[id];
  if (!kk) return false;
  const root = $('liveBoard');
  const m = root ? MATCH_MAP[root.dataset.match] || null : null;
  let info = {};
  if (m && m.sport === kk[0]) {
    try { info = lbFxPreviewInfo(m, kk[0], kk[1]) || {}; } catch (err) { info = {}; }
  }
  if (o.sub != null) info = { ...info, sub: String(o.sub) };
  if (o.side) info = { ...info, side: o.side };
  return lbFxEnqueue(id, info, { now: true });
}
if (typeof window !== 'undefined') {
  window.__tlPlayFx = (id, opts) => lbFxPlayById(id, opts);
}
function lbFxRegularPreview(root) {
  const side = root.dataset.softSide === 'away' ? 'away' : 'home';
  const points = Number(root.dataset.softPoints) || 1;
  lbRunAnim(root, side, points, { soft: true });
  return true;
}
function lbFxPlayPreview(root, kind) {
  if (!root) return false;
  const sport = root.dataset.sport;
  // v3.3.45 — 배구 '일반'·농구 '일반' pill 은 기존 점수 궤적 연출 그대로 (일반 연출 미리보기)
  if ((sport === 'volleyball' && kind === 'point') || (sport === 'basketball' && kind === 'score')) return lbFxRegularPreview(root);
  const id = lbFxId(sport, kind);
  if (!id) return false;
  const m = MATCH_MAP[root.dataset.match] || null;
  const info = lbFxPreviewInfo(m, sport, kind);
  return lbFxEnqueue(id, info, { now: true });
}

function renderLiveRoom(m) {
  requestMatchDetail(m);
  const sim = ensureSim(m);
  // v3.3.25 — 진행 중 경기방 3탭: 중계 / 경기 정보(또는 분석) / 프리뷰(준비 중 · 내용 비움) — 옛 `라인업` 탭 자리
  const homeTone = matchToneOf(m) === 'home';
  if (ui.liveTab[m.id] === 'predict') ui.liveTab[m.id] = 'chat';
  // 이전 링크·상태의 tab=lineup 은 경기 정보(analysis)로 폴백
  if (ui.liveTab[m.id] === 'lineup') ui.liveTab[m.id] = 'analysis';
  const tab = ['chat', 'analysis', 'preview'].includes(ui.liveTab[m.id]) ? ui.liveTab[m.id] : 'chat';
  // v3.3.41 — 실데이터 4종목(배구·농구·축구·하키): 움직이는 중계판(구간 점수표 → 2.5D 코트 → 점수 바)
  //   + 탭: 배구 `실시간 기록`(팀 주요 지표 비교 바) / 농구·축구·하키 `실시간 중계`(문자 중계 타임라인) · 경기 정보 · 프리뷰
  if (lbBoardEnabled(m)) {
    const lbTabs = [
      { id: 'chat', label: m.sport === 'volleyball' ? '실시간 기록' : '실시간 중계' },
      { id: 'analysis', label: homeTone ? '경기 정보' : '분석' },
      { id: 'preview', label: '프리뷰' },
    ];
    let lbPanel = '';
    if (tab === 'chat') lbPanel = lbLiveChatPanelHtml(m, sim);
    else if (tab === 'analysis') lbPanel = homeTone ? matchInfoPanelHtml(m) + matchInfoLiveExtraHtml(m, sim) : (m.real ? realAnalysisPanelHtml(m, sim) : analysisPanelHtml(m, sim));
    else lbPanel = matchPreviewPlaceholderHtml(m);
    return `
    <div class="room-head room-head-v3 lb-head" id="roomHead" data-lb="1">
      ${liveBoardHtml(m, sim)}
    </div>
    <div class="room-tabs room-tabs-v3 room-tabs-3" role="tablist" aria-label="경기방 메뉴">
      ${lbTabs
        .map((t) => `<button class="rtab ${tab === t.id ? 'active' : ''}" type="button" role="tab" aria-selected="${tab === t.id}" data-act="live-tab" data-tab="${t.id}" data-testid="live-tab-${t.id}">${t.label}</button>`)
        .join('')}
    </div>
    <div class="room-panels room-panels-v3" data-tab="${tab}"${homeTone ? ' data-tone="home"' : ''}>${lbPanel}</div>
  `;
  }
  const tabs = [
    { id: 'chat', label: '중계' },
    { id: 'analysis', label: homeTone ? '경기 정보' : '분석' },
    { id: 'preview', label: '프리뷰' },
  ];
  let panel = '';
  if (tab === 'chat') panel = liveChatPanelHtml(m, sim);
  else if (tab === 'analysis') panel = homeTone ? matchInfoPanelHtml(m) + matchInfoLiveExtraHtml(m, sim) : (m.real ? realAnalysisPanelHtml(m, sim) : analysisPanelHtml(m, sim));
  else panel = matchPreviewPlaceholderHtml(m);
  const demoOpen = !!ui.demoOpen[m.id];
  // v3.1.0 — 실데이터 경기는 시연 제어 대신 자동 갱신 안내를 붙인다
  const demoToggle = m.real
    ? ''
    : `<button class="tracker-toggle sim-panel-btn ${demoOpen ? 'open' : ''}" type="button" data-act="sim-panel-toggle" data-testid="sim-panel-toggle" aria-expanded="${demoOpen ? 'true' : 'false'}" aria-controls="simControls">시연 제어</button>`;
  // v3.0.1 — 이벤트 반응형 경기판은 기본 접힘(1줄 바). 펼친 상태는 localStorage(state.ui.trackerOpen)에 유지
  const tr = trackerFor(m);
  tr.collapsed = !(state.ui.trackerOpen && state.ui.trackerOpen[m.id]);
  return `
    <div class="room-head room-head-v3" id="roomHead">
      ${liveScoreboardHtml(m, sim)}
      ${periodStripHtml(m, sim)}
      ${m.real ? '' : tr.html(sim, demoToggle)}
    </div>
    <div class="room-tabs room-tabs-v3 room-tabs-3" role="tablist" aria-label="경기방 메뉴">
      ${tabs
        .map((t) => `<button class="rtab ${tab === t.id ? 'active' : ''}" type="button" role="tab" aria-selected="${tab === t.id}" data-act="live-tab" data-tab="${t.id}" data-testid="live-tab-${t.id}">${t.label}</button>`)
        .join('')}
    </div>
    <div class="room-panels room-panels-v3" data-tab="${tab}"${homeTone ? ' data-tone="home"' : ''}>${panel}</div>
    <div class="room-foot" id="roomFoot">
      <div class="sim-controls-wrap" id="simControls"${demoOpen ? '' : ' hidden'}>
        ${liveControlsHtml(sim)}
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.3.27 — 종료 결과 탭 '득점 · 카드' 타임라인 (축구 · 실제 scoringLog 핵심 이벤트만 시간순 컴팩트)
//   · 골(goal·og) · 경고(yellow) · 퇴장(red)만 추린다 (파울·코너·슈팅·교체 등 전체 흐름은 아래 '문자 중계'에서 100% 원문)
//   · 시간 '21분' → "21'" · '전반 추가 5분'은 그대로 · "팀명 · " 접두어 제거 후 선수명 + 슈팅/도움/사유만 표시
// ─────────────────────────────────────────────────────────────────────────────
function footballMinLabel(t) {
  const str = String(t == null ? '' : t).trim();
  const mm = str.match(/^(\d+)\s*분$/);
  if (mm) return `${mm[1]}'`;
  // '전반 추가 5분' → 45+5' · '후반 추가 8분' → 90+8' (축구 표준 추가시간 표기 · 좁은 화면에서 시간 칸이 넘치지 않게)
  const ad = str.match(/^(전반|후반)\s*추가\s*(\d+)\s*분$/);
  if (ad) return `${ad[1] === '전반' ? 45 : 90}+${ad[2]}'`;
  return str;
}
function footballTimelineRowHtml(m, d, r, idx) {
  const kind = String(r.k || 'goal');
  const side = r.s === 'home' ? 'home' : 'away';
  const team = scoringTeamOf(m, d, side);
  const tcLite = scoringTintLite(team.color);
  let txt = String(r.x == null ? '' : r.x).trim();
  for (const cand of [team.name, team.short]) {
    if (cand && txt.startsWith(cand + ' · ')) { txt = txt.slice((cand + ' · ').length); break; }
  }
  let name = txt;
  let detail = '';
  const dash = txt.indexOf(' — ');
  const par = txt.indexOf(' (');
  const dot = txt.indexOf(' · ');
  let cut = -1;
  if (dash !== -1) cut = dash;
  else if (par !== -1) cut = par;
  else if (dot !== -1) cut = dot;
  if (cut > 0) {
    name = txt.slice(0, cut).trim();
    let rest = txt.slice(cut);
    if (rest.startsWith(' — ')) rest = rest.slice(3);
    rest = rest.trim();
    if (rest.startsWith('(')) {
      const close = rest.indexOf(')');
      if (close !== -1) rest = `${rest.slice(1, close)} ${rest.slice(close + 1)}`.trim();
    }
    detail = rest.replace(/^·\s*/, '').trim();
  }
  const badge = kind === 'yellow' ? { cls: 'is-yellow', label: '경고' } : kind === 'red' ? { cls: 'is-red', label: '퇴장' } : kind === 'og' ? { cls: 'is-goal', label: '자책골' } : { cls: 'is-goal', label: '골' };
  const hasScore = (kind === 'goal' || kind === 'og') && typeof r.hs === 'number' && typeof r.as === 'number' && Number.isFinite(r.hs) && Number.isFinite(r.as);
  return `<li class="ftl-row ${badge.cls}${side === 'home' ? ' side-home' : ' side-away'}" data-testid="timeline-row" data-kind="${esc(kind)}" data-side="${side}" data-idx="${idx}" style="--tc:${esc(team.color)};--tc-lite:${esc(tcLite)}">
    <span class="ftl-min">${esc(footballMinLabel(r.t) || '-')}</span>
    <span class="ftl-emblem">${emblem(team.id, 22)}</span>
    <span class="ftl-body">
      <span class="ftl-line"><strong class="ftl-name">${esc(name || team.short)}</strong><b class="ftl-badge">${esc(badge.label)}</b></span>
      ${detail ? `<span class="ftl-sub">${esc(detail)}</span>` : ''}
    </span>
    ${hasScore ? `<span class="ftl-score" data-testid="timeline-score"><b>${esc(String(r.hs))}</b><i>:</i><b>${esc(String(r.as))}</b></span>` : '<span class="ftl-score is-empty" aria-hidden="true"></span>'}
  </li>`;
}
function detailTimelineCardHtml(m, d) {
  if (!m || !m.real || !d) return '';
  if (m.sport !== 'football') return '';
  const log = Array.isArray(d.scoringLog) ? d.scoringLog.filter((r) => r && typeof r === 'object') : [];
  const evs = log.filter((r) => ['goal', 'og', 'yellow', 'red'].includes(String(r.k)));
  if (!evs.length) return '';
  const goals = evs.filter((r) => r.k === 'goal' || r.k === 'og').length;
  const yel = evs.filter((r) => r.k === 'yellow').length;
  const red = evs.filter((r) => r.k === 'red').length;
  const subParts = [];
  if (goals) subParts.push(`득점 ${goals}`);
  if (yel) subParts.push(`경고 ${yel}`);
  if (red) subParts.push(`퇴장 ${red}`);
  return `<section class="card ftl-card" data-testid="finished-timeline" data-kind="football" data-count="${evs.length}">
    <div class="card-head"><h2>득점 · 카드</h2><span class="sub">${esc(subParts.join(' · '))}</span></div>
    <ul class="ftl-list" data-testid="timeline-list">${evs.map((r, i) => footballTimelineRowHtml(m, d, r, i)).join('')}</ul>
  </section>`;
}

// -----------------------------------------------------------------------------
// 15. 경기 상세 — 종료 결과 리포트
// -----------------------------------------------------------------------------
function renderFinished(m) {
  requestMatchDetail(m);
  const data = finishedData(m);
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const hl = data.highlight || {};
  const url = highlightUrl({ ...hl, title: hl.title || `${h.short} vs ${a.short} 하이라이트`, query: hl.query });
  const hasReplay = !!m.live;
  const sim = simStore[m.id] || null;
  const finTabs = state.ui.finTab || {};
  // v3.3.25 — 종료 경기방 3탭: 결과 / 경기 정보(또는 분석) / 프리뷰(준비 중 · 내용 비움) — 옛 `라인업` 탭 자리
  // v3.2.3 — 홈 경유(LIVE·종료)면 분석 탭이 '경기 정보'(경기장·날씨·부상자·예상 라인업)로 바뀐다
  const homeTone = matchToneOf(m) === 'home';
  // 이전 저장 상태의 tab=lineup 은 경기 정보(analysis)로 폴백
  if (finTabs[m.id] === 'lineup') finTabs[m.id] = 'analysis';
  const ft = ['summary', 'analysis', 'preview'].includes(finTabs[m.id]) ? finTabs[m.id] : 'summary';
  const tabs = [
    { id: 'summary', label: '결과' },
    { id: 'analysis', label: homeTone ? '경기 정보' : '분석' },
    { id: 'preview', label: '프리뷰' },
  ];
  const tabBar = `<div class="room-tabs fin-tabs fin-tabs-3" role="tablist" aria-label="종료 경기 메뉴">${tabs
    .map((t) => `<button class="rtab ${ft === t.id ? 'active' : ''}" type="button" role="tab" aria-selected="${ft === t.id}" data-act="fin-tab" data-tab="${t.id}" data-match="${m.id}" data-testid="fin-tab-${t.id}">${t.label}</button>`)
    .join('')}</div>`;
  const lbOn = lbBoardEnabled(m);
  const hero = lbOn
    ? `<div class="room-head-v3 lb-head lb-head-finished" data-lb="1">${liveBoardHtml(m, null)}</div>`
    : `
    <section class="match-hero mh-finished is-${esc(m.sport)}" data-sport="${esc(m.sport)}" data-testid="finished-report">
      <div class="match-hero-top"><span class="match-hero-eyebrow">${leagueLabelHtml(m)}</span><span class="mh-pill">경기 종료</span></div>
      <div class="match-hero-teams">
        <div class="match-hero-team">${emblem(m.homeId, 52)}<strong>${esc(h.short)}</strong><span>홈</span></div>
        <div class="match-hero-center"><div class="res-score" data-testid="final-score">${scoreMarkup(data.score.home, data.score.away)}</div></div>
        <div class="match-hero-team">${emblem(m.awayId, 52)}<strong>${esc(a.short)}</strong><span>원정</span></div>
      </div>
      <p class="match-hero-sub">${esc(data.summary)}</p>
      <div class="match-hero-meta"><span>${ico('calendar', 14)} ${fmtDate(m.kickoff)}</span>${m.venue ? `<span>${ico('flag', 14)} ${esc(m.venue)}</span>` : ''}</div>
    </section>`;

  let body = '';
  if (ft === 'analysis') {
    body = `<div class="room-panels room-panels-v3" data-tab="analysis"${homeTone ? ' data-tone="home"' : ''}>${homeTone ? matchInfoPanelHtml(m) : (m.real ? realAnalysisPanelHtml(m, null) : finishedAnalysisPanelHtml(m))}</div>`;
  } else if (ft === 'preview') {
    body = `<div class="room-panels room-panels-v3" data-tab="preview">${matchPreviewPlaceholderHtml(m)}</div>`;
  } else {
    const keySub = m.real
      ? (m.sport === 'football' ? '득점자 · 도움' : m.sport === 'hockey' ? '득점 · 도움 · 골리' : m.sport === 'volleyball' ? '득점 · 공격 · 블로킹' : '경기 기록')
      : '득점자 · MVP';
    body = `<div class="room-panels room-panels-v3" data-tab="summary">
    ${detailTimelineCardHtml(m, detailOf(m.id))}
    <section class="card" data-testid="finished-key">
      <div class="card-head"><h2>주요 기록</h2><span class="sub">${keySub}</span></div>
      ${m.real
        ? (detailLeadersHtml(m) || realDetailNoteHtml(m, 'real-no-scorers'))
        : `<ul class="key-list">${data.keyPlayers
            .map(
              (k) => `<li class="key-row">
          <span class="key-emblem">${emblem(k.teamId, 28)}</span>
          <div class="key-body"><strong>${esc(k.name)}${k.tag ? ` <span class="tag-mvp">${esc(k.tag)}</span>` : ''}</strong><span>${esc(k.line)} · ${esc(TEAMS[k.teamId].short)}</span></div>
        </li>`
            )
            .join('')}</ul>`}
    </section>

    <section class="card" data-testid="finished-stats">
      <div class="card-head"><h2>최종 통계</h2><span class="sub">${esc(h.short)} vs ${esc(a.short)}</span></div>
      ${periodDetailHtml(m, sim)}
      ${m.real
        ? (realStatsRows(m).length ? statRowsHtml(realStatsRows(m)) : realDetailNoteHtml(m, 'real-no-stats'))
        : `${specialRecordsHtml(m, sim)}${statRowsHtml(data.stats || [])}`}
    </section>

    ${detailScoringLogCardHtml(m, null, { mode: 'finished' })}

    <section class="card" data-testid="finished-highlight">
      <div class="card-head"><h2>공식 하이라이트</h2></div>
      <a class="hl-link-row" href="${esc(url)}" target="_blank" rel="noopener" data-testid="highlight-outlink" data-outlink="1">
        <span class="hl-link-thumb">${ico('play', 20)}</span>
        <span class="hl-link-text"><strong>${esc(hl.title || `${h.short} vs ${a.short} 하이라이트`)}</strong><span>${esc(hl.channel || `${m.leagueName} 공식 채널`)} · YouTube에서 보기</span></span>
        ${ico('external', 18)}
      </a>
    </section>

    ${hasReplay ? `<button class="btn navy wide" type="button" data-act="sim-replay" data-match="${m.id}" data-testid="sim-replay">${ico('reset', 15)} AI 중계 다시 보기</button>` : ''}
    </div>`;
  }
  return `${hero}${tabBar}${body}`;
}

// -----------------------------------------------------------------------------
// 16. 라우팅 · 셸
// -----------------------------------------------------------------------------
function parseRoute() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  const parts = raw.split('?')[0].split('/').filter(Boolean);
  if (!parts.length) return { name: 'home' };
  if (parts[0] === 'match' && parts[1]) {
    const id = decodeURIComponent(parts[1]);
    if (MATCH_MAP[id]) return { name: 'match', id };
    return { name: 'missing', kind: 'match' };
  }
  // v3.3.0 — 팬 랭킹·팬 예상 프로필 라우트 제거 (홈·일정·순위/뉴스·MY 정보 제공 중심)
  if (['home', 'schedule', 'standings', 'news', 'my', 'search'].includes(parts[0])) return { name: parts[0] };
  return { name: 'missing' };
}

const shell = $('appShell');
const appbarEl = $('appbar');
const viewEl = $('view');
const tabbarEl = $('tabbar');
const toastEl = $('toast');
const sheetBackdrop = $('sheetBackdrop');
const sheetEl = $('sheet');

function renderAppbar(route) {
  const spinning = REFRESH.busy ? ' is-spinning' : '';
  // v2.6.0 — 링크 공유 버튼: 일정·순위표·뉴스·MY(주소 hash가 바뀌는 화면)에 표시
  const shareBtn = `<button class="icon-btn" type="button" data-act="share-link" aria-label="현재 화면 링크 공유" title="링크 공유" data-testid="share-btn">${ico('share', 19)}</button>`;
  // v3.3.0 — 초반 기획 단순화: 상단 트로피(팬 랭킹) · 팬 활동 알림함(종) 진입점 제거 → 정보 제공 중심
  const makeRight = (withShare) => `<div class="appbar-actions">
      ${withShare ? shareBtn : ''}
      <button class="icon-btn${spinning}" type="button" data-act="refresh-app" aria-label="새로고침" title="새로고침" aria-busy="${REFRESH.busy ? 'true' : 'false'}" data-testid="refresh-btn">${ico('refresh', 20)}</button>
      <a class="icon-btn" href="#/search" aria-label="검색" data-testid="open-search">${ico('search', 21)}</a>
    </div>`;
  const right = makeRight(true);
  const rightHome = makeRight(false);
  const backBtn = `<button class="icon-btn page-back" type="button" data-act="page-back" aria-label="뒤로 가기" data-testid="page-back">${ico('back', 22)}</button>`;
  let html = '';
  let hasBack = false;
  if (route.name === 'home') {
    // v3.3.59 — 승인 시안 B: TL 모노그램 아이콘 + TEAMLOOK 워드마크(사선 시안 라인) + LIVE SPORTS 배지 (순수 SVG/CSS)
    html = `<a class="brand brand-v3359 brand-logo-left" href="#/home" aria-label="TEAMLOOK SPORTS 홈" data-testid="brand-header">
      <img class="brand-mark" src="./icons/header-brand-96.png?v=3.3.64" width="30" height="30" alt="" draggable="false" data-testid="brand-mark">
    </a>
    <a class="brand-v3359 brand-center-word" href="#/home" aria-label="TEAMLOOK 홈" data-testid="brand-wordmark">
      <span class="brand-word">TEAMLOOK</span>
      <svg class="brand-line" viewBox="0 0 96 5" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs><linearGradient id="tlBrandLineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22D3EE" stop-opacity="0.25"/><stop offset="0.45" stop-color="#38E1F5"/><stop offset="1" stop-color="#2EA8FF"/></linearGradient></defs><path d="M2 4.1 Q46 0.8 94 2.5" fill="none" stroke="url(#tlBrandLineGrad)" stroke-width="1.9" stroke-linecap="round"/></svg>
    </a>${rightHome}`;
  } else if (route.name === 'match') {
    // v2.6.0 — 리그명 중복 제거: 상단 제목은 팀 대결 이름, 상태 배지는 히어로에만 둔다
    const m = MATCH_MAP[route.id];
    const title = m ? `${TEAMS[m.homeId].short} vs ${TEAMS[m.awayId].short}` : '경기';
    html = `<button class="icon-btn" type="button" data-act="match-back" aria-label="뒤로 가기" data-testid="match-back">${ico('back', 22)}</button>
      <div class="appbar-center"><div class="appbar-title">${esc(title)}</div></div>
      <div class="appbar-spacer"></div>`;
  } else if (route.name === 'search') {
    html = `<button class="icon-btn" type="button" data-act="nav-back" aria-label="뒤로 가기" data-testid="nav-back">${ico('back', 22)}</button>
      <div class="appbar-center"><div class="appbar-title">검색</div></div><div class="appbar-spacer"></div>`;
  } else if (route.name === 'missing') {
    html = `<button class="icon-btn" type="button" data-act="page-back" aria-label="뒤로 가기" data-testid="page-back">${ico('back', 22)}</button>
      <div class="appbar-center"><div class="appbar-title">페이지를 찾을 수 없음</div></div><div class="appbar-spacer"></div>`;
  } else {
    // v2.7.0 — 최상위 택(홈·일정·뉴스·MY)에는 상단 < 뒤로가기를 두지 않는다.
    //   하위 화면인 순위표와 뉴스 종목 상세에서만 표시한다.
    const titles = { schedule: '일정·상세', standings: '순위표', news: '뉴스 · 영상', my: 'MY' };
    const newsDetail = route.name === 'news' && state.ui.newsSport && state.ui.newsSport !== 'all';
    hasBack = route.name === 'standings' || newsDetail;
    html = `${hasBack ? backBtn : ''}<h1 class="appbar-title left">${esc(titles[route.name] || '')}</h1>${right}`;
  }
  appbarEl.classList.toggle('has-back', hasBack);
  appbarEl.innerHTML = html;
}

function renderTabbar(route) {
  // v2.6.0 — 순위표는 일정 흐름의 하위 화면이라 하단 메뉴는 일정 탭을 켜 둔 채 보인다
  const active = route.name === 'standings' ? 'schedule' : route.name;
  const show = ['home', 'schedule', 'news', 'my', 'standings'].includes(route.name);
  tabbarEl.classList.toggle('hidden', !show);
  tabbarEl.innerHTML = TABS.map(
    (t) =>
      `<a class="tabbtn ${active === t.id && show ? 'active' : ''}" href="${t.href}" data-tab="${t.id}" ${active === t.id && show ? 'aria-current="page"' : ''} data-testid="tab-${t.id}">${ico(t.icon, 22)}<span>${t.label}</span></a>`
  ).join('');
}

function renderMissing() {
  return `<section class="missing-page" data-testid="missing-page">
    <div class="missing-code" aria-hidden="true">404</div>
    <h2>페이지를 찾을 수 없어요</h2>
    <p>주소가 바뀌었거나 존재하지 않는 경기·화면이에요.<br>아래 버튼으로 홈에 돌아가서 다시 찾아보세요.</p>
    <a class="btn navy missing-home" href="#/home" data-testid="missing-home">${ico('home', 16)} 홈으로 가기</a>
  </section>`;
}

function renderView(route) {
  if (route.name === 'home') return renderHome();
  if (route.name === 'schedule') return renderSchedule();
  if (route.name === 'standings') return renderStandings();
  if (route.name === 'news') return renderNews();
  if (route.name === 'my') return renderMy();
  if (route.name === 'search') return renderSearch();
  if (route.name === 'match') {
    const m = MATCH_MAP[route.id];
    if (!m) return renderMissing();
    if (m.status === 'upcoming') return renderPreview(m);
    if (effectiveStatus(m) === 'live') return renderLiveRoom(m);
    return renderFinished(m);
  }
  if (route.name === 'missing') {
    // v3.2.8 — 푸시 알림 탭 등으로 #/match/<id> 딥링크 콜드 스타트: 실데이터가 도착하기 전 404 깜빡임 대신 로딩 표시
    const deepMatch = /^#\/match\/[^?]+/.test(location.hash || '');
    if (deepMatch && !LIVE_MATCHES.loaded && !LIVE_MATCHES.error) {
      return `<section class="missing-page" data-testid="match-deeplink-loading" role="status"><div class="feed-loading"><i class="feed-spinner" aria-hidden="true"></i><span>경기 정보를 불러오는 중이에요…</span></div></section>`;
    }
    return renderMissing();
  }
  return `<div class="empty-card">경기를 찾을 수 없어요. <a href="#/home">홈으로</a></div>`;
}

let lastHash = '';
function render() {
  const route = parseRoute();
  let h = location.hash || '#/home';
  const prevRoute = ui.route;
  // v3.3.41 — 경기방을 떠나면 그 경기의 중계판 상태 기억을 지운다 (다시 들어오면 첫 진입 연출 1회 재생)
  if (prevRoute && prevRoute.name === 'match' && (route.name !== 'match' || String(route.id || '') !== String(prevRoute.id || ''))) {
    delete LB_MEM[prevRoute.id];
    delete LB_FX_MEM[prevRoute.id];
    delete LB_TERR_MEM[prevRoute.id];
    if (LB_FX.active || LB_FX.queue.length) { LB_FX.queue.length = 0; clearTimeout(LB_FX.timer); LB_FX.timer = 0; lbFxHide(); }
  }
  // v3.2.9 — 같은 라우트 상태 재렌더(체크박스·토글·탭 등)에서는 보던 스크롤 위치를 그대로 유지한다.
  //   (MY 알림 설정 체크할 때마다 viewEl.scrollTop = 0 으로 맨 위로 튀던 버그 수정 · 라우트가 실제로 바뀔 때만 맨 위로)
  const prevHash = lastHash;
  const sameRoute = !!(prevRoute && prevRoute.name === route.name && String(prevRoute.id || '') === String(route.id || '') && String(prevHash || '') === String(h || ''));
  // v3.3.5 — 떠나는 화면(prevHash)의 스크롤 위치만 저장하고, 새 화면(h)의 저장값은 절대 건드리지 않는다.
  //   (v3.3.0 은 saveViewScroll() 로 location.hash(이미 바뀐 새 화면) 자리에 이전 화면의 scrollTop 을 덮어써
  //    뒤로가기 때 목록 위치가 경기 화면의 스크롤 값(대개 0~수백 px = 맨 위)으로 바뀌었다)
  if (prevRoute && prevHash && prevHash !== h) {
    const leaveTop = Math.round(viewEl.scrollTop);
    if (leaveTop > 0 || SCROLL_POS[prevHash] === undefined) {
      SCROLL_POS[prevHash] = leaveTop;
      persistScrollPos();
    }
  }
  if (ui.route && ['home', 'schedule', 'standings', 'news', 'my', 'search'].includes(ui.route.name) && h !== lastHash) {
    ui.listHash = lastHash || '#/home';
  }
  // v2.6.0 — 경기 상세도 새로 들어올 때는 기본 탭으로 초기화
  // v3.0.0 — MY '내 승부 예상' 등에서 특정 탭으로 바로 들어올 때(pendingMatchTab)는 그 탭을 연다
  // v3.0.8 — 상태별 경기방 탭: 예정 4탭(분석/승부 예상/라인업/응원톡) · 진행 중 3탭(중계·응원/분석/라인업) · 종료 3탭(결과·응원/분석/라인업)
  //   승부 예상 탭은 예정 경기 전용 — 해시 딥링크(?tab=predict)로 들어와도 진행 중·종료 경기에서는 자동으로 기본 탭으로 되돌린다
  if (route.name === 'match' && route.id && (!prevRoute || prevRoute.name !== 'match' || prevRoute.id !== route.id)) {
    if (!state.ui.finTab) state.ui.finTab = {};
    const mm = MATCH_MAP[route.id];
    const mSt = mm ? (mm.status === 'upcoming' ? 'upcoming' : effectiveStatus(mm)) : '';
    const pend = ui.pendingMatchTab && ui.pendingMatchTab.id === route.id ? ui.pendingMatchTab : null;
    const rawHash = (location.hash || '').replace(/^#\/?/, '');
    const qi = rawHash.indexOf('?');
    const qtabRaw = qi >= 0 ? new URLSearchParams(rawHash.slice(qi + 1)).get('tab') || '' : '';
    // v3.3.25 — 이전 링크의 tab=lineup 은 경기 정보(analysis) 탭으로 폴백
    const qtab = qtabRaw === 'lineup' ? 'analysis' : qtabRaw;
    // v3.2.3 — 진입 출처(from=home|schedule)는 탭이 바뀌어도 주소에 그대로 남긴다
    const qfrom = qi >= 0 ? new URLSearchParams(rawHash.slice(qi + 1)).get('from') || '' : '';
    // v3.3.25 — 옛 `라인업` 탭 제거 → `프리뷰`(준비 중) 탭: 예정 2탭(경기 정보 · 프리뷰) · 진행 중 3탭(중계 · 경기 정보 · 프리뷰) · 종료 3탭(결과 · 경기 정보 · 프리뷰)
    const UP_TABS = ['analysis', 'preview'];
    const LIVE_TABS = ['chat', 'analysis', 'preview'];
    const FIN_TABS = ['summary', 'analysis', 'preview'];
    const fromProfile = !!(prevRoute && (prevRoute.name === 'fan' || prevRoute.name === 'ranking'));
    if (fromProfile && mm) {
      // 팬 프로필·랭킹에서 돌아올 때는 보던 탭을 그대로 연다
      if (mSt === 'upcoming') ui.upTab[route.id] = UP_TABS.includes(ui.upTab[route.id]) ? ui.upTab[route.id] : 'analysis';
      else if (mSt === 'live') ui.liveTab[route.id] = LIVE_TABS.includes(ui.liveTab[route.id]) ? ui.liveTab[route.id] : 'chat';
      else if (mSt === 'finished') state.ui.finTab[route.id] = FIN_TABS.includes(state.ui.finTab[route.id]) ? state.ui.finTab[route.id] : 'summary';
    } else if (mSt === 'upcoming') {
      const want = pend && UP_TABS.includes(pend.tab) ? pend.tab : qtab;
      ui.upTab[route.id] = UP_TABS.includes(want) ? want : 'analysis';
      ui.liveTab[route.id] = 'chat';
      state.ui.finTab[route.id] = 'summary';
    } else if (mSt === 'live') {
      const want = pend && LIVE_TABS.includes(pend.tab) ? pend.tab : qtab;
      // 진행 중 경기의 predict 요청은 자동으로 중계·응원 탭으로 → 등록 폼이 렌더링되지 않는다
      ui.liveTab[route.id] = LIVE_TABS.includes(want) ? want : 'chat';
      state.ui.finTab[route.id] = 'summary';
    } else if (mSt === 'finished') {
      const want = pend && FIN_TABS.includes(pend.finTab) ? pend.finTab : qtab;
      state.ui.finTab[route.id] = FIN_TABS.includes(want) ? want : 'summary';
      ui.liveTab[route.id] = 'chat';
    }
    if (qtab) {
      const allowed = mSt === 'upcoming' ? UP_TABS : mSt === 'live' ? LIVE_TABS : FIN_TABS;
      if (!allowed.includes(qtab)) {
        // 허용되지 않는 탭 딥링크는 주소에서도 지운다 (예: 진행 중 ?tab=predict → #/match/<id>)
        try {
          history.replaceState(history.state, '', `#/match/${encodeURIComponent(route.id)}${(qfrom === 'home' || qfrom === 'schedule') ? `?from=${qfrom}` : ''}`);
        } catch (err) {
          /* ignore */
        }
        h = location.hash || '#/home';
      }
    }
    ui.pendingMatchTab = null;
  }
  // v3.3.20 — 순위표에 들어올 때마다 항상 '기본' 보기(승·무·패 / 승·패 무스크롤)로 연다.
  //   상세 보기를 보다 다른 화면으로 나갔다 다시 들어와도 '기본'으로 시작한다(같은 화면 안 재렌더는 유지).
  if (route.name === 'standings' && (!prevRoute || prevRoute.name !== 'standings')) {
    if (state.ui.standingsMode !== 'basic') {
      state.ui.standingsMode = 'basic';
      saveState();
    }
  }
  // v3.3.5 — 뒤로가기 스크롤 복원 판정 (popstate/hashchange 도착 순서와 무관하게 동작)
  //   · ui.restoreHash === h : 브라우저/안드로이드 뒤로가기(popstate)·goBack fallback 으로 돌아온 경우 → 저장 위치 복원
  //   · ui.pushHash === h    : 링크 클릭·navigateTo 로 새 화면에 들어온 경우 → 맨 위(0)
  //   · 둘 다 없음(해시 이벤트 순서가 뒤바뀐 경우) : 경기 상세·검색·순위표 등 하위 화면에서 목록으로 돌아오면 저장 위치 복원
  const LIST_ROUTES = ['home', 'schedule', 'standings', 'news', 'my', 'search'];
  const SUB_ROUTES = ['match', 'search', 'standings', 'missing'];
  let keepTop = sameRoute ? viewEl.scrollTop : 0;
  if (!sameRoute) {
    cancelScrollPin();
    const pushHere = !!ui.pushHash && ui.pushHash === h;
    const restoreHere = !!ui.restoreHash && ui.restoreHash === h;
    const orderFallback = !pushHere && !restoreHere && !!prevRoute && prevRoute.name !== route.name && SUB_ROUTES.includes(prevRoute.name) && LIST_ROUTES.includes(route.name);
    ui.lastNavKind = pushHere ? 'push' : 'other';
    if (restoreHere || (orderFallback && SCROLL_POS[h] !== undefined)) {
      keepTop = Math.max(0, Math.round(SCROLL_POS[h] || 0));
      ui.lastNavKind = 'restore';
    }
  }
  ui.pushHash = '';
  ui.restoreHash = '';
  ui.route = route;
  lastHash = h;
  stopLiveLoop();
  stopCountdown();
  stopCarousel();
  document.body.dataset.view = route.name;
  document.body.dataset.route = route.name;
  renderAppbar(route);
  viewEl.innerHTML = renderView(route);
  renderTabbar(route);
  viewEl.scrollTop = keepTop > 0 ? keepTop : 0;
  afterRender(route);
  if (route.name === 'my') applyMyFavFilter();
  if (!sameRoute && keepTop > 0) {
    // v3.3.5 — 레이아웃 반영·이미지 로딩으로 높이가 바뀌어도 사용자가 직접 터치·휠·키를 누르기 전까지만 복원 위치 고정
    pinScrollRestore(h, keepTop);
  }
  if (route.name === 'my') kickPushSubCheck();
  shell.dataset.ready = '1';
  shell.dataset.route = route.name;
}

// -----------------------------------------------------------------------------
// 17. 라이브 루프 & DOM 패치
// -----------------------------------------------------------------------------
function stopLiveLoop() {
  if (ui.rafId) cancelAnimationFrame(ui.rafId);
  ui.rafId = 0;
  ui.lastTs = 0;
  ui.activeSimId = null;
}
function stopCountdown() {
  if (ui.countdownTimer) clearInterval(ui.countdownTimer);
  ui.countdownTimer = 0;
}
function stopCarousel() {
  if (ui.carouselTimer) clearInterval(ui.carouselTimer);
  ui.carouselTimer = 0;
}
function setupCarousel() {
  stopCarousel();
  const track = $('fdTrack');
  if (!track) return;
  const slides = [...track.children];
  const dots = [...document.querySelectorAll('.fd-dot')];
  const key = heroSlidesKey();
  const savedIdx = Math.min(readHeroIdx(key), Math.max(0, slides.length - 1));
  ui.carouselIndex = savedIdx;
  ui.carouselSlides = slides.length;
  let raf = 0;
  const update = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const trackLeft = track.getBoundingClientRect().left;
      let best = 0;
      let bestD = Infinity;
      slides.forEach((sl, i) => {
        const d = Math.abs(sl.getBoundingClientRect().left - trackLeft);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best !== ui.carouselIndex) {
        ui.carouselIndex = best;
        dots.forEach((dt, i) => dt.classList.toggle('active', i === best));
      }
      writeHeroIdx(key, best);
    });
  };
  track.addEventListener('scroll', update, { passive: true });
  const go = (i, animate = true) => {
    const sl = slides[i];
    if (!sl) return;
    const left = track.scrollLeft + (sl.getBoundingClientRect().left - track.getBoundingClientRect().left);
    if (animate) {
      try {
        track.scrollTo({ left, behavior: 'smooth' });
      } catch (err) {
        track.scrollLeft = left;
      }
    } else {
      track.scrollLeft = left;
    }
    ui.carouselIndex = i;
    dots.forEach((dt, k) => dt.classList.toggle('active', k === i));
    writeHeroIdx(key, i);
  };
  ui.carouselGo = go;
  // v2.8.2 — 자동 넘김(5.2초 타이머) 완전 제거: 손으로 밀거나 점(dot)을 눌러야만 넘어간다.
  //   다시 열어도 보던 카드 위치 유지(관심경기 목록이 바뀌면 0번부터).
  if (savedIdx > 0) {
    go(savedIdx, false);
    requestAnimationFrame(() => {
      if (ui.carouselIndex === savedIdx) go(savedIdx, false);
    });
  }
}

// v2.6.0 — 보던 위치(스크롤) 저장·복원: 새로고침해도 같은 화면·같은 위치로 돌아온다
// v3.3.5 — 라우트별 위치를 sessionStorage 에 함께 보존(새로고침·PWA 복원 뒤에도 뒤로가기 위치 유지)
const SCROLL_KEY = 'teamlook.scroll.v1';
const SCROLL_POS_KEY = 'teamlook.scrollpos.v1';
const SCROLL_POS = {}; // v3.3.0 — 라우트별 마지막 스크롤 위치(뒤로가기 복원용)
try {
  const rawPos = sessionStorage.getItem(SCROLL_POS_KEY);
  if (rawPos) {
    const saved = JSON.parse(rawPos);
    if (saved && typeof saved === 'object') {
      Object.keys(saved).forEach((k) => {
        const n = Number(saved[k]);
        if (Number.isFinite(n) && n >= 0) SCROLL_POS[k] = Math.round(n);
      });
    }
  }
} catch (err) {
  /* ignore */
}
let scrollRaf = 0;
function persistScrollPos() {
  try {
    sessionStorage.setItem(SCROLL_POS_KEY, JSON.stringify(SCROLL_POS));
  } catch (err) {
    /* ignore */
  }
}
function saveViewScroll() {
  if (ui.scrollPin) return; // v3.3.5 — 복원 위치 고정 중에는 레이아웃이 잠깐 줄며 생긴 중간값을 저장하지 않는다
  try {
    const h = location.hash || '#/home';
    const top = Math.round(viewEl.scrollTop);
    SCROLL_POS[h] = top;
    sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ hash: h, top }));
    persistScrollPos();
  } catch (err) {
    /* sessionStorage 를 못 쓰는 환경은 위치 복원 생략 */
  }
}
// v3.3.5 — 복원한 스크롤 위치를 짧은 동안 고정한다: render 직후 레이아웃 반영·이미지 로딩으로 높이가 바뀌어도
//   사용자가 직접 터치·휠·키를 누르기 전까지만(최대 1초) 목표 위치를 유지한다.
function cancelScrollPin() {
  const p = ui.scrollPin;
  if (!p) return;
  ui.scrollPin = null;
  if (p.raf) cancelAnimationFrame(p.raf);
  (p.timers || []).forEach((t) => clearTimeout(t));
}
// v3.3.59 — 뒤로가기 복원 시 스티키 날짜바 아래로 첫 카드 윗줄(벨·태그)이 잘리지 않게 카드 윗변을 날짜바 바로 아래에 맞춘다
function stickyRestoreTop(hash, top) {
  if (!/^#\/home/.test(String(hash || ''))) return top;
  const bar = viewEl.querySelector('.feed-datebar');
  if (!bar) return top;
  const br = bar.getBoundingClientRect();
  if (br.height <= 0) return top;
  const cards = viewEl.querySelectorAll('.feed-card, .feed-lg-head');
  for (const c of cards) {
    const r = c.getBoundingClientRect();
    if (r.bottom <= br.bottom + 1) continue;
    if (r.top < br.bottom - 1) return Math.max(0, Math.round(top + (br.bottom - r.top)));
    break;
  }
  return top;
}
function pinScrollRestore(hash, top) {
  cancelScrollPin();
  const target = Math.max(0, Math.round(Number(top) || 0));
  if (!(target > 0)) return;
  const p = { hash, top: target, raf: 0, timers: [] };
  ui.scrollPin = p;
  const apply = () => {
    if (ui.scrollPin !== p) return;
    if ((location.hash || '#/home') !== p.hash) {
      cancelScrollPin();
      return;
    }
    p.top = stickyRestoreTop(p.hash, p.top);
    if (Math.abs(viewEl.scrollTop - p.top) > 0.5) viewEl.scrollTop = p.top;
  };
  apply();
  p.raf = requestAnimationFrame(() => {
    apply();
    p.raf = requestAnimationFrame(apply);
  });
  [50, 150, 300, 600, 1000].forEach((ms, i, arr) => {
    p.timers.push(
      setTimeout(() => {
        if (ui.scrollPin !== p) return;
        apply();
        if (i === arr.length - 1) cancelScrollPin();
      }, ms)
    );
  });
}
// 사용자가 직접 화면을 만지면(터치·휠·키) 복원 고정을 즉시 풀어 정상 스크롤을 방해하지 않는다
['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach((ev) => {
  window.addEventListener(ev, () => cancelScrollPin(), { capture: true, passive: true });
});
function restoreViewScroll() {
  try {
    const raw = sessionStorage.getItem(SCROLL_KEY);
    if (!raw) return;
    const v = JSON.parse(raw);
    const h = location.hash || '#/home';
    if (v && v.hash === h && Number(v.top) > 0) pinScrollRestore(h, Number(v.top));
  } catch (err) {
    /* ignore */
  }
}
// v3.2.6 — 우측 하단 플로팅 ↑ 버튼(스크롤을 내렸을 때만 · 작고 방해 안 되게) + 맨 위로 스크롤
const scrollTopFabEl = document.getElementById('scrollTopFab');
function updateScrollTopFab() {
  if (!scrollTopFabEl) return;
  const route = ui.route || {};
  // v3.3.30 — MY(설정)에서는 플로팅 ↑ 버튼을 숨긴다: 맨 아래 앱 설치(PWA) 카드의 '설치 방법' 버튼을 가리지 않게
  const show = viewEl.scrollTop > 320 && !ui.sheet && route.name !== 'match' && route.name !== 'search' && route.name !== 'my';
  scrollTopFabEl.classList.toggle('show', show);
  scrollTopFabEl.setAttribute('aria-hidden', show ? 'false' : 'true');
  scrollTopFabEl.tabIndex = show ? 0 : -1;
}
function scrollViewToTop() {
  try {
    viewEl.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    viewEl.scrollTop = 0;
  }
}
viewEl.addEventListener(
  'scroll',
  () => {
    updateScrollTopFab();
    if (!ui.scrollReady) return;
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      saveViewScroll();
    });
  },
  { passive: true }
);
window.addEventListener('pagehide', () => {
  if (ui.scrollReady) saveViewScroll();
});
window.addEventListener('beforeunload', () => {
  if (ui.scrollReady) saveViewScroll();
});
// v2.6.0 — 필터 칩을 고르면 선택된 칩이 가로 스크롤 안에 보이도록 가운데로 맞춘다
function scrollActiveChips() {
  document.querySelectorAll('#view .chips, #view .seg-row, #view .status-filter, #view .feed-tabs').forEach((box) => {
    if (box.scrollWidth <= box.clientWidth + 1) return;
    const act = box.querySelector('.chip.active, .seg.active, .schip.active, .feed-tab.active');
    if (!act) return;
    const br = box.getBoundingClientRect();
    const ar = act.getBoundingClientRect();
    if (ar.left < br.left - 1 || ar.right > br.right + 1) {
      box.scrollLeft += ar.left + ar.width / 2 - (br.left + br.width / 2);
    }
  });
}
// v2.7.0 — 가로 칩 줄: 넘치는 줄에만 오른쪽 페이드 힌트(is-scrollable)를 켜고, 끝까지 스크롤하면(at-end) 끈다
function updateScrollHint(box) {
  if (!box || !box.classList) return;
  const over = box.scrollWidth > box.clientWidth + 1;
  box.classList.toggle('is-scrollable', over);
  box.classList.toggle('at-end', !over || box.scrollLeft + box.clientWidth >= box.scrollWidth - 2);
}
function updateScrollHints() {
  document.querySelectorAll('#view .chips, #view .status-filter, #view .fd-kr-row, #view .stand-scroll, #view .feed-tabs').forEach(updateScrollHint);
}
document.addEventListener(
  'scroll',
  (e) => {
    const t = e.target;
    if (t && t.classList && (t.classList.contains('chips') || t.classList.contains('status-filter') || t.classList.contains('fd-kr-row') || t.classList.contains('stand-scroll') || t.classList.contains('feed-tabs'))) updateScrollHint(t);
  },
  true
);
window.addEventListener('resize', () => updateScrollHints());

function afterRender(route) {
  ui.route = route;
  if (route.name === 'home') {
    setupCarousel();
    scheduleIdleDetailPrefetch(); // v3.3.57 — 홈 목록 렌더 후 유휴 시간에 라이브·예정 상위 경기 상세를 미리 받아 둔다
  } else if (route.name === 'match') {
    const m = MATCH_MAP[route.id];
    try {
      if (m) mountLiveBoard(m);
    } catch (err) {
      /* 중계판 애니메이션 실패는 화면 표시에 영향을 주지 않는다 */
    }
    try {
      if (m) lbTerritoryMount(m);
    } catch (err) {
      /* v3.3.48 영역 오버레이 초기화 실패는 화면 표시에 영향을 주지 않는다 */
    }
    try {
      if (LB_FX.active) lbFxAnchor();
      if (m) lbFxSync(m);
    } catch (err) {
      /* v3.3.44 3D 연출 자동 트리거 실패는 화면 표시에 영향을 주지 않는다 */
    }
    if (m && m.status === 'live') {
      const sim = ensureSim(m);
      const tr = trackerFor(m);
      tr.mount();
      if (sim) {
        tr.derive(sim);
        tr.seen = sim.events.length;
      }
      if (sim && !sim.finished && !sim.real) {
        ui.activeSimId = m.id;
        ui.feedRendered = sim.feed.length;
        ui.rafId = requestAnimationFrame(liveLoop);
      } else if (sim && sim.real) {
        // v3.1.0 — 실데이터 경기는 자동 재생 없이 API-Sports 스냅샷을 그대로 보여 준다
        ui.activeSimId = null;
      } else if (sim && sim.finished) {
        // 재생 중 종료된 경우 renderFinished 가 이미 그려졌다.
        ui.activeSimId = null;
      }
    } else if (m && m.status === 'upcoming') {
      ui.countdownTimer = setInterval(() => {
        const el = document.querySelector('[data-testid="countdown"]');
        if (el) el.textContent = countdownText(m.kickoff);
      }, 1000);
    }
  } else if (route.name === 'search') {
    renderSearchResults(ui.searchQuery);
    // v2.7.0 — 검색 입력창 자동 포커스: 렌더 직후 + 다음 프레임 + 잠시 뒤 한 번 더 시도
    //   (모바일 브라우저가 첫 호출을 무시하는 경우까지 최대한 잡는다)
    const focusSearch = () => {
      const inp = $('searchInput');
      if (!inp) return;
      try {
        inp.focus({ preventScroll: true });
      } catch (err) {
        inp.focus();
      }
    };
    focusSearch();
    requestAnimationFrame(focusSearch);
    setTimeout(focusSearch, 80);
    setTimeout(focusSearch, 260);
  }
  requestAnimationFrame(() => {
    scrollActiveChips();
    updateScrollHints();
    updateScrollTopFab();
    if (!ui.scrollRestored) {
      ui.scrollRestored = true;
      restoreViewScroll();
      requestAnimationFrame(() => {
        ui.scrollReady = true;
      });
    }
  });
}

function liveLoop(ts) {
  if (ui.frozen) {
    ui.rafId = 0;
    return;
  }
  if (!ui.activeSimId) {
    ui.rafId = 0;
    return;
  }
  const id = ui.activeSimId;
  const sim = simStore[id];
  if (!sim) {
    ui.rafId = 0;
    return;
  }
  if (!ui.lastTs) ui.lastTs = ts;
  const dt = Math.min(0.5, Math.max(0, (ts - ui.lastTs) / 1000));
  ui.lastTs = ts;
  const wasFinished = sim.finished;
  sim.tick(dt);
  if (sim.finished && !wasFinished) {
    ui.activeSimId = null;
    ui.rafId = 0;
    render();
    return;
  }
  updateLiveDom(sim);
  ui.rafId = requestAnimationFrame(liveLoop);
}

function updateLiveDom(sim, meta = {}) {
  const m = sim.match;
  const scoreEl = $('liveScore');
  let changedHome = false;
  let changedAway = false;
  const boardTxt = liveBoardScoreTexts(sim);
  const hTxt = boardTxt.home;
  const aTxt = boardTxt.away;
  if (scoreEl) {
    // v2.5.2 — 실제로 바뀐 팀 숫자에만 마이크로 팝(scale 1 → 1.14 → 1, 320ms)
    const hEl = $('liveScoreHome');
    const aEl = $('liveScoreAway');
    if (hEl && aEl) {
      if (hEl.textContent !== hTxt) {
        hEl.textContent = hTxt;
        changedHome = true;
        popScoreNum(hEl);
      }
      if (aEl.textContent !== aTxt) {
        aEl.textContent = aTxt;
        changedAway = true;
        popScoreNum(aEl);
      }
    } else {
      const txt = `${hTxt} : ${aTxt}`;
      if (scoreEl.textContent !== txt) scoreEl.textContent = txt;
    }
  }
  const clockEl = $('liveClock');
  if (clockEl) clockEl.textContent = liveBoardClockText(sim);
  const tickEl = $('liveTicker');
  if (tickEl) tickEl.textContent = sim.ticker || '';
  const updEl = $('liveUpdated');
  // v3.0.1 — 상단 줄 절약: '데모 중계 · 4초 전' 형태로 짧게
  if (updEl) updEl.textContent = `${Math.max(0, Math.floor((Date.now() - sim.updatedAt) / 1000))}초 전`;
  updateSyncIndicator(sim);
  syncChatCount(sim);
  // v3.0.0 — 응원방 접속자 수 실시간 반영 (스코어보드 + 응원톡 카드 머리말)
  const vw = document.querySelector('[data-testid="v3-room-viewers"]');
  if (vw) vw.textContent = `${sim.chatCount}명 접속`;
  const svw = document.querySelector('[data-testid="sb-viewers"]');
  if (svw) svw.textContent = `응원방 ${sim.chatCount}명 접속`;

  const feed = $('feed');
  if (feed && ui.feedRendered < sim.feed.length) {
    // v2.6.0 — 사용자가 위쪽(지난 중계)을 보고 있으면 새 메시지가 와도 강제로 아래로 끌어내리지 않는다
    const gap = viewEl.scrollHeight - viewEl.scrollTop - viewEl.clientHeight;
    const nearBottom = gap < 80;
    for (let i = ui.feedRendered; i < sim.feed.length; i++) {
      const it = sim.feed[i];
      if (it.kind === 'fan' && state.blockedUsers.includes(it.user)) continue;
      feed.insertAdjacentHTML('beforeend', feedItemHtml(it));
    }
    ui.feedRendered = sim.feed.length;
    if (nearBottom) viewEl.scrollTop = viewEl.scrollHeight;
  }
  const tl = $('timelineList');
  if (tl) tl.innerHTML = timelineHtml(m);
  const sb = $('statsBody');
  if (sb) {
    // v2.5.2 — 내용 서명이 바뀔 때만 다시 그린다 (강조 하이라이트 유지·DOM 깜빡임 방지)
    const sig = String(statsBodySig(m, sim));
    if (sb.dataset.sig !== sig) {
      sb.innerHTML = statsBodyHtml(m, sim);
      sb.dataset.sig = sig;
    }
  }
  const ctl = $('simToggle');
  if (ctl) {
    const label = sim.finished ? `${ico('reset', 13)} 다시 보기` : sim.playing ? `${ico('pause', 13)} 일시정지` : `${ico('play', 13)} 재생`;
    if (ctl.dataset.state !== label) {
      ctl.dataset.state = label;
      ctl.innerHTML = label;
    }
  }
  const stEl = $('liveState');
  if (stEl) stEl.textContent = liveStateText(m, sim);
  const dotEl = $('liveDot');
  if (dotEl) dotEl.classList.toggle('ended', !!sim.finished);
  const tr = trackers[m.id];
  if (tr) tr.sync(sim);
  const psEl = $('periodStrip');
  let pdNow = null;
  if (psEl && m.live) {
    pdNow = periodData(m, sim);
    const sig = periodSig(pdNow);
    if (sig && psEl.dataset.sig !== sig) psEl.outerHTML = periodStripHtml(m, sim);
  }
  // 점수가 바뀐 순간: 해당 구간 칸(3Q·3S 등) + 바뀐 팀 셀에 부드러운 강조
  // (배구·야구처럼 큰 점수 대신 세트 점수·이닝 점수가 바뀌는 종목은 meta.flags 사용)
  const fHome = changedHome || !!(meta.flags && meta.flags.home);
  const fAway = changedAway || !!(meta.flags && meta.flags.away);
  if (fHome || fAway) {
    flashSyncCells(pdNow || (m.live ? periodData(m, sim) : null), { home: fHome, away: fAway });
  }
}

function syncControls(sim) {
  const ctl = $('simToggle');
  if (ctl) {
    ctl.innerHTML = sim.finished ? `${ico('reset', 13)} 다시 보기` : sim.playing ? `${ico('pause', 13)} 일시정지` : `${ico('play', 13)} 재생`;
    ctl.dataset.state = '';
  }
  document.querySelectorAll('.speed').forEach((b) => b.classList.toggle('active', Number(b.dataset.speed) === sim.speed));
  const next = $('simNext');
  if (next) next.disabled = sim.finished;
}

// -----------------------------------------------------------------------------
// 18. 시트 (바텀 모달)
// -----------------------------------------------------------------------------
let sheetCloseGuard = false;
function openSheet(type, payload = {}) {
  const wasOpen = !!ui.sheet;
  ui.sheet = { type, ...payload };
  renderSheet();
  sheetBackdrop.hidden = false;
  document.body.classList.add('sheet-open');
  document.documentElement.classList.add('sheet-open');
  // v2.6.0 — 팝업을 열면 히스토리에 한 칸 쌓아, 뒤로가기를 누르면 팝업만 닫히게 한다
  if (!wasOpen) {
    try {
      history.pushState({ ...(history.state && typeof history.state === 'object' ? history.state : {}), tlSheet: true, tlDepth: ui.navDepth }, '');
    } catch (err) {
      /* history 를 못 쓰는 환경은 그냥 닫는다 */
    }
  }
  if (type === 'nick') {
    const inp = $('nickInput');
    if (inp) {
      inp.focus();
      inp.select();
    }
  }
}
function closeSheet(opts = {}) {
  const fromPop = opts === true || !!(opts && opts.fromPop);
  const nav = !!(opts && opts.nav);
  const had = !!ui.sheet;
  ui.sheet = null;
  sheetBackdrop.hidden = true;
  sheetEl.innerHTML = '';
  document.body.classList.remove('sheet-open');
  document.documentElement.classList.remove('sheet-open');
  // v3.3.5 — popstate 로 바텀시트만 닫힌 경우(화면 전환 아님)를 popstate 핸들러가 구분할 수 있게 표시
  if (fromPop && had) ui.sheetPopClosed = true;
  if (had && !fromPop && !sheetCloseGuard) {
    const st = history.state;
    if (st && st.tlSheet) {
      if (nav) {
        try {
          const nx = { ...st };
          delete nx.tlSheet;
          history.replaceState(nx, '');
        } catch (err) {
          /* ignore */
        }
      } else {
        sheetCloseGuard = true;
        try {
          history.back();
        } catch (err) {
          sheetCloseGuard = false;
        }
      }
    }
  }
}
window.addEventListener('popstate', () => {
  sheetCloseGuard = false;
  if (ui.sheet) closeSheet({ fromPop: true });
});

// v3.0.2 — 알림함은 팬 · 활동 알림 전용 (경기 시작·득점·종료 알림은 여기에 쌓이지 않는다)
const NOTIF_TYPE_LABEL = { fanPred: '새 예상', myGrade: '내 예상 채점', newFan: '새 팬' };

function sheetHead(title, extra = '') {
  return `<div class="sheet-head"><h3 class="sheet-title" id="sheetTitle">${esc(title)}</h3><div class="sheet-head-side">${extra}<button class="icon-btn" type="button" data-act="close-sheet" aria-label="닫기" data-testid="sheet-close">${ico('close', 20)}</button></div></div>`;
}

function availableUsers(matchId) {
  const users = new Set();
  const m = MATCH_MAP[matchId];
  if (m) {
    const sim = simStore[matchId];
    if (m.status === 'live' && sim) {
      sim.feed.filter((f) => f.kind === 'fan').forEach((f) => users.add(f.user));
    }
    const seed = m.preview?.chat || m.result?.chat || [];
    seed.forEach((c) => users.add(c[0]));
  }
  state.blockedUsers.forEach((u) => users.add(u));
  return [...users];
}

function renderSheet() {
  if (!ui.sheet) return;
  const s = ui.sheet;
  let html = '';
  if (s.type === 'notif') {
    const list = fanNotifications();
    const unread = unreadCount();
    html = `${sheetHead('팬 · 활동 알림', `<button class="notif-set-link" type="button" data-act="notif-go-settings" data-testid="notif-settings-link">설정</button>`)}
      <div class="sheet-sub" data-testid="notif-sub">안 읽은 알림 ${unread}개 · 최근 ${list.length}/${FAN_NOTIF_MAX}건</div>
      ${list.length
        ? `<div class="notif-list">${list
            .map(
              (n) => `<button class="notif-item ${n.read ? '' : 'unread'}" type="button" data-act="notif-open" data-id="${n.id}" data-kind="${esc(n.kind)}" data-testid="notif-${n.id}">
              <span class="notif-dot ${n.read ? 'off' : ''}"></span>
              <span class="notif-body"><strong>${esc(n.title)}</strong>${notifBodyText(n) ? `<span>${esc(notifBodyText(n))}</span>` : ''}<em>${relTime(n.at)} · ${NOTIF_TYPE_LABEL[n.kind] || '활동'}</em></span>
            </button>`
            )
            .join('')}</div>`
        : '<div class="sheet-empty">팬 · 활동 알림이 없어요. 회원을 팬가입하거나 예상을 올리면 여기에 쌓여요.</div>'}
      <div class="sheet-actions notif-actions" data-testid="notif-actions">
        <button class="btn navy" type="button" data-act="notif-read-all" data-testid="notif-read-all">모두 읽음</button>
        <button class="btn ghost-danger" type="button" data-act="notif-clear" data-testid="notif-clear">모두 지우기</button>
      </div>`;
  } else if (s.type === 'safety') {
    const matchId = s.matchId || (ui.route.name === 'match' ? ui.route.id : '');
    const users = availableUsers(matchId);
    const active = users.filter((u) => !state.blockedUsers.includes(u));
    const blocked = state.blockedUsers.slice();
    const reported = (u) => state.reportedUsers.some((r) => r.user === u);
    html = `${sheetHead('신고 · 차단')}
      <p class="sheet-desc">응원톡은 모두가 함께 보는 공간이에요. 욕설·비방은 자동으로 가려지고, 광고·외부 링크가 포함된 메시지는 전송이 막혀요. 불쾌한 메시지를 보낸 사용자는 신고하거나 차단할 수 있어요.</p>
      <div class="safety-sub">대화에 참여한 사용자</div>
      ${active.length
        ? `<ul class="safety-list">${active
            .map(
              (u) => `<li class="safety-row"><span class="m-name">${esc(u)}</span>
                <button class="mini-btn navy" type="button" data-act="safety-report" data-user="${esc(u)}" data-testid="report-${esc(u)}" ${reported(u) ? 'disabled' : ''}>${reported(u) ? '접수됨' : '신고'}</button>
                <button class="mini-btn danger" type="button" data-act="safety-block" data-user="${esc(u)}" data-testid="block-${esc(u)}">차단</button></li>`
            )
            .join('')}</ul>`
        : '<div class="sheet-empty">대화에 표시된 사용자가 없어요.</div>'}
      <div class="safety-sub">차단한 사용자 ${blocked.length}</div>
      ${blocked.length
        ? `<ul class="safety-list" data-testid="blocked-list">${blocked
            .map(
              (u) => `<li class="safety-row"><span class="m-name">${esc(u)}</span>
                <button class="mini-btn navy" type="button" data-act="safety-unblock" data-user="${esc(u)}" data-testid="unblock-${esc(u)}">차단 해제</button></li>`
            )
            .join('')}</ul>`
        : '<div class="sheet-empty">아직 차단한 사용자가 없어요.</div>'}
      <div class="sheet-actions"><button class="btn navy" type="button" data-act="close-sheet">확인</button></div>`;
  } else if (s.type === 'avatar') {
    // v3.0.2 — 내 프로필 사진·아이콘 변경 바텀 시트
    const a = myAvatarSpec();
    const iconMeta = AVATAR_ICONS.find((x) => x.id === a.icon);
    const modeLabel = a.type === 'photo' ? '내 사진 · 160×160 JPEG' : a.type === 'icon' ? `기본 아이콘 · ${iconMeta ? iconMeta.label : ''}` : '기본 이니셜';
    const dotColor = a.type === 'icon' ? a.color : AVATAR_COLORS[0];
    html = `${sheetHead('프로필 사진·아이콘')}
      <div class="avatar-sheet-preview">
        <span class="avatar avatar-preview" data-testid="avatar-preview"${myAvatarAttrs()}>${myAvatarInner(64)}</span>
        <div class="avatar-preview-info">
          <strong>${esc(state.nickname)}</strong>
          <span data-testid="avatar-mode-label">${esc(modeLabel)}</span>
        </div>
      </div>

      <div class="avatar-sec-head"><h3>사진 올리기</h3><span>160×160 · JPEG · 30KB 이하</span></div>
      <label class="btn navy avatar-upload-btn">${ico('plus', 15)}<span>사진 올리기</span>
        <input class="avatar-file-input" type="file" accept="image/*" data-testid="avatar-file" aria-label="프로필 사진 올리기">
      </label>
      <p class="avatar-note">고른 사진은 정사각형 가운데로 잘라서 이 기기에만 저장해요.</p>

      <div class="avatar-sec-head"><h3>기본 아이콘</h3><span>10종 · 누르면 바로 적용</span></div>
      <div class="avatar-icon-grid" role="group" aria-label="기본 아이콘 선택" data-testid="avatar-icon-grid">
        ${AVATAR_ICONS.map((x) => `<button class="avatar-icon-opt ${a.type === 'icon' && a.icon === x.id ? 'active' : ''}" type="button" data-act="avatar-icon" data-icon="${x.id}" aria-pressed="${a.type === 'icon' && a.icon === x.id}" aria-label="${esc(x.label)} 아이콘" data-testid="avatar-icon-${x.id}"><span class="avatar-icon-dot" style="background:${esc(dotColor)}">${ico(x.id, 18)}</span></button>`).join('')}
      </div>

      <div class="avatar-sec-head"><h3>배경 컬러</h3><span>${AVATAR_COLORS.length}색</span></div>
      <div class="avatar-color-row" role="group" aria-label="아이콘 배경 컬러" data-testid="avatar-color-row">
        ${AVATAR_COLORS.map((c) => `<button class="avatar-color ${a.type === 'icon' && a.color === c ? 'active' : ''}" type="button" data-act="avatar-color" data-color="${c}" aria-pressed="${a.type === 'icon' && a.color === c}" aria-label="배경색 ${c}" data-testid="avatar-color-${c.slice(1)}" style="background:${c}">${a.type === 'icon' && a.color === c ? ico('check', 14) : ''}</button>`).join('')}
      </div>

      <div class="sheet-actions avatar-actions">
        <button class="btn" type="button" data-act="avatar-reset" data-testid="avatar-reset">기본 이니셜로 되돌리기</button>
        <button class="btn navy" type="button" data-act="close-sheet" data-testid="avatar-close">닫기</button>
      </div>`;
  } else if (s.type === 'nick') {
    html = `${sheetHead('닉네임 변경')}
      <p class="sheet-desc">MY 화면에 표시될 이름이에요. 최대 12자까지 쓸 수 있어요.</p>
      <div class="nick-avatar-row">
        <span class="avatar big" data-testid="nick-avatar-preview"${myAvatarAttrs()}>${myAvatarInner(48)}</span>
        <button class="btn" type="button" data-act="open-avatar" data-testid="nick-open-avatar">프로필 사진·아이콘 변경</button>
      </div>
      <input class="sheet-input" id="nickInput" type="text" maxlength="12" value="${esc(state.nickname)}" aria-label="닉네임 입력" autocomplete="off" data-testid="nick-input">
      <div class="sheet-actions">
        <button class="btn" type="button" data-act="close-sheet">취소</button>
        <button class="btn navy" type="button" data-act="nick-save" data-testid="nick-save">저장</button>
      </div>`;
  } else if (s.type === 'notice') {
    html = `${sheetHead('공지사항')}
      <div class="notice-list">${NOTICES.map(
        (n) => `<article class="notice-item">
          <div class="notice-top"><span class="notice-tag">${esc(n.tag)}</span><span class="notice-date">${esc(n.date)}</span></div>
          <h4>${esc(n.title)}</h4>
          ${n.body.map((p) => `<p>${esc(p)}</p>`).join('')}
        </article>`
      ).join('')}</div>
      <div class="sheet-actions"><button class="btn navy" type="button" data-act="close-sheet">확인</button></div>`;
  } else if (s.type === 'terms' || s.type === 'privacy') {
    const title = s.type === 'terms' ? '이용약관' : '개인정보처리방침';
    const doc = s.type === 'terms' ? POLICY_TERMS : POLICY_PRIVACY;
    html = `${sheetHead(title)}
      <div class="policy-list">${doc.map((sec) => `<section class="policy-sec"><h4>${esc(sec.heading)}</h4><p>${esc(sec.body)}</p></section>`).join('')}</div>
      <div class="sheet-actions"><button class="btn navy" type="button" data-act="close-sheet">확인</button></div>`;
  } else if (s.type === 'delete') {
    const reasons = ['사용하지 않음', '원하는 정보가 없음', '앱 오류·불편', '기타'];
    html = `${sheetHead('계정 삭제 요청')}
      <p class="sheet-desc">계정을 삭제하면 이 기기에 저장된 프로필(<b>${esc(state.nickname)}</b>), 관심팀, 차단 목록, 알림 설정이 모두 삭제됩니다. 이 작업은 되돌릴 수 없어요.</p>
      <div class="safety-sub">삭제 사유를 선택해 주세요</div>
      <div class="chips">${reasons
        .map((r) => `<button class="chip ${ui.deleteReason === r ? 'active' : ''}" type="button" data-act="delete-reason" data-reason="${esc(r)}" data-testid="delete-reason-${esc(r)}" aria-pressed="${ui.deleteReason === r}">${esc(r)}</button>`)
        .join('')}</div>
      <div class="sheet-actions">
        <button class="btn" type="button" data-act="close-sheet">취소</button>
        <button class="btn danger" type="button" data-act="delete-confirm" data-testid="delete-confirm">계정 삭제하기</button>
      </div>`;
  } else if (s.type === 'reset') {
    html = `${sheetHead('앱 데이터 초기화')}
      <p class="sheet-desc">닉네임, 관심팀, 알림, 차단 목록, 저장된 설정을 모두 처음 상태로 되돌려요. 이 기기에 저장된 데이터만 삭제됩니다.</p>
      <div class="sheet-actions">
        <button class="btn" type="button" data-act="close-sheet">취소</button>
        <button class="btn danger" type="button" data-act="reset-confirm" data-testid="reset-confirm">초기화하기</button>
      </div>`;
  } else if (s.type === 'install-guide') {
    html = `${sheetHead('앱 설치 방법')}
      <p class="sheet-desc">브라우저 메뉴에서 홈 화면에 추가하면 휴대폰이나 PC 바탕화면에서 앱처럼 바로 열려요.</p>
      <ul class="guide-list">
        <li><strong>Android · Chrome</strong><span>오른쪽 위 메뉴(⋮) → "홈 화면에 추가" → 설치를 누르세요.</span></li>
        <li><strong>iPhone · Safari</strong><span>하단 공유 버튼 → "홈 화면에 추가" → 추가를 누르세요.</span></li>
        <li><strong>PC · Chrome · Edge</strong><span>주소창 오른쪽 설치 아이콘을 누르거나 메뉴 → "앱으로 설치"를 선택하세요.</span></li>
      </ul>
      <div class="sheet-actions">
        <button class="btn navy" type="button" data-act="pwa-install" data-testid="guide-install">지금 설치</button>
        <button class="btn" type="button" data-act="close-sheet">닫기</button>
      </div>`;
  } else if (s.type === 'koreans') {
    const flt = ['all', 'football', 'baseball', 'basketball'].includes(state.ui.koreanFilter) ? state.ui.koreanFilter : 'all';
    const all = koreanPlayerList();
    const shown = all.filter((k) => flt === 'all' || k.sport === flt);
    const fItem = (id, label, n) => `<button class="chip ${flt === id ? 'active' : ''}" type="button" data-act="korean-filter" data-value="${id}" aria-pressed="${flt === id}" data-testid="korean-filter-${id}">${esc(label)} <b class="chip-count">${n}</b></button>`;
    const items = shown
      .map((k) => (k.matchId
        ? `<button class="kr-sheet-item" type="button" data-act="kr-open" data-match="${k.matchId}" data-testid="korean-sheet-${esc(k.name)}">
          <span class="fd-kr-avatar">${esc(String(k.name).charAt(0))}</span>
          <span class="fd-kr-body"><strong>${esc(k.name)} <em>${esc(k.note)}</em></strong><span>${esc(k.line)}</span></span>
          ${ico('chevron', 16)}
        </button>`
        : `<button class="kr-sheet-item" type="button" data-act="korean-player" data-name="${esc(k.name)}" data-testid="korean-sheet-${esc(k.name)}">
          <span class="fd-kr-avatar">${esc(String(k.name).charAt(0))}</span>
          <span class="fd-kr-body"><strong>${esc(k.name)} <em>${esc(k.note)}</em></strong><span>${esc(k.line)}</span></span>
          ${ico('chevron', 16)}
        </button>`))
      .join('');
    html = `${sheetHead('코리안리거')}
      <div class="sheet-sub">해외 리그에서 뛰는 한국인 선수 ${all.length}명 · 예정 경기 ${all.filter((k) => k.matchId).length}경기</div>
      <div class="chips" data-testid="korean-filters">${fItem('all', '전체', all.length)}${fItem('football', '축구', all.filter((k) => k.sport === 'football').length)}${fItem('baseball', '야구', all.filter((k) => k.sport === 'baseball').length)}${fItem('basketball', '농구', all.filter((k) => k.sport === 'basketball').length)}</div>
      <div class="kr-sheet-list" data-testid="korean-list" data-total="${all.length}">${items || '<div class="sheet-empty">이 종목의 코리안리거가 없어요.</div>'}</div>
      <div class="sheet-actions"><button class="btn" type="button" data-act="close-sheet">닫기</button></div>`;
  } else if (s.type === 'player') {
    const teamId = s.teamId || '';
    const t = TEAMS[teamId] || null;
    const roster = ROSTERS[teamId] || [];
    const me = roster.find((p) => p.name === s.name) || null;
    const m = teamId ? teamNextMatch(teamId) : null;
    const note = s.note || '';
    html = `${sheetHead('선수 정보')}
      <div class="player-sheet-top" data-testid="player-sheet">
        <span class="team-sheet-emblem">${t ? emblem(t.id, 56) : `<span class="sr-league">${ico('user', 26)}</span>`}</span>
        <div class="player-sheet-meta">
          <strong data-testid="player-sheet-name">${esc(s.name)}</strong>
          <span>${esc(t ? t.name : (s.teamName || '소속팀 미등록'))}${me && me.pos ? ` · ${esc(me.pos)}` : ''}${t ? ` · ${esc(SPORT_NAME[t.sport])}` : ''}</span>
          ${note ? `<em>${esc(note)}</em>` : ''}
        </div>
      </div>
      ${t ? `<p class="sheet-desc">${esc(t.name)} 소속 · ${esc(LEAGUE_NAME[t.leagueId] || '')}</p>` : '<p class="sheet-desc">지금 데모 데이터에 이 선수의 소속팀 경기가 없어요. 12/30 업데이트 때 자세한 프로필이 표시됩니다.</p>'}
      ${m ? `<div class="safety-sub">다음 경기</div>
        <a class="team-match-link" href="#/match/${m.id}" data-testid="player-sheet-match">
          <span class="team-match-line"><strong>${esc(TEAMS[m.homeId].short)} vs ${esc(TEAMS[m.awayId].short)}</strong><span>${esc(m.leagueName)} · ${esc(fmtKickoff(m.kickoff))}</span></span>
          ${ico('chevron', 16)}
        </a>` : ''}
      <div class="sheet-actions">
        ${t ? `<button class="btn navy" type="button" data-act="open-team-sheet" data-team="${t.id}" data-testid="player-sheet-team">팀 정보 보기</button>` : ''}
        <button class="btn" type="button" data-act="close-sheet">닫기</button>
      </div>`;
  } else if (s.type === 'news') {
    const n = NEWS.find((x) => x.id === s.id);
    if (!n) {
      closeSheet();
      return;
    }
    const lines = newsSummaryLines(n);
    const srcName = n.source || '언론사';
    const when = n.publishedAt ? fmtFullDateTime(n.publishedAt) : newsTime(n);
    // v2.8.2 — 출처·시간 중복 제거: 배지 한 줄(종목 · 출처 · 발행일시)만 남긴다
    html = `${sheetHead(n.live ? '뉴스' : '뉴스 요약')}
      <div class="sheet-news-meta"><span class="news-sport">${esc(sportLabel(n.sport))}</span><span class="sheet-source" data-testid="news-sheet-source">출처: ${esc(srcName)}${when ? ` · ${esc(when)}` : ''}</span></div>
      <h4 class="sheet-news-title">${esc(n.title)}</h4>
      ${lines.length ? `<ul class="news-summary">${lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}
      <a class="btn navy wide" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer" data-testid="news-original-link">${esc(srcName)} 원문 기사 보기 ${ico('external', 15)}</a>`;
  } else if (s.type === 'highlight') {
    const h = HIGHLIGHTS.find((x) => x.id === s.id);
    if (!h) {
      closeSheet();
      return;
    }
    if (h.live) {
      const ytId = youtubeIdOf(h.url);
      html = `${sheetHead('하이라이트')}
        ${ytId
          ? `<div class="hl-player" data-testid="hl-player"><iframe src="https://www.youtube-nocookie.com/embed/${esc(ytId)}?playsinline=1&rel=0" title="${esc(h.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin" data-testid="hl-player-iframe"></iframe></div>`
          : `<div class="hl-thumb hl-${esc(h.sport)} hl-sheet-thumb">${courtArt(h.sport)}${h.thumb ? `<img class="hl-thumb-img" src="${esc(h.thumb)}" alt="" referrerpolicy="no-referrer">` : ''}<span class="hl-badge">하이라이트</span><span class="hl-play">${ico('play', 22)}</span></div>`}
        <div class="sheet-source" data-testid="highlight-sheet-source">${esc(h.channel)}${h.publishedAt ? ` · ${esc(fmtFullDateTime(h.publishedAt))}` : ''}</div>
        <h4 class="sheet-news-title">${esc(h.title)}</h4>
        <p class="sheet-desc">${esc(newsTime(h))} 공개 · YouTube</p>
        <a class="btn navy wide" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer" data-testid="highlight-official-link">${esc(h.channel)} 공식 YouTube 보기 ${ico('external', 15)}</a>`;
    } else {
      html = `${sheetHead('하이라이트')}
        <div class="hl-thumb hl-${h.sport} hl-sheet-thumb">${courtArt(h.sport)}<span class="hl-badge">하이라이트</span><span class="hl-dur">${esc(h.duration)}</span><span class="hl-play">${ico('play', 22)}</span></div>
        <div class="sheet-source" data-testid="highlight-sheet-source">${esc(h.channel)} · ${esc(fmtDate(h.date))}</div>
        <h4 class="sheet-news-title">${esc(h.title)}</h4>
        <p class="sheet-desc">${esc(h.leagueName)} · ${esc(h.channel)} · ${esc(fmtDate(h.date))}</p>
        <a class="btn navy wide" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer" data-testid="highlight-official-link">${esc(h.channel)} 공식 YouTube 보기 ${ico('external', 15)}</a>`;
    }
  } else if (s.type === 'team') {
    const t = TEAMS[s.id];
    if (!t) {
      closeSheet();
      return;
    }
    // v2.8.2 — 부제는 '종목 · 리그' 한 번씩만(MLB · 야구 · MLB 같은 중복 제거) · 순위·전적은 아래 요약 카드로
    const sum = teamStandingSummary(t);
    const subParts = [SPORT_NAME[t.sport], LEAGUE_NAME[t.leagueId]].filter(Boolean);
    const teamSub = [...new Set(subParts)].join(' · ');
    const ms = (TEAM_MATCHES[t.id] || []).slice().sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));
    const liveMs = ms.filter((m) => effectiveStatus(m) === 'live');
    const upMs = ms.filter((m) => effectiveStatus(m) === 'upcoming');
    const finMs = ms.filter((m) => effectiveStatus(m) === 'finished').reverse();
    const showMs = [...liveMs, ...upMs, ...finMs].slice(0, 4);
    const matchLinks = showMs
      .map((m) => {
        const st = effectiveStatus(m);
        const other = m.homeId === t.id ? m.awayId : m.homeId;
        // v3.3.51 — 고정 4열 그리드(날짜/상태 | 상대팀 | 홈·원정 | 점수): `홈 · vs 팀명` 인라인을 분리
        const label = st === 'live' ? 'LIVE' : st === 'upcoming' ? fmtKickoff(m.kickoff) : '종료';
        const scoreTxt = st === 'finished' && m.result ? `${m.result.score.home} : ${m.result.score.away}` : '-';
        return `<a class="team-match-link" href="#/match/${m.id}" data-testid="team-sheet-match-${m.id}">
          <span class="tm-grid"><span class="tm-when">${esc(label)}</span><span class="tm-team"><strong>vs ${esc(TEAMS[other].short)}</strong><em>${esc(m.leagueName)}</em></span><span class="tm-side">${m.homeId === t.id ? '홈' : '원정'}</span><span class="tm-score${st === 'finished' ? '' : ' is-empty'}">${esc(scoreTxt)}</span></span>
          ${ico('chevron', 16)}
        </a>`;
      })
      .join('');
    const fav = state.favoriteTeamId === t.id;
    const formChips = sum && sum.form.length
      ? sum.form.map((r) => `<i class="fb ${r}">${r === 'w' ? '승' : r === 'd' ? '무' : '패'}</i>`).join('')
      : '';
    const formLine = sum && sum.form.length
      ? `<div class="ts-form" data-testid="team-sheet-form"><span class="ts-form-label">최근 ${sum.form.length}경기</span>${formChips}<em>${sum.wins}승${sum.draws ? ` ${sum.draws}무` : ''} ${sum.loses}패</em></div>`
      : `<div class="ts-form" data-testid="team-sheet-form"><span class="ts-form-label">최근 폼</span><em>기록된 최근 경기 없음</em></div>`;
    const standBlock = sum
      ? `<div class="team-stand" data-testid="team-sheet-stand" data-rank="${sum.rank}" data-zone-tone="${sum.zone ? sum.zone.tone : ''}">
        <div class="ts-top"><span class="ts-rank"><b data-testid="team-sheet-rank">${sum.rank}</b>위</span><span class="ts-total">/ ${sum.total}팀</span>${sum.zone ? `<span class="ts-zone" data-zone="${sum.zone.tone}">${esc(sum.zone.label)}</span>` : ''}</div>
        <div class="ts-stats" data-testid="team-sheet-stats">${sum.stats.map((st) => `<span><b>${esc(String(st.value))}</b>${esc(st.label)}</span>`).join('')}</div>
        ${formLine}
      </div>`
      : '';
    html = `${sheetHead('팀 정보')}
      <div class="team-sheet-top" data-testid="team-sheet">
        <span class="team-sheet-emblem">${emblem(t.id, 60)}</span>
        <div class="team-sheet-meta"><strong data-testid="team-sheet-name">${esc(t.name)}</strong><span data-testid="team-sheet-sub">${esc(teamSub)}</span>${t.en ? `<em>${esc(t.en)}${t.abbr ? ` (${esc(t.abbr)})` : ''}</em>` : ''}</div>
      </div>
      ${standBlock}
      ${showMs.length
        ? `<div class="safety-sub">${liveMs.length ? '지금·다음 경기' : '경기 일정'}</div><div class="team-match-list" data-testid="team-sheet-matches">${matchLinks}</div>`
        : '<p class="sheet-desc">이 팀의 예정된 경기가 아직 없어요. 일정에서 다른 경기를 확인하거나 관심팀으로 설정할 수 있어요.</p>'}
      <div class="sheet-actions">
        <button class="btn navy wide" type="button" data-act="team-set-fav" data-team="${t.id}" data-testid="team-sheet-fav" ${fav ? 'disabled' : ''}>${fav ? '관심팀 ✓' : '관심팀으로 설정'}</button>
      </div>`;
  } else if (s.type === 'support') {
    html = `${sheetHead('문의하기')}
      <p class="sheet-desc">오류 제보, 기능 제안, 계정 문의는 아래 메일로 보내 주세요. 영업일 기준 1~2일 안에 답장드려요.</p>
      <div class="support-mail" data-testid="support-mail">teamlook.sports@gmail.com</div>
      <a class="btn navy wide" href="mailto:teamlook.sports@gmail.com?subject=${encodeURIComponent('[TEAMLOOK SPORTS] 문의')}" data-testid="support-mailto">메일로 문의하기 ${ico('external', 15)}</a>
      <div class="safety-sub">자주 묻는 질문</div>
      <ul class="guide-list">
        <li><strong>알림이 안 와요</strong><span>MY → 알림 설정에서 원하는 항목을 켜고, 브라우저 알림 권한을 허용해 주세요.</span></li>
        <li><strong>저장된 데이터를 지우고 싶어요</strong><span>MY → 고객지원 & 정책 → 앱 데이터 초기화를 눌러 주세요.</span></li>
      </ul>
      <div class="sheet-actions"><button class="btn" type="button" data-act="close-sheet">닫기</button></div>`;
  } else if (s.type === 'hotrooms') {
    const rooms = hotRooms();
    const items = rooms
      .map(({ m, users }, i) => `<button class="kr-sheet-item" type="button" data-act="kr-open" data-match="${m.id}" data-testid="hotroom-sheet-${i + 1}">
        <span class="fd-hot-rank">${i + 1}</span>
        <span class="fd-kr-body"><strong>${esc(TEAMS[m.homeId].short)} vs ${esc(TEAMS[m.awayId].short)}</strong><span>${esc(m.leagueName)} · ${users}명 응원 중 · ${esc(SPORT_NAME[m.sport])}</span></span>
        ${ico('chevron', 16)}
      </button>`)
      .join('');
    html = `${sheetHead('응원방 순위')}
      <div class="sheet-sub">순위 기준 · 응원톡 참여 수가 많은 순 (LIVE 경기방만 집계)</div>
      <div class="kr-sheet-list" data-testid="hotrooms-list">${items || '<div class="sheet-empty">지금 진행 중인 응원방이 없어요.</div>'}</div>
      <p class="sheet-desc">응원방 참여 수는 데모 시뮬레이션 기준이며, 12/30 실시간 응원톡 연결 후 실제 접속·메시지 수로 바뀝니다.</p>
      <div class="sheet-actions"><button class="btn" type="button" data-act="close-sheet">닫기</button></div>`;
  } else if (s.type === 'hero-interest') {
    // v2.8.3 — 히어로 '관심' 배지가 관심팀 때문에 뜬 경우: 해제가 아니라 MY 관심팀 변경으로 안내
    const m = MATCH_MAP[s.matchId];
    const team = TEAMS[state.favoriteTeamId];
    const matchLabel = m ? `${TEAMS[m.homeId].short} vs ${TEAMS[m.awayId].short}` : '';
    html = `${sheetHead('관심 표시 안내')}
      <p class="sheet-desc" data-testid="hero-interest-desc"><strong>${esc(team ? team.name : '관심팀')}</strong> 관심팀 경기${matchLabel ? `(${esc(matchLabel)})` : ''}라 홈 히어로 카드 앞쪽에 표시하고 있어요.</p>
      <p class="sheet-desc">알림 종을 눌러 직접 추가한 관심 경기가 아니라서 이 카드만 따로 해제할 수는 없어요. MY에서 관심팀을 바꾸면 홈 카드 맨 앞자리에서 빠집니다.</p>
      <div class="sheet-actions">
        <button class="btn navy" type="button" data-act="hero-interest-go-my" data-testid="hero-interest-go-my">MY에서 관심팀 바꾸기</button>
        <button class="btn" type="button" data-act="close-sheet">닫기</button>
      </div>`;
  } else if (s.type === 'subs') {
    const ids = state.subscribedMatches.filter((id) => MATCH_MAP[id]);
    const items = ids
      .map((id) => {
        const m = MATCH_MAP[id];
        const st = effectiveStatus(m);
        const label = st === 'live' ? 'LIVE' : st === 'upcoming' ? fmtKickoff(m.kickoff) : '종료';
        return `<button class="kr-sheet-item" type="button" data-act="kr-open" data-match="${m.id}" data-testid="subs-item-${m.id}">
          <span class="sr-icon">${emblem(m.homeId, 26)}</span>
          <span class="fd-kr-body"><strong>${esc(TEAMS[m.homeId].short)} vs ${esc(TEAMS[m.awayId].short)}</strong><span>${esc(m.leagueName)} · ${esc(label)} · ${esc(m.venue)}</span></span>
          ${ico('chevron', 16)}
        </button>`;
      })
      .join('');
    html = `${sheetHead('관심 경기')}
      <div class="sheet-sub">알림 종을 켠 경기 ${ids.length}개</div>
      <div class="kr-sheet-list" data-testid="subs-list">${items || '<div class="sheet-empty">관심 경기를 켜면 여기에 모여요. 일정에서 경기 알림 종을 눌러 보세요.</div>'}</div>
      <div class="sheet-actions"><button class="btn" type="button" data-act="close-sheet">닫기</button></div>`;
  } else if (s.type === 'feed-league') {
    // v2.9.0 — 홈 압축 피드 '리그선택' 바텀 시트
    html = feedLeagueSheetHtml();
  } else if (s.type === 'vote') {
    // v2.9.0 — 홈 압축 피드 응원 투표 시트
    html = feedVoteSheetHtml(s.matchId);
  } else if (s.type === 'report') {
    // v3.0.0 — 신고 사유 시트 (응원톡 메시지 · 승부 예상 카드)
    html = reportSheetHtml(s);
  } else if (s.type === 'share') {
    // v3.0.0 — 승부 예상 Canvas PNG 공유 카드 미리보기/저장
    html = shareSheetHtml(s);
  } else if (s.type === 'ranking-info') {
    html = rankingInfoSheetHtml();
  } else if (s.type === 'my-predicts') {
    html = myPredictsSheetHtml();
  } else if (s.type === 'my-fans') {
    html = myFansSheetHtml();
  }
  sheetEl.innerHTML = `<div class="sheet-grip" aria-hidden="true"><span></span></div>${html}`;
}

// -----------------------------------------------------------------------------
// 19. 액션 (data-act) — 모든 버튼이 여기서 실제 상태를 바꾼다
// -----------------------------------------------------------------------------
// 19-b. v3.0.0 — 승부 예상 · AI 분석 · 팬 100 랭킹 · 팬클럽 TOP 100 · MY 활동 허브
// -----------------------------------------------------------------------------
const V3_CALLS = { analysisGenerate: 0 };
let V3_FANS_CACHE = null;
let V3_CLUBS_CACHE = null;
const REPORT_REASONS = ['광고·스팸', '욕설·비방', '허위 정보', '도배', '기타'];

function dateKeyOf(d = new Date()) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
}
// v3.2.1 — 출석 데모 시드 제거: 처음에는 출석 0일에서 시작한다 (직접 체크한 기록만 localStorage 에 저장)
function defaultAttendanceDays() {
  return [];
}
function normalizeV3State(d3, p3) {
  const p = p3 && typeof p3 === 'object' ? p3 : {};
  const base = d3 || {};
  return {
    ...base,
    ...p,
    predicts: p.predicts && typeof p.predicts === 'object' && !Array.isArray(p.predicts) ? p.predicts : {},
    following: Array.isArray(p.following) ? p.following.filter((x) => typeof x === 'string') : [],
    fanOf: Array.isArray(p.fanOf) ? p.fanOf.filter((x) => typeof x === 'string') : [],
    cheerPicks: p.cheerPicks && typeof p.cheerPicks === 'object' && !Array.isArray(p.cheerPicks) ? p.cheerPicks : {},
    attendance: Array.isArray(p.attendance) ? p.attendance.filter((x) => typeof x === 'string') : (base.attendance || []).slice(),
    reports: Array.isArray(p.reports) ? p.reports : [],
    fanClubJoined: Array.isArray(p.fanClubJoined) ? p.fanClubJoined.filter((x) => typeof x === 'string') : [],
    fanClubCheers: p.fanClubCheers && typeof p.fanClubCheers === 'object' && !Array.isArray(p.fanClubCheers) ? p.fanClubCheers : {},
    analysis: p.analysis && typeof p.analysis === 'object' && !Array.isArray(p.analysis) ? p.analysis : {},
    // v3.0.2 — 팬 · 활동 알림 항목별 ON/OFF(localStorage 영속) · 중복 알림 방지 키
    fanNotifPrefs: normalizeFanNotifPrefs(p.fanNotifPrefs || base.fanNotifPrefs),
    fanNotifSeen: Array.isArray(p.fanNotifSeen) ? p.fanNotifSeen.filter((x) => typeof x === 'string').slice(0, 100) : [],
    // v3.0.2 — 내 프로필 사진·아이콘
    myAvatar: normalizeMyAvatar(p.myAvatar || base.myAvatar),
  };
}
function v3Fans() {
  if (!V3_FANS_CACHE) V3_FANS_CACHE = buildFans(MATCHES);
  return V3_FANS_CACHE;
}
function v3Clubs() {
  if (!V3_CLUBS_CACHE) V3_CLUBS_CACHE = buildClubs(MATCHES);
  return V3_CLUBS_CACHE;
}
function chipLabelOf(chip) {
  const c = LEAGUE_CHIPS.find((x) => x.id === chip);
  return c ? c.label : '스포츠';
}
function fanViewFans(fan) {
  let n = fan.fans || 0;
  if ((state.v3.fanOf || []).includes(fan.id)) n += 1;
  if ((state.v3.following || []).includes(fan.id)) n += 1;
  return n;
}
function curMatchId() {
  return ui.route && ui.route.name === 'match' ? ui.route.id : '';
}
function curMatch() {
  const id = curMatchId();
  return id ? MATCH_MAP[id] || null : null;
}

// ── 내 활동 통계 (팬 · 적중률 · 연속 출석 · 이번 주 +N) ──────────────────────
function myChatTotalCount() {
  return Object.values(state.myChats || {}).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
}
function myFanCount() {
  const att = (state.v3.attendance || []).length;
  const preds = Object.keys(state.v3.predicts || {}).length;
  return att * 2 + preds * 4 + myChatTotalCount();
}
function finishedScoreOf(m) {
  if (!m) return null;
  if (m.result && m.result.score && m.result.score.home != null) return { home: m.result.score.home, away: m.result.score.away };
  const sim = simStore[m.id];
  if (sim && sim.finished) return { home: sim.score.home, away: sim.score.away };
  return null;
}
function myPredictionOf(matchId) {
  return (state.v3.predicts || {})[matchId] || null;
}
function myGradedList() {
  const out = [];
  for (const [mid, p] of Object.entries(state.v3.predicts || {})) {
    const m = MATCH_MAP[mid];
    if (!m) continue;
    const st = effectiveStatus(m);
    let grade = null;
    if (st === 'finished') {
      const sc = finishedScoreOf(m);
      if (sc) grade = gradePick(m.sport, p.pick, sc.home, sc.away);
    }
    out.push({ matchId: mid, m, p, status: st, grade, score: st === 'finished' ? finishedScoreOf(m) : null });
  }
  out.sort((x, y) => (y.p.updatedAt || y.p.at || 0) - (x.p.updatedAt || x.p.at || 0));
  return out;
}
function myHitStats() {
  const graded = myGradedList().filter((x) => x.grade === 'hit' || x.grade === 'miss');
  const hits = graded.filter((x) => x.grade === 'hit').length;
  const hitRate = graded.length ? Math.round((hits / graded.length) * 100) : null;
  const byTime = graded.slice().sort((a, b) => new Date(b.m.kickoff) - new Date(a.m.kickoff));
  let streak = 0;
  for (const g of byTime) {
    if (g.grade === 'hit') streak += 1;
    else break;
  }
  return { graded: graded.length, hits, hitRate, streak };
}
function weekDaysOf(now = new Date()) {
  const mondayOffset = (now.getDay() + 6) % 7; // 월=0 … 일=6
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
  const out = [];
  for (let i = 0; i < 7; i++) out.push(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
  return out;
}
function attendStreak() {
  const set = new Set(state.v3.attendance || []);
  const now = new Date();
  let cur = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!set.has(dateKeyOf(cur))) cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() - 1);
  let n = 0;
  while (set.has(dateKeyOf(cur)) && n < 400) {
    n += 1;
    cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() - 1);
  }
  return n;
}
function attendedTodayKey() {
  return dateKeyOf(new Date());
}
function weeklyPlus() {
  const set = new Set(state.v3.attendance || []);
  const attWeek = weekDaysOf().map(dateKeyOf).filter((k) => set.has(k)).length;
  const preds = Object.keys(state.v3.predicts || {}).length;
  const cheering = Object.values(state.v3.cheerPicks || {}).filter(Boolean).length + Object.values(state.v3.fanClubCheers || {}).filter(Boolean).length;
  return attWeek + preds * 2 + myChatTotalCount() + cheering;
}
function myBadges() {
  const hs = myHitStats();
  const preds = Object.keys(state.v3.predicts || {}).length;
  const fav = TEAMS[state.favoriteTeamId];
  return [
    { id: 'streak7', label: '7일 연속', icon: '🔥', active: attendStreak() >= 7, desc: '출석 체크 7일 연속' },
    { id: 'win3', label: '3연승', icon: '🏆', active: hs.streak >= 3, desc: '승부 예상 3연속 적중' },
    { id: 'kleague', label: 'K리그 팬', icon: '⚽', active: !!(fav && fav.leagueId === 'kleague1'), desc: '관심팀이 K리그1 구단' },
    { id: 'firstPred', label: '첫 예상', icon: '📝', active: preds >= 1, desc: '승부 예상 1번 등록' },
  ];
}
function myTitleText() {
  const on = myBadges().filter((b) => b.active);
  return on.length ? `${on[on.length - 1].label} 칭호` : '아직 칭호 없음';
}

// ── v3.0.2 — 내 프로필 사진 · 아이콘 (MY 네임카드 · 응원톡 내 글 · 승부 예상 내 카드 · 랭킹 내 순위 바) ──
function normalizeMyAvatar(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const color = AVATAR_COLORS.includes(r.color) ? r.color : AVATAR_COLORS[0];
  const icon = AVATAR_ICONS.some((x) => x.id === r.icon) ? r.icon : '';
  const photo = typeof r.photo === 'string' && r.photo.startsWith('data:image/') ? r.photo : '';
  let type = ['initial', 'icon', 'photo'].includes(r.type) ? r.type : 'initial';
  if (type === 'photo' && !photo) type = 'initial';
  if (type === 'icon' && !icon) type = 'initial';
  return { type, photo: type === 'photo' ? photo : '', icon: type === 'icon' ? icon : '', color };
}
function myAvatarSpec() {
  return normalizeMyAvatar(state.v3 && state.v3.myAvatar);
}
function myInitial() {
  return String(state.nickname || '?').trim().charAt(0) || '?';
}
// 색 배경 + 흰색 아이콘·사진이 필요한 세 자리(네임카드·내 글·내 예상·랭킹 바)는 공통으로 이 알갱이를 쓴다
function myAvatarInner(size = 32) {
  const a = myAvatarSpec();
  if (a.type === 'photo' && a.photo) return `<img class="avatar-img" src="${esc(a.photo)}" alt="내 프로필 사진">`;
  if (a.type === 'icon' && a.icon) return ico(a.icon, Math.max(12, Math.round(size * 0.56)), 'avatar-ico');
  return esc(myInitial());
}
function myAvatarAttrs() {
  const a = myAvatarSpec();
  if (a.type === 'icon' && a.icon) return ` style="background:${esc(a.color)};color:#fff;" data-avatar="icon" data-icon="${esc(a.icon)}"`;
  if (a.type === 'photo' && a.photo) return ' data-avatar="photo"';
  return ' data-avatar="initial"';
}
function setMyAvatar(patch) {
  const cur = myAvatarSpec();
  state.v3.myAvatar = normalizeMyAvatar({ ...cur, ...patch });
  saveState();
  if (ui.sheet && ui.sheet.type === 'avatar') renderSheet();
  render();
  return state.v3.myAvatar;
}
// 올린 사진을 160×160 정사각 가운데 크롭 + JPEG 압축(dataURL ≤ 30KB 수준)해서 localStorage 데이터URL로 저장
function handleAvatarFile(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  if (!/^image\//.test(file.type || '')) {
    toast('사진 파일(jpg·png·webp)만 올릴 수 있어요');
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    toast('20MB 이하 사진만 올릴 수 있어요');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 160;
        const cv = document.createElement('canvas');
        cv.width = size;
        cv.height = size;
        const g = cv.getContext('2d');
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const side = Math.min(w, h);
        const sx = Math.max(0, (w - side) / 2);
        const sy = Math.max(0, (h - side) / 2);
        g.fillStyle = '#10213A';
        g.fillRect(0, 0, size, size);
        g.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        let url = cv.toDataURL('image/jpeg', 0.82);
        const ladder = [0.72, 0.62, 0.52, 0.44, 0.36, 0.28];
        for (let i = 0; i < ladder.length && url.length > AVATAR_PHOTO_MAX; i++) url = cv.toDataURL('image/jpeg', ladder[i]);
        state.v3.myAvatar = normalizeMyAvatar({ type: 'photo', photo: url, icon: '', color: AVATAR_COLORS[0] });
        saveState();
        if (shell) shell.dataset.avatarBytes = String(url.length);
        if (ui.sheet && ui.sheet.type === 'avatar') renderSheet();
        render();
        toast('프로필 사진을 등록했어요 · 이 기기에만 저장돼요');
      } catch (err) {
        toast('사진을 처리하지 못했어요 · 다른 사진으로 다시 시도해 주세요');
      }
    };
    img.onerror = () => toast('사진을 읽지 못했어요 · 다른 사진으로 다시 시도해 주세요');
    img.src = String(reader.result || '');
  };
  reader.onerror = () => toast('사진을 읽지 못했어요 · 다른 사진으로 다시 시도해 주세요');
  reader.readAsDataURL(file);
}

// ── 랭킹 데이터 ────────────────────────────────────────────────────────────
function hitRateLabel(m) {
  return m && typeof m.hitRate === 'number' ? `${m.hitRate}%` : '집계 전';
}
function hitRateVal(m) {
  return m && typeof m.hitRate === 'number' ? m.hitRate : -1;
}
// v3.2.1 — 시드 회원 0명. 이 기기(localStorage)에 승부 예상을 남긴 본인을 랭킹 회원 1명으로 집계한다.
function myMemberEntry() {
  const preds = Object.keys(state.v3.predicts || {});
  if (!preds.length) return null;
  const hs = myHitStats();
  const fav = TEAMS[state.favoriteTeamId] || null;
  const leagueId = fav ? fav.leagueId : '';
  const chip = chipLeague(leagueId);
  const name = String(state.nickname || '게스트').trim() || '게스트';
  const av = myAvatarSpec();
  return {
    id: 'me',
    isMe: true,
    name,
    initial: myInitial(),
    color: AVATAR_COLORS.includes(av.color) ? av.color : AVATAR_COLORS[0],
    fans: myFanCount(),
    hitRate: hs.hitRate,
    games: preds.length,
    wins: hs.hits,
    streak: hs.streak,
    recent10: [],
    leagueId,
    chip,
    teamId: state.favoriteTeamId,
    title: '내 승부 예상 기록',
  };
}
function rankingFans(tab, league) {
  let list = v3Fans().slice();
  const me = myMemberEntry();
  if (me) list.push(me);
  if (league && league !== 'all') list = list.filter((f) => f.chip === league);
  if (tab === 'popular') list.sort((a, b) => b.fans - a.fans || hitRateVal(b) - hitRateVal(a));
  else if (tab === 'streak') list.sort((a, b) => b.streak - a.streak || hitRateVal(b) - hitRateVal(a) || b.fans - a.fans);
  else list.sort((a, b) => hitRateVal(b) - hitRateVal(a) || b.streak - a.streak || b.fans - a.fans);
  return list;
}
function rankingClubs(league) {
  // v3.0.1 — 회원 개인 팬클럽: 적중률(분석률) 높고 팬 많은 순
  let list = v3Clubs().slice();
  const me = myMemberEntry();
  if (me) {
    list.push({
      id: 'club-me',
      fanId: 'me',
      fanName: me.name,
      name: `${me.name} 팬클럽`,
      initial: me.initial,
      color: me.color,
      chip: me.chip,
      leagueId: me.leagueId,
      teamId: me.teamId,
      hitRate: me.hitRate,
      streak: me.streak,
      games: me.games,
      members: me.fans,
      weeklyScore: weeklyPlus(),
      isMe: true,
    });
  }
  if (league && league !== 'all') list = list.filter((c) => c.chip === league);
  list.sort((a, b) => hitRateVal(b) - hitRateVal(a) || b.members - a.members || b.streak - a.streak);
  return list;
}
function clubScoreView(c) {
  return c.weeklyScore + (state.v3.fanClubCheers && state.v3.fanClubCheers[c.id] ? 1 : 0);
}
function clubIsJoined(c) {
  // v3.0.1 — 회원 개인 팬클럽 가입 = 그 회원의 팬가입(state.v3.fanOf)과 같은 상태
  if (c.isMe) return true;
  return (state.v3.fanOf || []).includes(c.fanId);
}
function clubMembersView(c) {
  return c.members + (clubIsJoined(c) && !c.isMe ? 1 : 0);
}
function myRankInfo(tab, league) {
  const me = myMemberEntry();
  const myFans = myFanCount();
  const weekly = weeklyPlus();
  if (!me) return { rank: null, registered: false, fans: myFans, weekly, total: 0 };
  if (tab === 'club') {
    const clubs = rankingClubs(league);
    const idx = clubs.findIndex((c) => c.isMe);
    return { rank: idx >= 0 ? idx + 1 : null, registered: true, fans: myFans, weekly, total: clubs.length };
  }
  const list = rankingFans(tab, league);
  const idx = list.findIndex((f) => f.isMe);
  return { rank: idx >= 0 ? idx + 1 : null, registered: true, fans: myFans, weekly, total: list.length };
}
// v3.2.1 — 랭킹 빈 상태 CTA: 예정 경기 승부 예상 탭으로 바로 이동 (없으면 홈)
function firstUpcomingPredictHref() {
  const up = MATCHES.filter((m) => m.status === 'upcoming' && effectiveStatus(m) === 'upcoming')
    .sort((a, b) => (b.major ? 1 : 0) - (a.major ? 1 : 0) || new Date(a.kickoff) - new Date(b.kickoff));
  const m = up[0];
  return m ? `#/match/${encodeURIComponent(m.id)}?tab=predict` : '#/home';
}

// ── 경기방 · 중계·응원 탭 (타임라인 + 응원톡) ─────────────────────────────────
function v3ChatItemHtml(it, locked = false) {
  const isMe = it.kind === 'me';
  const user = isMe ? state.nickname : it.user;
  const fan = isMe ? null : fanForUser(v3Fans(), user);
  const fanId = fan ? fan.id : '';
  const initial = String(user || '?').trim().charAt(0) || '?';
  const sideCls = it.side === 'away' ? 'away' : it.side === 'home' ? 'home' : 'neutral';
  const hasSide = it.side === 'home' || it.side === 'away';
  // v3.2.1 — 실제 회원이 확인될 때만 팬 버튼 · 가짜 적중률 배지 없음
  const fanSide = hasSide && !!fan && typeof fan.hitRate === 'number';
  const isFanOf = fanSide ? (state.v3.fanOf || []).includes(fanId) : false;
  const msgId = it.id || `msg-${v3Hash(String(user) + String(it.text || ''))}`;
  const isCheered = !!state.v3.cheerPicks[msgId];
  const pressed = fanSide ? isFanOf : isCheered;
  const baseN = fan ? fan.fans || 0 : 12 + (v3Hash(String(msgId)) % 180);
  const shownN = baseN + (pressed ? 1 : 0);
  const badge = fan && typeof fan.hitRate === 'number' ? `적중 ${fan.hitRate}%${fan.streak >= 2 ? ` · ${fan.streak}연승` : ''}` : '';
  const ava = isMe
    ? `<span class="vc-avatar me" aria-hidden="true" data-testid="my-chat-avatar"${myAvatarAttrs()}>${myAvatarInner(32)}</span>`
    : fan
      ? `<span class="vc-avatar" style="background:${esc(fan.color)}" aria-hidden="true">${esc(initial)}</span>`
      : `<span class="vc-avatar" style="background:#64748B" aria-hidden="true">${esc(initial)}</span>`;
  const nick = isMe
    ? `<span class="vc-nick me">${esc(user)}</span>`
    : fan
      ? `<a class="vc-nick" href="#/fan/${esc(fanId)}" data-testid="v3-msg-user-${esc(msgId)}">${esc(user)}</a>`
      : `<span class="vc-nick" data-testid="v3-msg-user-${esc(msgId)}">${esc(user)}</span>`;
  const atext = String(it.text || '');
  return `<article class="vc-item ${isMe ? 'me' : 'fan'} side-${sideCls}" data-kind="${isMe ? 'me' : 'fan'}" data-msg-id="${esc(msgId)}" data-user="${esc(user)}" data-fan="${esc(fanId)}" data-testid="v3-msg-${esc(msgId)}">
    <span class="vc-ava">${ava}${isMe ? '' : `<i class="vc-dot ${sideCls}" aria-hidden="true"></i>`}</span>
    <div class="vc-body">
      <div class="vc-head">
        ${nick}
        ${badge ? `<span class="vc-badge" data-testid="v3-msg-badge-${esc(msgId)}">${esc(badge)}</span>` : ''}
        ${it.timeLabel ? `<span class="msg-time">${esc(it.timeLabel)}</span>` : ''}
        ${isMe ? '' : `<button class="vc-report" type="button" data-act="open-report" data-kind="chat" data-target="${esc(user)}" data-text="${esc(atext)}" data-testid="v3-msg-report-${esc(msgId)}">신고</button>`}
      </div>
      <p class="vc-text">${esc(atext)}</p>
    </div>
    ${isMe ? '' : `<button class="vc-cheer ${pressed ? 'on' : ''}${locked ? ' is-locked' : ''}" type="button" data-act="v3-cheer" data-id="${esc(msgId)}" data-fan="${esc(fanId)}" data-kind="${fanSide ? 'fan' : 'cheer'}" aria-pressed="${pressed}" ${locked ? 'disabled aria-disabled="true"' : ''} data-testid="v3-cheer-${esc(msgId)}">${fanSide ? '팬' : '응원'} · <b>${shownN}</b></button>`}
  </article>`;
}
function liveChatPanelHtml(m, sim) {
  // v3.3.7 — 실데이터 경기: 실제 scoringLog 기반 '실시간 문자 중계' 카드를 중계 탭 맨 위에 둔다 (기존 빈 피드 카드는 데모 전용)
  if (m.real) {
    // v3.3.26 — 스티어링: 중계 탭에서 '경기 첫 기록' 카드 제거 (경기 정보 → 스페셜 카드에만 유지)
    return `
  ${detailScoringLogCardHtml(m, null, { mode: 'live' })}`;
  }
  // v3.3.0 — 응원톡(팬 채팅) 제거 → 실시간 문자중계만 표시 (팬·내 chat 메시지는 숨김)
  const items = sim.feed.filter((it) => it.kind !== 'fan' && it.kind !== 'me');
  const feedHtml = items.length ? items.map(feedItemHtml).join('') : '<div class="empty">아직 중계가 없어요. 잠시만 기다려 주세요.</div>';
  const timelineCard = `<section class="card v3-timeline-card" data-testid="v3-timeline">
    <div class="card-head"><h2>${ico('live', 15)} 경기 타임라인</h2><span class="sub">최신순</span></div>
    <ul class="tl-list" id="timelineList" data-testid="live-timeline">${timelineHtml(m)}</ul>
  </section>`;
  return `
  ${timelineCard}
  <section class="card v3-livechat-card" data-testid="v3-livechat">
    <div class="card-head"><h2>${ico('live', 15)} 실시간 문자중계</h2><span class="sub">${esc(SPORT_NAME[m.sport] || '')} · 자동 갱신</span></div>
    <div class="v3-feed" id="feed" data-testid="live-feed" aria-live="polite">${feedHtml}</div>
  </section>`;
}
// 응원톡 팬/응원 버튼만 DOM 즉시 갱신 (스크롤·입력창 유지)
function refreshCheerButtons() {
  const fans = v3Fans();
  document.querySelectorAll('.vc-cheer').forEach((btn) => {
    const kind = btn.dataset.kind;
    const id = btn.dataset.id || '';
    const fanId = btn.dataset.fan || '';
    if (kind === 'fan') {
      const fan = fanById(fans, fanId);
      const on = (state.v3.fanOf || []).includes(fanId);
      const n = (fan ? fan.fans : 20) + (on ? 1 : 0);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.innerHTML = `팬 · <b>${n}</b>`;
    } else {
      const on = !!state.v3.cheerPicks[id];
      const n = 12 + (v3Hash(String(id)) % 180) + (on ? 1 : 0);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.innerHTML = `응원 · <b>${n}</b>`;
    }
  });
}

// ── 경기방 · 분석 탭 (하루 1회 AI 분석 + 전력 비교 5지표) ─────────────────────
function standingsRowOf(teamId) {
  const t = TEAMS[teamId];
  if (!t) return {};
  const rt = realStandingOfTeam(teamId);
  if (rt) return rt.row;
  let tabId = t.leagueId;
  if (t.leagueId === 'nba') {
    const conf = ((STANDINGS.nba.rows.find((r) => r.teamId === t.id) || {}).conf) === 'west' ? 'nba_west' : 'nba_east';
    tabId = conf;
  }
  const tbl = standingsTable(normalizeStandingsTab(tabId));
  return tbl.rows.find((r) => r.teamId === teamId) || {};
}
function analysisCtx(m, sim) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const hs = teamStandingSummary(h);
  const as = teamStandingSummary(a);
  const liveRows = sim && m.live ? liveStatsRows(m, sim).rows : [];
  return {
    homeShort: h.short,
    awayShort: a.short,
    homeRank: hs ? hs.rank : 0,
    awayRank: as ? as.rank : 0,
    homeStat: standingsRowOf(m.homeId),
    awayStat: standingsRowOf(m.awayId),
    score: sim ? { home: sim.score.home, away: sim.score.away } : null,
    liveRows,
    h2h: m.preview && m.preview.h2h ? m.preview.h2h : null,
  };
}
function getMatchAnalysis(m, sim) {
  const dateKey = dateKeyOf(new Date());
  const key = `${dateKey}:${m.id}`;
  const cache = state.v3.analysis || (state.v3.analysis = {});
  for (const k of Object.keys(cache)) if (!k.startsWith(`${dateKey}:`)) delete cache[k];
  if (cache[key]) return { ...cache[key], cached: true, key };
  const built = buildAnalysis(m, analysisCtx(m, sim), dateKey);
  const entry = { updatedLabel: built.updatedLabel, lines: built.lines, metrics: built.metrics, createdAt: Date.now() };
  cache[key] = entry;
  V3_CALLS.analysisGenerate += 1;
  saveState();
  return { ...entry, cached: false, key };
}
// v3.0.8 — AI 경기 분석 카드(하루 1회 캐싱) · 전력 비교 5지표 카드를 따로도 쓸 수 있게 분리 (예정·종료 분석 탭에서 재사용)
function analysisAiCardHtml(m, sim) {
  const a = getMatchAnalysis(m, sim);
  return `<section class="card v3-ai-card" data-testid="v3-analysis-card" data-cached="${a.cached ? '1' : '0'}" data-key="${esc(a.key || '')}">
    <div class="v3-ai-head"><h2>AI 경기 분석 · 하루 1회 생성</h2><span class="v3-pill" data-testid="v3-analysis-updated">${esc(a.updatedLabel)}</span></div>
    <ul class="v3-ai-lines" data-testid="v3-analysis-lines">
      ${a.lines.map((ln, i) => `<li data-testid="v3-analysis-line-${i}"><b>${esc(ln.label)}:</b> ${esc(ln.text)}</li>`).join('')}
    </ul>
  </section>`;
}
function analysisCompareCardHtml(m, sim) {
  const a = getMatchAnalysis(m, sim);
  const h = TEAMS[m.homeId];
  const aw = TEAMS[m.awayId];
  const rows = a.metrics
    .map((mt, i) => {
      const hb = Math.max(0, Number(mt.home.bar) || 0);
      const ab = Math.max(0, Number(mt.away.bar) || 0);
      const max = Math.max(hb, ab, 1);
      const hp = Math.round((hb / max) * 100);
      const ap = Math.round((ab / max) * 100);
      return `<div class="cmp-row" data-metric="${esc(mt.key)}" data-testid="v3-metric-${i}">
        <div class="cmp-head">
          <span class="cmp-val home" data-testid="v3-metric-${i}-home">${esc(mt.home.text)}</span>
          <span class="cmp-name">${esc(mt.label)}</span>
          <span class="cmp-val away" data-testid="v3-metric-${i}-away">${esc(mt.away.text)}</span>
        </div>
        <div class="cmp-bars" aria-hidden="true"><div class="cmp-half home"><span style="width:${hp}%"></span></div><div class="cmp-half away"><span style="width:${ap}%"></span></div></div>
      </div>`;
    })
    .join('');
  return `<section class="card v3-cmp-card" data-testid="v3-compare-card" data-metrics="${a.metrics.length}">
    <div class="card-head"><h2>전력 &amp; 최근 흐름 비교</h2><span class="cmp-legend"><i class="cmp-dot home"></i>${esc(h.short)} <i class="cmp-dot away"></i>${esc(aw.short)}</span></div>
    ${rows}
    <p class="v3-disclaimer" data-testid="v3-analysis-disclaimer">데이터 기반 관전 분석 · 데모 데이터 · 도박 관련 정보 없음</p>
  </section>`;
}
function analysisPanelHtml(m, sim) {
  return `${analysisAiCardHtml(m, sim)}
  ${analysisCompareCardHtml(m, sim)}
  <section class="card v3-stats-card" data-testid="v3-analysis-stats">
    <div class="card-head"><h2>세부 경기 기록</h2><span class="sub">진행 중</span></div>
    <div class="stats-wrap" id="statsBody" data-testid="live-stats" data-sig="${statsBodySig(m, sim)}">${statsBodyHtml(m, sim)}</div>
  </section>`;
}
// v3.0.8 — 종료 경기방 분석 탭: AI 경기 분석 + 전력 비교 5지표 + (다시보기 기록이 있으면) 세부 기록·타임라인
function finishedAnalysisPanelHtml(m) {
  const replay = !!(m.live && simStore[m.id]);
  const sim = replay ? simStore[m.id] : null;
  const statsCard = replay
    ? `<section class="card v3-stats-card" data-testid="v3-analysis-stats">
    <div class="card-head"><h2>세부 경기 기록</h2><span class="sub">경기 종료</span></div>
    <div class="stats-wrap" id="statsBody" data-testid="live-stats" data-sig="${statsBodySig(m, sim)}">${statsBodyHtml(m, sim)}</div>
  </section>`
    : '';
  const tlCard = replay
    ? `<section class="card" data-testid="finished-timeline">
    <div class="card-head"><h2>타임라인</h2><span class="sub">중계 이벤트 기록</span></div>
    <ul class="tl-list" id="timelineList" data-testid="finished-timeline-list">${timelineHtml(m)}</ul>
  </section>`
    : '';
  return `${analysisAiCardHtml(m, replay ? sim : null)}${analysisCompareCardHtml(m, replay ? sim : null)}${statsCard}${tlCard}`;
}
// v3.1.0 — 실데이터 진행 중 경기 분석 탭: 지어낸 지표 대신 API-Sports 사실 정보 + 실제 기록만
function realInfoLines(m, sim) {
  const sc = sim ? sim.score : m.result ? m.result.score : null;
  const lines = [];
  lines.push({ label: '리그', text: `${leagueLine(m)}${m.country ? ` (${m.country})` : ''}` });
  lines.push({ label: '경기 시작', text: `${fmtDate(m.kickoff)} ${fmtTime(m.kickoff)} (한국시간)` });
  if (m.venue) lines.push({ label: '경기장', text: m.venue });
  if (m.status === 'live') lines.push({ label: '진행 상황', text: `${m.realClock || 'LIVE'}${sc ? ` · ${TEAMS[m.homeId].short} ${sc.home} : ${sc.away} ${TEAMS[m.awayId].short}` : ''}` });
  else if (m.status === 'finished' && sc) lines.push({ label: '최종 스코어', text: `${TEAMS[m.homeId].short} ${sc.home} : ${sc.away} ${TEAMS[m.awayId].short}` });
  return lines;
}
function realAnalysisPanelHtml(m, sim) {
  requestMatchDetail(m);
  const lines = realInfoLines(m, sim);
  const leaders = detailLeadersHtml(m);
  return `<section class="card v3-ai-card" data-testid="v3-analysis-card" data-cached="1" data-key="real:${esc(m.id)}">
    <div class="v3-ai-head"><h2>경기 정보</h2></div>
    <ul class="v3-ai-lines" data-testid="v3-analysis-lines">${lines.map((ln, i) => `<li data-testid="v3-analysis-line-${i}"><b>${esc(ln.label)}:</b> ${esc(ln.text)}</li>`).join('')}</ul>
    <p class="v3-disclaimer" data-testid="v3-analysis-disclaimer">도박 관련 정보 없음</p>
  </section>
  ${leaders ? `<section class="card" data-testid="v3-analysis-leaders">
    <div class="card-head"><h2>주요 기록</h2><span class="sub">경기 기록</span></div>
    ${leaders}
  </section>` : ''}
  <section class="card v3-stats-card" data-testid="v3-analysis-stats">
    <div class="card-head"><h2>세부 경기 기록</h2><span class="sub">${sim ? '진행 중' : '경기 종료'}</span></div>
    <div class="stats-wrap" id="statsBody" data-testid="live-stats" data-sig="${esc(statsBodySig(m, sim))}">${statsBodyHtml(m, sim)}</div>
  </section>
  ${matchInfoLineupCardHtml(m)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.2.3 — 홈 경유 경기 상세 `경기 정보` 탭
//   · 경기장 · 날씨 · 부상자 · 예상 라인업을 깔끔하게 표시한다 (AI 프리뷰·예측 문구 없음)
//   · v3.2.7 — 진행 중·종료 경기에 detail.firsts(첫 득점·첫 3점·첫 자유투)가 있으면 맨 위에 `경기 첫 기록` 카드를 먼저 보여 준다 (없으면 숨김)
//   · v3.3.24 — 경기장 · 날씨 · 부상자(결장) 3장 카드를 1장(`경기 환경 · 결장`)으로 통합 (전 종목 · 세로 공간 절약 · 정보 손실 0)
//   · 실데이터가 없거나 아직 발표 전인 항목은 지어내지 않고 그대로 안내한다
// ─────────────────────────────────────────────────────────────────────────────
// v3.3.24 — 경기장 · 날씨 · 부상자(결장)를 1개의 컴팩트 통합 카드로 묶는다 (세로 공간 절약 · 기존 정보 손실 0)
//   · 상단 2열: 경기장(구장명·국가) | 날씨(실내 종목은 '실내 경기장' · 실외는 실제 날씨 또는 데이터 수집중)
//   · 구분선 아래: 부상자 · 결장 (등록 명단은 홈 | 원정 대칭 2열 · 없으면 최근 뉴스 헤드라인 · 없으면 '확인된 결장자 없음' 한 줄)
//   · v3.3.49 — 문자 중계(scoringLog)에 실제로 기록된 경기 중 부상·부상 교체를 같은 카드에 자동으로 잇는다 (전 종목 · liveInjuriesFromLog)
// ═════════════════════════════════════════════════════════════════════════════
// v3.3.49 — 경기 중 부상·부상 교체: detail.scoringLog 에 실제로 기록된 부상 사실만 뽑아 `부상자 · 결장` 카드에 연결한다 (전 종목 · 지어내기 0)
//   · 축구 공식 문자 중계: k 'delay' + "팀 · 선수 부상" → 부상 시각 · k 'sub' + "팀 — A 투입, B 아웃 (부상)" → 교체 아웃 시각·투입 선수
//   · 농구·하키·배구 등 다른 종목 로그도 항목 구분(k)과 무관하게 명시적 부상 표시(부상 · 부상 교체 · 부상 아웃 · injur)가 있는 줄만 찾는다
//   · 파울 · 작전 타임아웃 · 전술 교체 · "부상 없음/부상 여부" · VAR 중단 · 수분 휴식은 부상이 아니다 (제외)
//   · 같은 팀·같은 선수의 '부상' 줄과 '부상 교체' 줄은 한 줄로 합친다 (중복 0)
//   · 이름을 뽑을 수 없는 줄은 그 줄의 실제 문장을 시각과 함께 그대로 보여 준다
// ═════════════════════════════════════════════════════════════════════════════
// >>> v3.3.49 liveInjuriesFromLog (test-extractable)
const LIVE_INJ_RE = /부상|injur/i;
const LIVE_INJ_NEG_RE = /부상\s*(?:없|아님|아니|여부|확인\s*중|의심|우려)|(?:no|not|without)\s+injur|injur\w*\s*(?:doubt|questionable)/i;
function liveInjurySideOf(r) {
  if (!r || typeof r !== 'object') return '';
  const s = typeof r.s === 'string' ? r.s.trim().toLowerCase() : '';
  if (s === 'home' || s === 'away') return s;
  const sd = typeof r.side === 'string' ? r.side.trim().toLowerCase() : '';
  if (sd === 'home' || sd === 'away') return sd;
  if (r.h === true || r.h === 1 || r.h === '1' || r.h === 'home') return 'home';
  if (r.h === false || r.h === 0 || r.h === '0' || r.h === 'away') return 'away';
  return '';
}
function liveInjuryMinuteOf(t) {
  const s = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  if (!s) return null;
  let m = /^(전반|후반)?\s*추가\s*(\d+)\s*분/.exec(s);
  if (m) return ((m[1] === '후반' ? 90 : 45) + parseInt(m[2], 10)) * 60;
  m = /^(?:연장\s*)?(\d+)\s*분(?:\s*\+\s*(\d+))?/.exec(s);
  if (m) return parseInt(m[1], 10) * 60 + (m[2] ? parseInt(m[2], 10) : 0);
  m = /^(\d+)(?:\s*\+\s*(\d+))?\s*'/.exec(s);
  if (m) return parseInt(m[1], 10) * 60 + (m[2] ? parseInt(m[2], 10) : 0);
  return null;
}
function liveInjuryTimeLabel(r, sport) {
  const t = String(r && r.t != null ? r.t : '').replace(/\s+/g, ' ').trim();
  if (t) return t;
  if (!r) return '';
  const p = r.p != null ? String(r.p).trim() : '';
  const hasClock = r.r !== null && r.r !== undefined && r.r !== '' && Number.isFinite(Number(r.r));
  if (!p && !hasClock) return '';
  const per = p ? (sport === 'basketball' ? scoringPeriodKo(p) : p) : '';
  const clock = hasClock ? scoringTimeKo(r.r, sport).replace(/\s*남음$/, '').trim() : '';
  return [per, clock].filter(Boolean).join(' ').trim();
}
function liveInjuryTextOf(r) {
  if (!r || typeof r !== 'object') return '';
  for (const k of ['x', 'text', 'desc', 'msg', 'note', 'title', 'n']) {
    const v = r[k];
    if (typeof v === 'string' && v.trim()) return v.replace(/\s+/g, ' ').trim();
  }
  return '';
}
// 한 줄 문구 — 원문에 있는 시각·선수만 조합한다
function liveInjurySummary(row) {
  if (!row) return '';
  if (row.verbatim) return row.verbatim;
  const a = row.injuryTime ? `${row.injuryTime} 부상` : '';
  const hasSub = !!(row.subOutTime || row.playerIn);
  if (a && !hasSub) return `${a} 발생`;
  if (!a && !hasSub) return row.timeText || '';
  if (!a) return `${row.subOutTime ? `${row.subOutTime} ` : ''}부상 교체 아웃${row.playerIn ? ` (${row.playerIn} 투입)` : ''}`;
  const moved = `${row.subOutTime ? `${row.subOutTime} ` : ''}교체 아웃${row.playerIn ? ` (${row.playerIn} 투입)` : ''}`;
  return `${a} · ${moved}`;
}
// v3.3.50 — 배지 구분: 교체 아웃까지 됐으면 '부상 교체'(빨강 · out), 부상만 났으면 '부상 발생'(주황 · doubt) (전 종목)
function liveInjuryTag(row) {
  const isSub = !!(row && (row.subOutTime || row.playerIn)) && !(row && row.verbatim);
  return isSub ? { cls: 'out', text: '부상 교체' } : { cls: 'doubt', text: '부상 발생' };
}
function liveInjuriesFromLog(m, detail) {
  const d = detail || (m && m.id != null ? detailOf(m.id) : null);
  const log = d && Array.isArray(d.scoringLog) ? d.scoringLog : [];
  if (!m || !d || !log.length) return [];
  const sport = String(m.sport || d.sport || '');
  const rows = [];
  const byKey = {};
  const seenOther = {};
  let seq = 0;
  const normName = (s) => String(s || '').replace(/\s+/g, '').trim();
  const touchMinute = (row, minute) => {
    if (minute == null) return;
    if (row.minute == null || minute < row.minute) row.minute = minute;
  };
  const getRow = (side, name) => {
    const key = `${side}|${normName(name)}`;
    if (!byKey[key]) {
      byKey[key] = { side, name: String(name || '').trim(), teamText: '', injuryTime: '', subOutTime: '', playerIn: '', verbatim: '', timeText: '', minute: null, seq: seq++ };
      rows.push(byKey[key]);
    }
    return byKey[key];
  };
  const addInjury = (o) => {
    if (!o || !o.player) return false;
    const row = getRow(o.side || '', o.player);
    if (!row.teamText && o.teamText) row.teamText = o.teamText;
    if (!row.injuryTime && o.time) row.injuryTime = o.time;
    touchMinute(row, o.minute);
    return true;
  };
  const addSub = (o) => {
    if (!o || !o.playerOut) return false;
    const row = getRow(o.side || '', o.playerOut);
    if (!row.teamText && o.teamText) row.teamText = o.teamText;
    if (!row.subOutTime && o.time) row.subOutTime = o.time;
    if (!row.playerIn && o.playerIn) row.playerIn = o.playerIn;
    touchMinute(row, o.minute);
    return true;
  };
  const addVerbatim = (side, text, time, minute) => {
    const v = String(text || '').replace(/\s+/g, ' ').trim();
    if (!v) return;
    const vkey = `${side}|${v}|${time || ''}`;
    if (seenOther[vkey]) return;
    seenOther[vkey] = 1;
    rows.push({ side: side || '', name: '', teamText: '', injuryTime: '', subOutTime: '', playerIn: '', verbatim: v, timeText: time || '', minute: minute == null ? null : minute, seq: seq++ });
  };
  for (const r of log) {
    if (!r || typeof r !== 'object') continue;
    const text = liveInjuryTextOf(r);
    const kindRaw = String(r.k == null ? '' : r.k).trim();
    const hay = `${kindRaw} ${text}`.trim();
    if (!hay) continue;
    if (LIVE_INJ_NEG_RE.test(hay)) continue;
    if (!LIVE_INJ_RE.test(hay)) continue;
    const side = liveInjurySideOf(r);
    const time = liveInjuryTimeLabel(r, sport);
    const minute = liveInjuryMinuteOf(time);
    if (!text) { addVerbatim(side, kindRaw, time, minute); continue; }
    let mm;
    // ① 영어 원문 — 경기 중단(부상): "Delay in match because of an injury Player (Team)"
    mm = /^Delay in match because of an? injury\s+(.+?)\s+\(([^()]+)\)\.?$/i.exec(text);
    if (mm && addInjury({ side, time, minute, teamText: mm[2].trim(), player: mm[1].trim() })) continue;
    // ② 부상 교체 — "팀 — A 투입, B 아웃 (부상)" / "A 투입, B 아웃 (부상 교체)"
    mm = /^(?:(.+?)\s+[—–-]\s+)?(.+?)\s+투입\s*,\s*(.+?)\s+아웃(?:\s*\(\s*([^()]*)\s*\))?\s*$/.exec(text);
    if (mm && LIVE_INJ_RE.test(mm[4] || text) && addSub({ side, time, minute, teamText: (mm[1] || '').trim(), playerIn: mm[2].trim(), playerOut: mm[3].trim() })) continue;
    // ③ 영어 원문 교체 — "Substitution, Team. A replaces B because of injury."
    mm = /^Substitution,\s*(.+?)\.\s*(.+?)\s+replaces\s+(.+?)\s+because of\s+(?:an?\s+)?injur\w*\.?$/i.exec(text);
    if (mm && addSub({ side, time, minute, teamText: mm[1].trim(), playerIn: mm[2].trim(), playerOut: mm[3].trim() })) continue;
    // ④ 투입 선수 없는 부상 아웃 — "선수 부상 아웃" · "선수 부상으로 교체" · "선수 부상 교체 아웃" · "Player injured (out)"
    mm = /^(?:(.+?) · )?(.+?)\s*(?:injur\w*\s*(?:off|out)|부상\s*(?:으로|로)?\s*(?:교체\s*아웃|교체|아웃))\s*$/i.exec(text);
    if (mm && addSub({ side, time, minute, teamText: (mm[1] || '').trim(), playerIn: '', playerOut: mm[2].trim() })) continue;
    // ⑤ 부상 줄 — "팀 · 선수 부상" · "선수 부상" · "선수 부상 발생"
    mm = /^(?:(.+?) · )?(.+?)\s*(?:부상|injur\w*)(?:\s*발생)?\s*$/i.exec(text);
    if (mm && addInjury({ side, time, minute, teamText: (mm[1] || '').trim(), player: mm[2].trim() })) continue;
    // ⑥ 항목 구분(k)만 부상 표시이고 본문이 선수 이름뿐인 줄
    if (!LIVE_INJ_RE.test(text) && LIVE_INJ_RE.test(kindRaw)) {
      const pm = /^(?:(.+?) · )?([^.!?。]{1,24})$/.exec(text);
      if (pm && addInjury({ side, time, minute, teamText: (pm[1] || '').trim(), player: pm[2].trim() })) continue;
    }
    // ⑦ 이름·형식을 뽑을 수 없는 줄 — 실제 문장을 시각과 함께 그대로 (지어내기 0)
    addVerbatim(side, text, time, minute);
  }
  const allTimed = rows.length > 1 && rows.every((x) => x.minute != null);
  rows.sort((a, b) => (allTimed ? (a.minute - b.minute) : 0) || (a.seq - b.seq));
  return rows;
}
// <<< v3.3.49 liveInjuriesFromLog
function matchInfoEnvCardHtml(m) {
  const venue = m && m.venue ? String(m.venue).trim() : '';
  const country = m && m.country && m.country !== '월드' ? String(m.country) : '';
  const indoor = m.sport === 'basketball' || m.sport === 'volleyball' || m.sport === 'hockey';
  const sportTxt = SPORT_NAME[m.sport] || '';
  const weatherSub = `${sportTxt ? `${sportTxt} · ` : ''}${indoor ? '실내' : '실외'}`;
  const weatherVal = indoor
    ? `<p class="mi-env-val" data-testid="mi-weather-indoor"><strong>${m.sport === 'hockey' ? '실내 빙상장' : '실내 경기장'}</strong></p>`
    : (() => {
        const w = m.weather && typeof m.weather === 'object' ? m.weather : null;
        const wText = w
          ? [w.text, w.temp != null ? `${fmtNum(w.temp)}°` : ''].filter(Boolean).join(' · ')
          : (m.weatherText ? String(m.weatherText) : '');
        return wText
          ? `<p class="mi-env-val" data-testid="mi-weather-value"><strong>${esc(wText)}</strong></p>`
          : `<p class="mi-env-val is-empty" data-testid="mi-weather-empty">날씨 데이터 수집중</p>`;
      })();

  // 부상자 · 결장: 등록 명단(홈 | 원정 대칭 2열) → 최근 뉴스 헤드라인 → 한 줄 안내
  let list = m.preview && Array.isArray(m.preview.injuries) ? m.preview.injuries.filter(Boolean) : [];
  // v3.3.26 — 하키(NHL)는 ESPN summary 공식 결장자(detail.injuries)를 그대로 표시
  if (!list.length && m.sport === 'hockey') {
    const hd = detailOf(m.id);
    if (hd && Array.isArray(hd.injuries) && hd.injuries.length) {
      list = hd.injuries.map((x) => [x.side === 'home' ? m.homeId : m.awayId, x.name || '', x.status || '결장', '', '', '']);
    }
  }
  const ag = agencyInfoOf(m);
  const news = !list.length && ag && Array.isArray(ag.injuriesNews) ? ag.injuriesNews.filter((x) => x && x.title) : [];
  const injRow = ([tid, name, status, reason, source, date], withTeam) => `<li class="injury-row">
        <div class="inj-top"><span class="inj-tag ${injuryClass(status)}">${esc(status)}</span><strong>${esc(name)}</strong>${withTeam && TEAMS[tid] ? `<span class="inj-team">${esc(TEAMS[tid].short)}</span>` : ''}</div>
        ${reason ? `<p class="inj-reason">${esc(reason)}</p>` : ''}
      </li>`;
  let injSub = '';
  let injInner = '';
  // v3.3.49 — 경기 중 부상·부상 교체: 문자 중계(scoringLog)에 실제로 찍힌 줄만 뽑는다 (전 종목)
  const liveInj = liveInjuriesFromLog(m, detailOf(m.id));
  const liveInjTeam = (side, teamText) => {
    if (side === 'home' || side === 'away') {
      const t = TEAMS[side === 'home' ? m.homeId : m.awayId] || {};
      return t.short || t.name || teamText || '';
    }
    return teamText || '';
  };
  const liveInjListHtml = (rows) => `<ul class="injury-list mi-inj-live-list" data-testid="mi-inj-live-list">${rows
    .map((x) => {
      const teamName = liveInjTeam(x.side, x.teamText);
      const sum = liveInjurySummary(x);
      const tag = liveInjuryTag(x);
      return `<li class="injury-row mi-inj-live-row" data-testid="mi-inj-live-row" data-side="${esc(x.side || '')}">
        <div class="inj-top"><span class="inj-tag ${tag.cls}" data-testid="mi-inj-live-tag">${tag.text}</span><strong>${esc(x.verbatim || x.name)}</strong>${teamName ? `<span class="inj-team">${esc(teamName)}</span>` : ''}</div>
        ${sum ? `<p class="inj-reason" data-testid="mi-inj-live-reason">${esc(sum)}</p>` : ''}
      </li>`;
    })
    .join('')}</ul>`;
  const liveInjBlockHtml = () => `<div class="mi-inj-live" data-testid="mi-inj-live"><div class="mi-inj-colhead mi-inj-live-head" data-testid="mi-inj-live-head">경기 중 부상·교체</div>${liveInjListHtml(liveInj)}</div>`;
  if (list.length) {
    const homeRows = list.filter((x) => x[0] === m.homeId);
    const awayRows = list.filter((x) => x[0] === m.awayId);
    const otherRows = list.filter((x) => x[0] !== m.homeId && x[0] !== m.awayId);
    if (homeRows.length || awayRows.length) {
      const ht = TEAMS[m.homeId] || {};
      const at = TEAMS[m.awayId] || {};
      const col = (side, team, rows) => `<div class="mi-inj-col is-${side}" data-testid="mi-inj-${side}">
          <div class="mi-inj-colhead"><span>${esc(team.short || team.name || '')}</span></div>
          ${rows.length
            ? `<ul class="injury-list">${rows.map((r) => injRow(r, false)).join('')}</ul>`
            : `<p class="mi-env-none" data-testid="mi-inj-${side}-none">확인된 결장자 없음</p>`}
        </div>`;
      injInner = `<div class="mi-inj-grid" data-testid="mi-injuries-list">${col('home', ht, homeRows)}${col('away', at, awayRows)}</div>${otherRows.length ? `<ul class="injury-list mi-inj-other">${otherRows.map((r) => injRow(r, true)).join('')}</ul>` : ''}`;
    } else {
      injInner = `<ul class="injury-list" data-testid="mi-injuries-list">${otherRows.map((r) => injRow(r, true)).join('')}</ul>`;
    }
  } else if (liveInj.length) {
    // v3.3.49 — 공식 결장 명단은 없고 경기 중 부상·부상 교체만 문자 중계에 실제로 기록된 경기
    injSub = '경기 중 부상·교체';
    injInner = liveInjListHtml(liveInj);
  } else if (news.length) {
    injSub = '최근 뉴스 헤드라인 · 공식 명단 아님';
    injInner = `<ul class="injury-list" data-testid="mi-injuries-list">${news
      .map((x) => `<li class="injury-row">
          <div class="inj-top"><span class="inj-tag doubt">뉴스</span><strong>${esc(x.title)}</strong></div>
          <p class="inj-reason">${esc(x.date || '')}${x.link ? ` · <a class="inj-link" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">기사 보기</a>` : ''}</p>
        </li>`)
      .join('')}</ul>`;
  } else {
    injInner = `<p class="mi-empty" data-testid="mi-injuries-empty">확인된 결장자 없음</p>`;
  }
  // v3.3.49 — 공식 결장 명단이 이미 있으면 그 아래에 경기 중 부상·교체를 구분해 덧붙인다 (기존 명단은 그대로)
  if (liveInj.length && list.length) injInner += liveInjBlockHtml();

  return `<section class="card mi-card mi-card-env" data-testid="mi-card-env">
    <div class="card-head"><h2><span class="mi-head-ico">${ico('flag', 15)}</span>경기 환경 · 결장</h2></div>
    <div class="mi-env-top">
      <div class="mi-env-item is-venue" data-testid="mi-env-venue">
        <div class="mi-env-k"><span class="mi-ico">${ico('flag', 13)}</span><span>경기장</span></div>
        ${venue
          ? `<p class="mi-env-val" data-testid="mi-venue-name"><strong>${esc(venue)}</strong></p>`
          : `<p class="mi-env-val is-empty" data-testid="mi-venue-empty">경기장 데이터 수집중</p>`}
        ${country ? `<div class="mi-env-sub" data-testid="mi-venue-country">${esc(country)}</div>` : ''}
      </div>
      <div class="mi-env-item is-weather" data-testid="mi-env-weather">
        <div class="mi-env-k"><span class="mi-ico">${ico('sun', 13)}</span><span>날씨</span></div>
        ${weatherVal}
        <div class="mi-env-sub" data-testid="mi-weather-sub">${esc(weatherSub)}</div>
      </div>
    </div>
    <div class="mi-env-inj" data-testid="mi-env-injuries">
      <div class="mi-env-inj-head"><div class="mi-env-k"><span class="mi-ico">${ico('medkit', 13)}</span><span>부상자 · 결장</span></div>${injSub ? `<span class="sub">${esc(injSub)}</span>` : ''}</div>
      ${injInner}
    </div>
  </section>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.3.25 — 옛 `라인업` 탭 자리 → `프리뷰`(준비 중) 탭 · 경기 정보 탭 안에 스페셜 · 예상/확정 라인업(전술판 + 대칭 표) 통합 · NBA 로고 보정(500-dark)
//   · 카드 제목: 예정/미확정 = `예상 라인업`(A안 · 평점 배지 없음) · 진행 중 확정 = `확정 라인업`(A안) · 종료 확정 = `확정 라인업`(B안)
//   · 종목별 전술판(축구 피치 v3.3.21 · 농구·배구·야구 코트/다이아몬드 v3.3.23) + [피치/코트/그라운드 | 대칭 표] 토글 그대로
//   · 대칭 표는 .fbl 양쪽 대칭 2열(홈 좌정렬 | 원정 우정렬) 그대로 · 값은 상세 원문만 사용한다
//   · 실데이터가 없거나 발표 전이면 지어내지 않고 코트/안내문 또는 빈 대칭 헤더를 보여 준다
// ─────────────────────────────────────────────────────────────────────────────
function matchInfoLineupConfirmed(m) {
  const st = effectiveStatus(m);
  if (st === 'finished') return true;
  const d = detailOf(m.id);
  const lt = d ? String(d.lineup_type || '') : '';
  if (lt === 'confirmed') return true;
  if (lt === 'expected') return false;
  return st === 'live';
}
function matchInfoLineupKindOf(m) {
  const st = effectiveStatus(m);
  return st === 'finished' ? 'finished' : st === 'live' ? 'live' : 'preview';
}
function matchInfoLineupBodyHtml(m) {
  if (!m.real) {
    // 데모 데이터(실데이터 로드 실패 시에만): 자동 생성 로스터도 같은 코트/대칭 표로
    const kind = matchInfoLineupKindOf(m);
    return m.sport === 'football' ? demoLineupHtml(m, kind) : demoCourtLineupHtml(m, kind);
  }
  const st = effectiveStatus(m);
  requestMatchDetail(m);
  if (st === 'upcoming') {
    // v3.3.29 — 예정 경기: 상세는 왔는데 선발 데이터가 없으면 빈 코트 대신 1줄 정직 표기 (빈 박스 0건)
    const d = detailOf(m.id);
    if (d && !upLineupHasPlayers(m)) {
      return `<p class="mi-empty up-lineup-empty" data-testid="lineup-empty">예상 라인업 데이터 수집중 · 확정 라인업은 데이터 확인 시 공개</p>`;
    }
  }
  if (m.sport === 'football') {
    if (FOOTBALL_DETAIL_LEAGUES.has(String(m.leagueId))) {
      return footballLineupHtml(m);
    }
    return st === 'upcoming' ? upcomingSymLineupHtml(m) : symEmptyLineupHtml(m, 'nodetail');
  }
  return courtLineupHtml(m, st === 'upcoming' ? 'upcoming' : 'nodetail');
}
function matchInfoLineupCardHtml(m) {
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const confirmed = matchInfoLineupConfirmed(m);
  const title = confirmed ? '확정 라인업' : '예상 라인업';
  const upcoming = m.real && effectiveStatus(m) === 'upcoming';
  const info = upcoming ? upcomingInfoOf(m) : null;
  const inner = matchInfoLineupBodyHtml(m);
  const sub = upcoming ? upLineupSubOf(m, info) : `${h.short || h.name || ''} · ${a.short || a.name || ''}`;
  const rule = upcoming ? upcomingLineupRuleHtml(m, info) : '';
  return `<section class="card card-fbl-lineup mi-card mi-card-lineup${upcoming ? ' up-card' : ''}" data-testid="mi-card-lineup" data-lineup-title="${esc(title)}" data-lineup-state="${confirmed ? 'confirmed' : 'expected'}">
    <div class="card-head"><h2><span class="mi-head-ico">${ico('users', 15)}</span>${esc(title)}</h2><span class="sub">${esc(sub)}</span></div>
    ${rule}
    <div class="lineup-wrap lineup-wrap-fbl" id="lineupBody" data-testid="mi-lineup-body">${inner}</div>
  </section>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.3.25 — `스페셜` 카드 (경기 정보 탭 · 경기 환경 · 결장 바로 아래 · 한 스크롤에 딱)
//   · 축구: 팀 기록 비교 바 — 코너킥 · 경고 / 퇴장 · 점유율 · 슈팅 · 유효슈팅 (Worker 상세 team_stats 원문)
//   · 농구: 기존 '경기 첫 기록'(첫 득점 · 첫 3점 · 첫 자유투)을 같은 `스페셜` 카드로 통일 (정보 손실 0)
//   · firsts 가 있는 경기는 맨 위에 함께 표시 · 값 없는 항목은 빈 줄 없이 숨김 · 보여 줄 값이 없으면 카드 자체를 숨긴다
// ─────────────────────────────────────────────────────────────────────────────
function footballSpecialStatRows(ts) {
  const h = (ts && ts.home) || {};
  const a = (ts && ts.away) || {};
  const num = (v) => (v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
  const pair = (k) => {
    const hv = num(h[k]);
    const av = num(a[k]);
    return hv !== null && av !== null ? [hv, av] : null;
  };
  const rows = [];
  const corners = pair('corners');
  if (corners) rows.push({ name: '코너킥', home: corners[0], away: corners[1] });
  const hy = num(h.yellowCards);
  const hr = num(h.redCards);
  const ay = num(a.yellowCards);
  const ar = num(a.redCards);
  if (hy !== null && hr !== null && ay !== null && ar !== null) {
    rows.push({ name: '경고 / 퇴장', home: hy + hr, away: ay + ar, homeLabel: `${hy} / ${hr}`, awayLabel: `${ay} / ${ar}`, neutral: true });
  }
  const poss = pair('possession');
  if (poss) rows.push({ name: '점유율', home: poss[0], away: poss[1], unit: '%' });
  const shots = pair('shots');
  if (shots) rows.push({ name: '슈팅', home: shots[0], away: shots[1] });
  const sot = pair('shotsOnTarget');
  if (sot) rows.push({ name: '유효슈팅', home: sot[0], away: sot[1] });
  return rows;
}
// v3.3.26 — NHL 아이스하키 스페셜: 유효슈팅 · 파워플레이 · 페이스오프 · 히트 · 블로킹 · 페널티 시간 (ESPN summary team_stats 원문)
function hockeySpecialStatRows(ts) {
  const h = (ts && ts.home) || {};
  const a = (ts && ts.away) || {};
  const num = (v) => (v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
  const pair = (k) => {
    const hv = num(h[k]);
    const av = num(a[k]);
    return hv !== null && av !== null ? [hv, av] : null;
  };
  const rows = [];
  const shots = pair('shots');
  if (shots) rows.push({ name: '유효슈팅', home: shots[0], away: shots[1] });
  const ppgH = num(h.powerPlayGoals);
  const ppoH = num(h.powerPlayOpportunities);
  const ppgA = num(a.powerPlayGoals);
  const ppoA = num(a.powerPlayOpportunities);
  if (ppgH !== null && ppoH !== null && ppgA !== null && ppoA !== null) {
    rows.push({ name: '파워플레이', home: ppoH ? Math.round((ppgH / ppoH) * 100) : 0, away: ppoA ? Math.round((ppgA / ppoA) * 100) : 0, unit: '%', homeLabel: `${ppgH}/${ppoH}`, awayLabel: `${ppgA}/${ppoA}` });
  }
  const fo = pair('faceoffPercent');
  if (fo) rows.push({ name: '페이스오프', home: fo[0], away: fo[1], unit: '%' });
  const hits = pair('hits');
  if (hits) rows.push({ name: '히트', home: hits[0], away: hits[1], neutral: true });
  const blk = pair('blockedShots');
  if (blk) rows.push({ name: '블로킹', home: blk[0], away: blk[1], neutral: true });
  const pim = pair('penaltyMinutes');
  if (pim) rows.push({ name: '페널티 시간', home: pim[0], away: pim[1], neutral: true, unit: '분' });
  return rows;
}
// v3.3.27 — 종료 축구 결과 탭 '최종 통계': detail.team_stats 원문 전부를 양팀 비교 바로 연결
//   (코너킥 · 경고/퇴장 · 점유율 · 슈팅 · 유효슈팅 · 파울 · 오프사이드 · 선방 · 막힌 슈팅)
function footballResultStatRows(ts) {
  const h = (ts && ts.home) || {};
  const a = (ts && ts.away) || {};
  const num = (v) => (v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
  const pair = (k) => { const hv = num(h[k]); const av = num(a[k]); return hv !== null && av !== null ? [hv, av] : null; };
  const rows = [];
  const corners = pair('corners'); if (corners) rows.push({ name: '코너킥', home: corners[0], away: corners[1] });
  const hy = num(h.yellowCards); const hr = num(h.redCards); const ay = num(a.yellowCards); const ar = num(a.redCards);
  if (hy !== null && hr !== null && ay !== null && ar !== null) rows.push({ name: '경고 / 퇴장', home: hy + hr, away: ay + ar, homeLabel: `${hy} / ${hr}`, awayLabel: `${ay} / ${ar}`, neutral: true });
  const poss = pair('possession'); if (poss) rows.push({ name: '점유율', home: poss[0], away: poss[1], unit: '%' });
  const shots = pair('shots'); if (shots) rows.push({ name: '슈팅', home: shots[0], away: shots[1] });
  const sot = pair('shotsOnTarget'); if (sot) rows.push({ name: '유효슈팅', home: sot[0], away: sot[1] });
  const fouls = pair('fouls'); if (fouls) rows.push({ name: '파울', home: fouls[0], away: fouls[1], neutral: true });
  const offs = pair('offsides'); if (offs) rows.push({ name: '오프사이드', home: offs[0], away: offs[1], neutral: true });
  const saves = pair('saves'); if (saves) rows.push({ name: '선방', home: saves[0], away: saves[1] });
  const blocked = pair('blockedShots'); if (blocked) rows.push({ name: '막힌 슈팅', home: blocked[0], away: blocked[1], neutral: true });
  return rows;
}

function matchInfoSpecialCardHtml(m) {
  if (!m || !m.real) return '';
  const d = detailOf(m.id);
  const st = effectiveStatus(m);
  const firsts = st !== 'upcoming' ? firstsListHtml(m) : '';
  let bars = '';
  if (m.sport === 'football' && d && d.team_stats) {
    const rows = footballSpecialStatRows(d.team_stats);
    if (rows.length) bars = `<div class="sp-bars" data-testid="special-stats">${statRowsHtml(rows)}</div>`;
  }
  if (m.sport === 'hockey' && d && d.team_stats) {
    const rows = hockeySpecialStatRows(d.team_stats);
    if (rows.length) bars = `<div class="sp-bars" data-testid="special-stats">${statRowsHtml(rows)}</div>`;
  }
  if (!firsts && !bars) return '';
  const teamSub = `${(TEAMS[m.homeId] || {}).short || ''} · ${(TEAMS[m.awayId] || {}).short || ''}`;
  const sub = firsts && bars ? '첫 기록 · 팀 기록' : firsts ? '첫 득점 · 첫 3점 · 첫 자유투' : teamSub;
  return `<section class="card mi-card mi-card-special" data-testid="mi-card-special">
    <div class="card-head"><h2><span class="mi-head-ico">${ico('star', 15)}</span>스페셜</h2><span class="sub">${esc(sub)}</span></div>
    ${firsts ? `<div class="sp-firsts" data-testid="special-firsts-wrap">${firsts}</div>` : ''}${bars}
  </section>`;
}

function matchInfoPanelHtml(m) {
  // v3.3.25 — 순서: 경기 환경 · 결장 → 스페셜(첫 기록 · 팀 기록) → 예상/확정 라인업(전술판 + 대칭 표) → 주요 기록 등 기존 카드
  if (effectiveStatus(m) !== 'upcoming') requestMatchDetail(m);
  return `${matchInfoEnvCardHtml(m)}${matchInfoSpecialCardHtml(m)}${matchInfoLineupCardHtml(m)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// v3.3.58 — `프리뷰` 탭 전 종목 자동 렌더: agency_info.json 의 preview(V2 실제 분석 데이터)를 그대로 읽는다
//   · 축구: 날씨 변수 · 감독 매치업 · 총득점 확률 분포(골 누적 3줄) · 형식/감독 보강은 확인된 편집 메모만
//   · 농구: 총점 확률 분포(.5 단위 3줄) · 배구: 예상 세트 수 분포(3·4·5세트) · 하키: 총득점 확률 분포(골 누적 3줄)
//   · 배당·픽·기준점·언오버 같은 베팅 용어 0건 · 이모지 0건 · `최대 70% 보정` 문구 없음
//   · 선수명 표시 정규화: 시드니 vs 브리즈번 경기 범위에서만 자동 음역이 어색한 이름을 자연스러운 한글 표기로 바꾼다
// ─────────────────────────────────────────────────────────────────────────────
const PREVIEW_DRAFT_MATCH_ID = 'espn-fbl-401892106';
const PLAYER_KO_FIX = {
  '하리슨 데베니스 미어에스': '해리슨 데버니시미어스',
  '르하이앤 그랜트': '라이언 그랜트',
  '벤 가루시오': '벤 가루치오',
  '아렉스앤다 포포비크': '알렉산다르 포포비치',
  '조던 카어트니 퍼킨스': '조던 코트니퍼킨스',
  '와타루 카미조': '와타루 가미조',
  '알 하산 타어': '알하산 투레',
  '르히스 요우리': '리스 율리',
  '티아고 쿠인탤': '티아구 퀸탈',
  '오리오라 선데이': '오리올라 선데이',
  '조지 프럿닌': '조지 플러스닌',
  '냄 타에 히': '남태희',
  '노아 메이에로니': '노아 마이에로니',
  '티레세 프랜코이스': '타이리스 프랑수아',
  '마코 이리크': '마르코 일리치',
  '미로래드 스타지크': '미로라드 스타이치',
};
function playerKoFix(name) {
  const s = String(name == null ? '' : name);
  return PLAYER_KO_FIX[s] || s;
}
function applyMatchPlayerKoFix(matchId, d) {
  if (String(matchId || '') !== PREVIEW_DRAFT_MATCH_ID || !d) return;
  if (d.players) {
    for (const side of ['home', 'away']) {
      const ps = d.players[side];
      if (!ps) continue;
      for (const grp of ['starters', 'bench']) {
        const arr = ps[grp];
        if (!Array.isArray(arr)) continue;
        for (const p of arr) if (p && p.name) p.name = playerKoFix(p.name);
      }
    }
  }
  const ui = d.upcomingInfo || null;
  const L = ui && ui.leaders;
  if (L) {
    for (const side of ['home', 'away']) {
      const rows = L[side] && L[side].rows;
      if (Array.isArray(rows)) for (const r of rows) if (r && r.player) r.player = playerKoFix(r.player);
    }
  }
  const inj = ui && ui.env && ui.env.injuries;
  if (inj) {
    for (const side of ['home', 'away']) {
      const arr = inj[side];
      if (Array.isArray(arr)) for (const x of arr) { if (x && x.name) x.name = playerKoFix(x.name); if (x && x.player) x.player = playerKoFix(x.player); }
    }
  }
}
// v3.3.58 — 시드니 vs 브리즈번: 확인된 감독 성향 메모·종합 승부 포인트만 편집 보강으로 남긴다
//   (승률·날씨·확률 분포·예상 점수 같은 수치는 전부 agency_info.json preview 실시간 값)
const PREVIEW_EDITORIAL = {
  'espn-fbl-401892106': {
    coaches: {
      '패트릭 키스노르보': '센터백 출신으로 수비 조직력과 실점 억제에 강점이 뚜렷한 지도자입니다(2026년 5월 3년 계약, 올 시즌 9경기 8실점). 4-2-3-1로 볼 점유와 압박을 유지하며 실점을 줄이고 1~2골을 지켜내는 색깔이 강합니다.',
      '마이클 발카니스': '유스 육성과 조직적 수비를 강조하는 지도자로 3-5-2로 중원을 두텁게 세우는 끈적한 운영을 택합니다(올 시즌 8경기 8득 9실). 최근 2연패와 3일 휴식 원정이라 라인을 올리기보다 버티기·역습에 무게를 둘 가능성이 높습니다.',
    },
    points: [
      '맑고 쾌적한 조건 덕분에 홈팀 시드니의 패스 전개와 키스노르보식 압박이 그대로 살아나기 유리한 환경입니다. 반면 브리즈번은 3일 휴식 원정에 최근 2연패로 수비 집중력부터 세워야 하고, 바람 탓에 롱볼 정확도가 떨어지면 역습이 더 무뎌질 수 있습니다.',
      '두 감독 모두 수비 안정을 중시하고 최근 맞대결도 2경기 연속 0:0(최근 20경기 12/20 저득점)이었던 만큼, 난타전보다는 시드니가 점유로 압박하며 1~2골 차로 풀어가는 저득점 승부에 가깝습니다.',
    ],
  },
};
function agencyPreviewOf(m) {
  const ag = agencyInfoOf(m);
  const pv = ag && ag.preview && typeof ag.preview === 'object' ? ag.preview : null;
  if (!pv) return null;
  const bars = pv.dist && Array.isArray(pv.dist.bars) ? pv.dist.bars.filter((b) => b && String(b.label || '').trim() && Number.isFinite(Number(b.pct))) : [];
  return bars.length === 3 ? pv : null;
}
function previewDistHtml(pv) {
  const d = (pv && pv.dist) || {};
  const bars = Array.isArray(d.bars) ? d.bars : [];
  if (bars.length !== 3) return '';
  const rows = bars.map((b, i) => {
    const p = Math.max(0, Math.min(100, Math.round(Number(b.pct) || 0)));
    return `<li class="pv-dist-row" data-testid="pv-dist-bar-${i + 1}">
      <span class="pv-dist-lb">${esc(String(b.label || ''))}</span>
      <b class="pv-dist-pct" data-testid="pv-dist-pct-${i + 1}">${p}%</b>
      <span class="pv-dist-track" aria-hidden="true"><i class="pv-dist-fill is-${i + 1}" style="width:${p}%"></i></span>
    </li>`;
  }).join('');
  return `<div class="pv-row pv-dist" data-testid="pv-dist">
      <dt class="pv-rk pv-dist-head"><span>${esc(String(d.title || '총득점 확률 분포'))}</span><em class="pv-dist-exp" data-testid="pv-dist-expected">${esc(String(d.expected || ''))}</em></dt>
      <dd class="pv-rv">
        <ul class="pv-dist-list">${rows}</ul>
      </dd>
    </div>`;
}
// v3.3.59 — 종료 경기 `프리뷰 결과 대조` (3항목 · 100%/67%/33%/불일치)
//   · Google Play 안전: 적중·배당·언오버·핸디캡·프로토 같은 단어 없이 '일치/불일치'만 쓴다
function previewCompareOutcomeOf(winProb) {
  if (!winProb || typeof winProb !== 'object') return '';
  const cands = [['home', Number(winProb.home)], ['draw', winProb.draw == null ? NaN : Number(winProb.draw)], ['away', Number(winProb.away)]]
    .filter((x) => Number.isFinite(x[1]));
  if (!cands.length) return '';
  let best = cands[0];
  for (const c of cands) if (c[1] > best[1]) best = c;
  return best[0];
}
function previewCompareOutcomeLabel(k) {
  return k === 'home' ? '홈 승' : k === 'draw' ? '무승부' : k === 'away' ? '원정 승' : '-';
}
function previewSetsPlayedOf(res, score) {
  const per = res && res.periods;
  if (per && Array.isArray(per.home) && Array.isArray(per.away)) {
    let n = 0;
    for (let i = 0; i < Math.max(per.home.length, per.away.length); i += 1) {
      if (per.home[i] != null || per.away[i] != null) n += 1;
    }
    if (n) return n;
  }
  if (score) {
    const n = Number(score.home) + Number(score.away);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}
function previewCompareTotalOf(m, pv, res) {
  const d = (pv && pv.dist) || {};
  const bars = Array.isArray(d.bars) ? d.bars : [];
  if (bars.length !== 3) return null;
  const sport = m.sport;
  if (d.kind === 'sets') {
    let bestI = 0; let bestP = -1;
    bars.forEach((b, i) => { const p = Number(b.pct) || 0; if (p > bestP) { bestP = p; bestI = i; } });
    const lm = String(bars[bestI].label || '').match(/(\d)\s*세트/);
    const predicted = lm ? Number(lm[1]) : 4;
    const actual = previewSetsPlayedOf(res, res && res.score);
    if (!(actual > 0)) return null;
    return { key: 'total', label: '득점 흐름', preview: `${predicted}세트`, actual: `${actual}세트`, ok: predicted === actual };
  }
  const p2 = Number(bars[1].pct);
  if (!Number.isFinite(p2)) return null;
  const score = res && res.score ? res.score : null;
  if (!score) return null;
  let total;
  if (sport === 'volleyball') {
    // 배구 총득점 = 세트별 득점 합 (score 는 세트 승수라 총득점이 아니다)
    const per = res && res.periods;
    let sum = 0; let used = 0;
    if (per && Array.isArray(per.home) && Array.isArray(per.away)) {
      for (let i = 0; i < Math.max(per.home.length, per.away.length); i += 1) {
        const hv = per.home[i]; const av = per.away[i];
        if (hv != null) { sum += Number(hv) || 0; used += 1; }
        if (av != null) { sum += Number(av) || 0; used += 1; }
      }
    }
    total = used ? sum : NaN;
  } else {
    total = Number(score.home) + Number(score.away);
  }
  if (!Number.isFinite(total)) return null;
  let line = null;
  let previewLow = null;
  const midLabel = String(bars[1].label || '');
  // v3.3.62 — `.5골/점 이하|이상` 라벨: 꼬리 단어가 곧 방향 ('이하'=기준선보다 낮은 저득점 · '이상'=기준선보다 높은 고득점)
  //   · 기준선 L 은 라벨의 숫자 그대로 (구 정수 라벨 `2골 이하` 는 +0.5 라인으로 해석)
  const mDir = midLabel.match(/(\d+(?:\.\d+)?)\s*(?:점|골)\s*(이하|이상)/);
  if (mDir) {
    line = /\./.test(mDir[1]) ? Number(mDir[1]) : Number(mDir[1]) + 0.5;
    previewLow = mDir[2] === '이하';
  }
  if (line == null) return null;
  const actualLow = total < line;
  return { key: 'total', label: '득점 흐름', preview: previewLow ? '저득점 방향' : '고득점 방향', actual: actualLow ? '저득점 방향' : '고득점 방향', ok: previewLow === actualLow };
}
function previewCompareMarginOf(m, pv, res) {
  const sport = m.sport;
  const mb = pv && (pv.marginBand === 'close' || pv.marginBand === 'clear') ? pv.marginBand : '';
  const score = res && res.score ? res.score : null;
  if (!score) return null;
  if (sport === 'volleyball') {
    const sets = previewSetsPlayedOf(res, score);
    if (!(sets > 0)) return null;
    const actualDir = sets >= 5 ? 'close' : 'clear';
    return {
      key: 'margin', label: '점수 차 흐름',
      preview: mb === 'close' ? '접전(5세트)' : mb === 'clear' ? '우세 승리(3~4세트)' : '-',
      actual: sets >= 5 ? '5세트 접전' : `${sets}세트`,
      ok: !!mb && mb === actualDir,
    };
  }
  const diff = Math.abs(Number(score.home) - Number(score.away));
  if (!Number.isFinite(diff)) return null;
  if (sport === 'basketball') {
    const actualDir = diff <= 5 ? 'close' : 'clear';
    return {
      key: 'margin', label: '점수 차 흐름',
      preview: mb === 'close' ? '접전(5점 차 이하)' : mb === 'clear' ? '여유 우세(6점 차 이상)' : '-',
      actual: `${diff}점 차`, ok: !!mb && mb === actualDir,
    };
  }
  const actualDir = diff <= 1 ? 'close' : 'clear';
  return {
    key: 'margin', label: '점수 차 흐름',
    preview: mb === 'close' ? '접전(1골 차 이하)' : mb === 'clear' ? '여유 우세(2골 차 이상)' : '-',
    actual: diff === 0 ? '무승부(0골 차)' : `${diff}골 차`, ok: !!mb && mb === actualDir,
  };
}
function previewResultCompare(m, pv) {
  if (!m || !pv) return null;
  if ((m.status || '') !== 'finished') return null; // 진행 중·예정 경기에는 대조 카드 없음
  const res = m.result && typeof m.result === 'object' ? m.result : null;
  const score = res && res.score ? res.score : (m.score && typeof m.score === 'object' ? m.score : null);
  if (!score || !Number.isFinite(Number(score.home)) || !Number.isFinite(Number(score.away))) return null;
  const resultObj = res && res.score ? res : { ...(res || {}), score };
  const items = [];
  const pOut = previewCompareOutcomeOf(pv.winProb);
  const sh = Number(score.home); const sa = Number(score.away);
  const aOut = sh > sa ? 'home' : sh < sa ? 'away' : 'draw';
  if (pOut) items.push({ key: 'flow', label: '경기 흐름', preview: previewCompareOutcomeLabel(pOut), actual: previewCompareOutcomeLabel(aOut), ok: pOut === aOut });
  const tItem = previewCompareTotalOf(m, pv, resultObj);
  if (tItem) items.push(tItem);
  const mItem = previewCompareMarginOf(m, pv, resultObj);
  if (mItem) items.push(mItem);
  if (!items.length) return null;
  const matched = items.filter((x) => x.ok).length;
  const total = items.length;
  let badge = '불일치'; let badgeKey = 'none';
  if (matched === total) { badge = '100% 일치'; badgeKey = 'full'; }
  else if (matched === 0) { badge = '불일치'; badgeKey = 'none'; }
  else { badge = `${Math.round((matched / total) * 100)}% 일치`; badgeKey = `p${Math.round((matched / total) * 100)}`; }
  return { items, matched, total, badge, badgeKey };
}
function previewResultCompareHtml(m, pv) {
  const cmp = previewResultCompare(m, pv);
  if (!cmp) return '';
  // v3.3.60 — 라벨 '실제'→'결과' · 전 행 고정 그리드(항목명 78px | 프리뷰·결과 2열 38px+값 | 상태 배지 56px)로 시작 x좌표 일치
  const rows = cmp.items.map((it) => `<li class="pv-cmp-item ${it.ok ? 'is-ok' : 'is-no'}" data-testid="pv-compare-${it.key}" data-ok="${it.ok ? '1' : '0'}">
      <span class="pv-cmp-k">${esc(it.label)}</span>
      <div class="pv-cmp-vs">
        <span class="pv-cmp-v is-pv"><span class="pv-cmp-lb">프리뷰</span><b>${esc(it.preview)}</b></span>
        <span class="pv-cmp-v is-ac"><span class="pv-cmp-lb">결과</span><b>${esc(it.actual)}</b></span>
      </div>
      <em class="pv-cmp-res">${it.ok ? '일치' : '불일치'}</em>
    </li>`).join('');
  return `<section class="card pv-card pv-compare" data-testid="pv-result-compare" data-badge="${esc(cmp.badgeKey)}" data-matched="${cmp.matched}" data-total="${cmp.total}">
    <div class="card-head"><h2>프리뷰 결과 확인</h2><span class="pv-cmp-badge is-${esc(cmp.badgeKey)}" data-testid="pv-compare-badge">${esc(cmp.badge)}</span></div>
    <ul class="pv-cmp-list">${rows}</ul>
  </section>`;
}
function matchPreviewAgencyHtml(m, pv) {
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  const hn = h.short || h.name || '홈팀';
  const an = a.short || a.name || '원정팀';
  const title = `${h.name || hn} vs ${a.name || an}`;
  const leagueName = String(m.leagueName || '');
  const when = m.kickoff ? `${fmtDate(m.kickoff)} ${fmtTime(m.kickoff)}` : '';
  const meta = [leagueName, when, m.venue || ''].filter((x) => x && String(x).trim()).join(' · ');
  const ed = PREVIEW_EDITORIAL[m.id] || null;
  const facts = (Array.isArray(pv.facts) ? pv.facts : []).map((f, i) => `<li class="pv-fact" data-testid="pv-fact-${i + 1}"><span class="pv-fk">${esc(String(f.k || ''))}</span><span class="pv-fv">${esc(String(f.v || ''))}</span></li>`).join('');
  let points = Array.isArray(pv.points) ? pv.points.slice() : [];
  if (ed && Array.isArray(ed.points)) points = points.concat(ed.points);
  const pointsHtml = points.map((t, i) => `<p class="pv-point" data-testid="pv-point-text-${i + 1}">${esc(String(t))}</p>`).join('');
  const wx = pv.weather && typeof pv.weather === 'object' ? pv.weather : null;
  const weatherHtml = wx && (wx.forecast || wx.body)
    ? `<section class="card pv-card" data-testid="pv-weather">
    <div class="card-head"><h2>날씨 변수</h2></div>
    <div class="pv-wx">
      <span class="pv-wk">킥오프 예보</span>
      <p class="pv-wv" data-testid="pv-weather-forecast">${esc(String(wx.forecast || ''))}</p>
    </div>
    ${wx.body ? `<p class="pv-point pv-wx-body" data-testid="pv-weather-body">${esc(String(wx.body))}</p>` : ''}
  </section>` : '';
  const coaches = Array.isArray(pv.coaches) ? pv.coaches : [];
  const coachItems = coaches.map((c, i) => {
    let body = String((c && c.body) || '');
    if (ed && ed.coaches) for (const nm of Object.keys(ed.coaches)) if (String((c && c.name) || '').includes(nm)) body = ed.coaches[nm];
    return `<li class="pv-coach" data-testid="pv-coach-${i + 1}"><strong class="pv-coach-name">${esc(String((c && c.name) || ''))}</strong>${body ? `<p class="pv-coach-body">${esc(body)}</p>` : ''}</li>`;
  }).join('');
  const coachesHtml = coachItems
    ? `<section class="card pv-card" data-testid="pv-coaches">
    <div class="card-head"><h2>감독 매치업</h2></div>
    <ul class="pv-coaches">${coachItems}</ul>
  </section>` : '';
  const win = pv.winProb && Number.isFinite(Number(pv.winProb.home)) && Number.isFinite(Number(pv.winProb.away)) ? pv.winProb : null;
  const wh = win ? Math.max(0, Math.min(100, Number(win.home))) : 0;
  const wa = win ? Math.max(0, Math.min(100, Number(win.away))) : 0;
  const wd = win && win.draw !== null && win.draw !== undefined && Number.isFinite(Number(win.draw)) ? Number(win.draw) : null;
  const segs = win ? `<span class="pv-seg is-home" style="width:${wh}%"></span>${wd != null ? `<span class="pv-seg is-draw" style="width:${Math.max(0, Math.min(100, wd))}%"></span>` : ''}<span class="pv-seg is-away" style="width:${wa}%"></span>` : '';
  const probText = win
    ? `${hn} 승 ${pct1(wh)}%${wd != null ? ` · 무승부 ${pct1(wd)}%` : ''} · ${an} 승 ${pct1(wa)}%`
    : '';
  const flow = String(pv.flow || '').trim();
  const cmpHtml = previewResultCompareHtml(m, pv);
  return `<section class="card pv-card pv-hero" data-testid="preview-draft">
    <div class="card-head"><h2><span class="mi-head-ico">${ico('doc', 15)}</span>팀룩 V2 자체 분석 엔진</h2><span class="sub">V2 엔진</span></div>
    <h3 class="pv-title" data-testid="pv-title">${esc(title)}</h3>
    <p class="pv-meta" data-testid="pv-meta">${esc(meta)}</p>
    <div class="pv-glance">
      <span class="pv-label">한눈에 보기</span>
      <p class="pv-summary" data-testid="pv-summary">${esc(String(pv.summary || ''))}</p>
    </div>
  </section>
  ${cmpHtml}
  ${previewOddsHtml(m)}
  ${facts ? `<section class="card pv-card" data-testid="pv-facts">
    <div class="card-head"><h2>체크 포인트</h2></div>
    <ul class="pv-facts">${facts}</ul>
  </section>` : ''}
  ${weatherHtml}
  ${coachesHtml}
  ${pointsHtml ? `<section class="card pv-card" data-testid="pv-point">
    <div class="card-head"><h2>종합 승부 포인트</h2></div>
    ${pointsHtml}
  </section>` : ''}
  <section class="card pv-card" data-testid="pv-bottom">
    <div class="card-head"><h2>하단 요약</h2></div>
    <dl class="pv-rows">
      ${flow ? `<div class="pv-row" data-testid="pv-flow"><dt class="pv-rk">예상 흐름</dt><dd class="pv-rv">${esc(flow)}</dd></div>` : ''}
      ${win ? `<div class="pv-row" data-testid="pv-model"><dt class="pv-rk">참고 승률 모델</dt><dd class="pv-rv">
        <div class="pv-prob" data-testid="pv-prob-model">
          <div class="pv-prob-bar" aria-hidden="true">${segs}</div>
          <p class="pv-prob-txt" data-testid="pv-prob-text">${esc(probText)}</p>
        </div>
      </dd></div>` : ''}
      ${previewDistHtml(pv)}
      <div class="pv-row" data-testid="pv-absence"><dt class="pv-rk">결장·부상</dt><dd class="pv-rv">${esc(String(pv.absence || '공식 부상자 데이터 수집중'))}</dd></div>
    </dl>
    <p class="pv-note" data-testid="pv-note">${esc(String(pv.note || '확정 라인업·부상자 명단은 경기 시작 전 공식 확인 시 자동 반영됩니다.'))}</p>
  </section>
  ${previewDisclaimerHtml()}`;
}

// v3.3.57 — `프리뷰` 탭 맨 하단 공통 고지 (회원이 볼 수 있게 명시 · 이모지 0건 · 배당·픽·금지어 0건)
const PREVIEW_DISCLAIMER_TEXT = '팀룩 프리뷰는 팀룩 자체 분석 엔진 데이터를 바탕으로 제공되며, 실제 경기 결과나 이용자의 판단과 다를 수 있습니다. 참고용으로 활용해 주세요.';
function previewDisclaimerHtml() {
  return `<p class="pv-disclaimer" data-testid="pv-disclaimer" role="note">${esc(PREVIEW_DISCLAIMER_TEXT)}</p>`;
}

// v3.3.25 — `프리뷰` 탭(옛 `라인업` 탭 자리)
// v3.3.58 — agency_info.json 에 preview(V2 실제 분석)가 있으면 전 종목 공통 프리뷰 카드로 렌더, 없으면 빈 카드 + 안내
function matchPreviewPlaceholderHtml(m) {
  const pv = agencyPreviewOf(m);
  if (pv) return matchPreviewAgencyHtml(m, pv);
  const h = TEAMS[m.homeId] || {};
  const a = TEAMS[m.awayId] || {};
  return `<section class="card preview-placeholder" data-testid="preview-placeholder">
    <div class="card-head"><h2><span class="mi-head-ico">${ico('doc', 15)}</span>프리뷰</h2><span class="sub">${esc(h.short || h.name || '')} · ${esc(a.short || a.name || '')}</span></div>
    <p class="preview-empty" data-testid="preview-empty">프리뷰 준비 중입니다.</p>
  </section>
  ${previewDisclaimerHtml()}`;
}

// v3.2.3 — LIVE 경기의 실제 팀 통계·주요 기록이 있을 때만 경기 정보 아래에 덧붙인다 (없으면 아무것도 표시하지 않음)
function matchInfoLiveExtraHtml(m, sim) {
  const leaders = detailLeadersHtml(m);
  const rows = realStatsRows(m);
  const leadersCard = leaders
    ? `<section class="card" data-testid="v3-analysis-leaders"><div class="card-head"><h2>주요 기록</h2><span class="sub">경기 기록</span></div>${leaders}</section>`
    : '';
  const statsCard = rows.length
    ? `<section class="card v3-stats-card" data-testid="v3-analysis-stats"><div class="card-head"><h2>세부 경기 기록</h2><span class="sub">진행 중</span></div><div class="stats-wrap" id="statsBody" data-testid="live-stats">${statRowsHtml(rows)}</div></section>`
    : '';
  return `${leadersCard}${statsCard}`;
}

// ── 경기방 · 승부 예상 탭 ─────────────────────────────────────────────────────
function defaultScoreOf(sport) {
  if (sport === 'basketball') return { h: 88, a: 82 };
  if (sport === 'volleyball') return { h: 3, a: 1 };
  if (sport === 'baseball') return { h: 5, a: 3 };
  if (sport === 'hockey') return { h: 3, a: 2 };
  return { h: 2, a: 1 };
}
function scoreMaxOf(sport) {
  if (sport === 'basketball') return 199;
  if (sport === 'volleyball') return 9;
  if (sport === 'baseball') return 49;
  if (sport === 'hockey') return 19;
  return 15;
}
function predictDraftOf(m) {
  let d = ui.predictDraft[m.id];
  if (!d) {
    const mine = myPredictionOf(m.id);
    // v3.2.0 — 승리 폭(핸디캡 성격) UI 제거 · 기존 저장값은 읽기만 하고 쓰지 않는다(로컬 데이터 호환)
    if (mine) d = { pick: mine.pick, h: mine.h, a: mine.a, reason: mine.reason || '', flow: mine.flow || null };
    else {
      const sc = defaultScoreOf(m.sport);
      d = { pick: 'home', h: sc.h, a: sc.a, reason: '', flow: null };
    }
    ui.predictDraft[m.id] = d;
  }
  if (m.sport !== 'football' && d.pick === 'draw') d.pick = 'home';
  // v3.2.0 — 총 득점 흐름만 유지 (승리 폭 없음)
  if (!['low', 'high'].includes(d.flow)) d.flow = null;
  return d;
}
// v3.2.0 — 총 득점 흐름 태그 (선택한 값만 표시 · inner: 카드 span / 시트 em)
function predictExtraTagsHtml(sport, src, testPrefix, inner = 'span') {
  const list = [];
  if (src && src.flow) {
    const t = flowTagOf(sport, src.flow);
    if (t) list.push(`<${inner} class="v3-atag flow" data-testid="${testPrefix}-flow">${esc(t)}</${inner}>`);
  }
  return list.length ? `<span class="v3-atags" data-testid="${testPrefix}-tags">${list.join('')}</span>` : '';
}
function predictFormHtml(m, draft, mine) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const hasDraw = m.sport === 'football';
  const flowOpts = flowOptionsOf(m.sport);
  const submitLabel = mine ? '예상 수정' : '예상 등록';
  return `<section class="card v3-my-pred" data-testid="v3-predict-form">
    <div class="card-head"><h2>내 승부 예상</h2><span class="v3-pill">무료 · 종료 후 자동 채점</span></div>
    <form data-form="predict" data-match="${esc(m.id)}" data-sport="${esc(m.sport)}" autocomplete="off">
      <div class="v3-pick-row" role="group" aria-label="승부 예상 선택">
        <button class="v3-pick-btn ${draft.pick === 'home' ? 'active' : ''}" type="button" data-act="v3-pick" data-pick="home" aria-pressed="${draft.pick === 'home'}" data-testid="v3-pick-home">${esc(h.short)} 승</button>
        ${hasDraw ? `<button class="v3-pick-btn ${draft.pick === 'draw' ? 'active' : ''}" type="button" data-act="v3-pick" data-pick="draw" aria-pressed="${draft.pick === 'draw'}" data-testid="v3-pick-draw">무승부</button>` : ''}
        <button class="v3-pick-btn ${draft.pick === 'away' ? 'active' : ''}" type="button" data-act="v3-pick" data-pick="away" aria-pressed="${draft.pick === 'away'}" data-testid="v3-pick-away">${esc(a.short)} 승</button>
      </div>
      <div class="v3-score-row">
        <span class="v3-score-lbl">예상 스코어</span>
        <div class="v3-score-box" data-testid="v3-score-box">
          <span class="v3-score-side">
            <button class="v3-step" type="button" data-act="v3-score" data-side="home" data-delta="-1" aria-label="홈 점수 줄이기" data-testid="v3-score-home-minus">${ico('minus', 13)}</button>
            <b class="v3-score-num" data-testid="v3-score-home">${draft.h}</b>
            <button class="v3-step" type="button" data-act="v3-score" data-side="home" data-delta="1" aria-label="홈 점수 늘리기" data-testid="v3-score-home-plus">${ico('plus', 13)}</button>
          </span>
          <span class="v3-score-colon">:</span>
          <span class="v3-score-side">
            <button class="v3-step" type="button" data-act="v3-score" data-side="away" data-delta="-1" aria-label="원정 점수 줄이기" data-testid="v3-score-away-minus">${ico('minus', 13)}</button>
            <b class="v3-score-num" data-testid="v3-score-away">${draft.a}</b>
            <button class="v3-step" type="button" data-act="v3-score" data-side="away" data-delta="1" aria-label="원정 점수 늘리기" data-testid="v3-score-away-plus">${ico('plus', 13)}</button>
          </span>
        </div>
      </div>
      <!-- v3.2.0 — 총 득점 흐름만 (승리 폭 칩 제거) -->
      <div class="v3-extra-grid">
        <div class="v3-extra-group" data-testid="v3-flow-group" data-disabled="0">
          <div class="v3-extra-head"><span class="v3-extra-lbl">총 득점 흐름</span><span class="v3-extra-opt" data-testid="v3-flow-hint">선택</span></div>
          <div class="v3-extra-chips" role="group" aria-label="총 득점 흐름 선택">
            ${flowOpts.map((o) => { const on = draft.flow === o.value; return `<button class="v3-xchip ${on ? 'active' : ''}" type="button" data-act="v3-flow" data-val="${esc(o.value)}" aria-pressed="${on}" data-testid="v3-flow-${esc(o.value)}">${esc(o.label)}</button>`; }).join('')}
          </div>
        </div>
      </div>
      <input class="v3-reason-input" id="v3ReasonInput" name="reason" type="text" maxlength="60" value="${esc(draft.reason || '')}" placeholder="예상 이유 한 줄 남기기 (링크·광고 자동 차단)" aria-label="예상 이유" data-testid="v3-reason-input">
      <!-- v3.0.2 — 승부 예상 PNG 공유 카드 제거: 예상 등록/수정 버튼 하나만 풀폭 -->
      <div class="v3-act-row solo">
        <button class="btn navy v3-submit-btn" type="submit" data-testid="v3-predict-submit">${submitLabel}</button>
      </div>
    </form>
  </section>`;
}
function myLivePredCardHtml(m, mine) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const initial = String(state.nickname || '?').trim().charAt(0) || '?';
  return `<article class="v3-pred-card mine" data-testid="v3-my-pred-card">
    <div class="v3-pred-top">
      <span class="v3-avatar-sm mine" aria-hidden="true" data-testid="my-pred-avatar"${myAvatarAttrs()}>${myAvatarInner(28)}</span>
      <strong class="v3-pred-name">${esc(state.nickname)}</strong>
      <span class="v3-my-tag">내 예상</span>
      <span class="v3-pred-state" data-testid="v3-my-pred-state">진행중 · 종료 후 자동 채점</span>
      <button class="v3-follow-btn" type="button" data-act="v3-edit-predict" data-testid="v3-edit-predict">${ico('edit', 12)} 수정</button>
    </div>
    <div class="v3-pred-pick"><span class="v3-pick-pill ${esc(mine.pick)}">${esc(pickLabel(mine.pick, h.short, a.short))} (${mine.h}:${mine.a})</span>${predictExtraTagsHtml(m.sport, mine, 'v3-my-pred')}</div>
    <p class="v3-pred-reason">${esc(mine.reason || '이유 없이 등록한 예상')}</p>
  </article>`;
}
function myGradedCardHtml(m, mine, resultScore, graded) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  return `<article class="v3-pred-card mine graded ${graded || ''}" data-testid="v3-my-graded-card" data-result="${graded || 'none'}">
    <div class="v3-pred-top">
      <span class="v3-avatar-sm mine" aria-hidden="true" data-testid="my-graded-avatar"${myAvatarAttrs()}>${myAvatarInner(28)}</span>
      <strong class="v3-pred-name">${esc(state.nickname)}</strong>
      <span class="v3-my-tag">내 예상</span>
      <span class="v3-grade-badge ${graded || 'live'}" data-testid="v3-my-grade">${graded === 'hit' ? '적중 ✓' : graded === 'miss' ? '빗나감' : '진행중'}</span>
    </div>
    <div class="v3-pred-pick"><span class="v3-pick-pill ${esc(mine.pick)}">${esc(pickLabel(mine.pick, h.short, a.short))} (${mine.h}:${mine.a}) 예상</span>${predictExtraTagsHtml(m.sport, mine, 'v3-my-graded')}<span class="v3-actual">실제 결과 <b>${resultScore ? `${resultScore.home} : ${resultScore.away}` : '-'}</b></span></div>
    <p class="v3-pred-reason">${esc(mine.reason || '이유 없이 등록한 예상')}</p>
  </article>`;
}
function predCardHtml(m, p, finished) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const fan = p.fan || fanById(v3Fans(), p.fanId) || { id: p.fanId, name: '회원', initial: '?', color: '#1B3B6F', hitRate: 0, streak: 0, fans: 0 };
  const following = (state.v3.following || []).includes(fan.id);
  const isFan = (state.v3.fanOf || []).includes(fan.id);
  const liked = (state.likedIds || []).includes(p.id);
  const likesShown = p.likes + (liked ? 1 : 0);
  const grade = p.grade || null;
  return `<article class="v3-pred-card" data-fan="${esc(fan.id)}" data-pick="${esc(p.pick)}" data-testid="v3-pred-card-${esc(fan.id)}">
    <div class="v3-pred-top">
      <span class="v3-avatar-sm" style="background:${esc(fan.color)}" aria-hidden="true">${esc(fan.initial)}</span>
      <a class="v3-pred-fanlink" href="#/fan/${esc(fan.id)}" data-testid="v3-pred-fanlink-${esc(fan.id)}">${esc(fan.name)}</a>
      <span class="v3-verified" aria-hidden="true">${ico('check', 10)}</span>
      <span class="v3-pred-meta" data-testid="v3-pred-meta-${esc(fan.id)}">적중률 ${fan.hitRate}%${fan.streak >= 2 ? ` · ${fan.streak}연승` : ''}</span>
      <button class="v3-follow-btn ${following ? 'on' : ''}" type="button" data-act="v3-follow" data-fan="${esc(fan.id)}" aria-pressed="${following}" data-testid="v3-follow-${esc(fan.id)}">${following ? '팔로잉' : '팔로우'}</button>
    </div>
    <div class="v3-pred-pick">
      <span class="v3-pick-pill ${esc(p.pick)}">${esc(pickLabel(p.pick, h.short, a.short))} (${p.h}:${p.a})</span>
      ${finished && grade ? `<span class="v3-grade ${esc(grade)}">${grade === 'hit' ? '적중 ✓' : '빗나감'}</span>` : ''}
    </div>
    <p class="v3-pred-reason">${esc(p.reason)}</p>
    <div class="v3-pred-actions">
      <button class="v3-like-btn ${liked ? 'on' : ''}" type="button" data-act="v3-like" data-id="${esc(p.id)}" data-base="${p.likes}" aria-pressed="${liked}" data-testid="v3-like-${esc(fan.id)}">${ico(liked ? 'heartFill' : 'heart', 14)} <b>${likesShown}</b></button>
      <button class="v3-fan-btn ${isFan ? 'on' : ''}" type="button" data-act="v3-fan" data-fan="${esc(fan.id)}" aria-pressed="${isFan}" data-testid="v3-fan-${esc(fan.id)}">${isFan ? '가입됨 ✓' : '팬가입'}</button>
      <button class="v3-report-btn" type="button" data-act="open-report" data-kind="pred" data-target="${esc(fan.id)}" data-text="${esc(p.reason)}" data-testid="v3-report-${esc(fan.id)}">신고</button>
    </div>
  </article>`;
}
// v3.0.8 — 랭킹 TOP 회원 픽 (예정 경기방 승부 예상 탭): 적중률순 랭킹 상위 5명의 이 경기 예상
function topFanPicksHtml(m, picks) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const cards = picks
    .map((p) => {
      const fan = fanById(v3Fans(), p.fanId);
      if (!fan) return '';
      const isFan = (state.v3.fanOf || []).includes(fan.id);
      const fTag = flowTagOf(m.sport, p.flow);
      return `<article class="v3-pred-card topick" data-fan="${esc(fan.id)}" data-rank="${p.rank}" data-pick="${esc(p.pick)}" data-flow="${esc(p.flow || '')}" data-testid="v3-topick-${esc(fan.id)}">
        <div class="v3-pred-top">
          <span class="v3-topick-rank" data-testid="v3-topick-rank-${esc(fan.id)}" aria-label="랭킹 ${p.rank}위">${p.rank}</span>
          <a class="v3-avatar-sm topick-ava" href="#/fan/${esc(fan.id)}" style="background:${esc(fan.color)}" aria-label="${esc(fan.name)} 예상 프로필" data-testid="v3-topick-ava-${esc(fan.id)}">${esc(fan.initial)}</a>
          <a class="v3-pred-fanlink" href="#/fan/${esc(fan.id)}" data-testid="v3-topick-name-${esc(fan.id)}">${esc(fan.name)}</a>
          <button class="v3-fan-btn ${isFan ? 'on' : ''}" type="button" data-act="v3-fan" data-fan="${esc(fan.id)}" aria-pressed="${isFan}" data-testid="v3-topick-fanbtn-${esc(fan.id)}">${isFan ? '가입됨 ✓' : '팬가입'}</button>
        </div>
        <div class="v3-topick-badges">
          <span class="v3-topick-badge hit" data-testid="v3-topick-hit-${esc(fan.id)}">적중률 ${fan.hitRate}%</span>
          <span class="v3-topick-badge streak" data-testid="v3-topick-streak-${esc(fan.id)}">${fan.streak}연승</span>
        </div>
        <div class="v3-pred-pick">
          <span class="v3-pick-pill ${esc(p.pick)}" data-testid="v3-topick-pick-${esc(fan.id)}">${esc(pickLabel(p.pick, h.short, a.short))} (${p.h}:${p.a})</span>
          <span class="v3-atags v3-topick-tags" data-testid="v3-topick-tags-${esc(fan.id)}">
            <span class="v3-atag flow" data-testid="v3-topick-flow-${esc(fan.id)}">${esc(fTag)}</span>
          </span>
        </div>
        <p class="v3-pred-reason" data-testid="v3-topick-reason-${esc(fan.id)}">${esc(p.reason)}</p>
      </article>`;
    })
    .join('');
  return `<section class="v3-topicks" data-testid="v3-top-picks" data-count="${picks.length}">
      <div class="v3-list-head">
        <h2>랭킹 TOP 회원 예상</h2>
        <a class="v3-rank-link" href="#/ranking" data-testid="v3-top-picks-rank-link">팬 랭킹 · TOP 100 ${ico('chevron', 12)}</a>
      </div>
      <div class="v3-pred-cards v3-topick-cards" data-testid="v3-top-pick-cards">${cards || '<div class="empty-card v3-topick-empty" data-testid="v3-top-picks-empty">아직 집계된 회원 픽이 없습니다.</div>'}</div>
    </section>`;
}
function predictPanelHtml(m, sim, opts = {}) {
  const finished = !!opts.finished;
  // v3.1.0 — 실데이터 예정 경기는 내 예상 폼만 (지어낸 회원 예상·TOP 픽은 실회원 연동 전까지 보여 주지 않는다)
  if (m.real && !finished) return realPredictPanelHtml(m);
  const mine = myPredictionOf(m.id);
  const resultScore = finished ? finishedScoreOf(m) : null;
  const graded = mine && resultScore ? gradePick(m.sport, mine.pick, resultScore.home, resultScore.away) : null;
  const sort = ['hit', 'popular', 'latest'].includes(state.ui.v3PredSort) ? state.ui.v3PredSort : 'hit';
  // v3.0.8 — 랭킹 TOP 회원 픽(적중률순 상위 5명)은 예정 경기 승부 예상 탭에만 — 관심 많은 팬 예상 목록과 회원 중복 0
  const topPicks = finished ? [] : buildTopFanPicks(m, v3Fans(), 5);
  const topIds = new Set(topPicks.map((p) => p.fanId));
  const cards = buildPredictions(m, v3Fans())
    .filter((p) => !topIds.has(p.fanId))
    .map((p) => ({
      ...p,
      fan: fanById(v3Fans(), p.fanId),
      grade: finished && resultScore ? gradePick(m.sport, p.pick, resultScore.home, resultScore.away) : null,
    }));
  if (sort === 'popular') cards.sort((x, y) => y.likes - x.likes);
  else if (sort === 'latest') cards.sort((x, y) => x.minutesAgo - y.minutesAgo);
  else cards.sort((x, y) => (y.fan ? y.fan.hitRate : 0) - (x.fan ? x.fan.hitRate : 0));
  const mineCard = finished
    ? mine
      ? myGradedCardHtml(m, mine, resultScore, graded)
      : '<div class="v3-pred-none" data-testid="v3-my-pred-none">이 경기에는 내 예상 기록이 없어요.</div>'
    : mine
      ? myLivePredCardHtml(m, mine)
      : '';
  return `
  <div class="v3-predict-wrap" data-testid="v3-predict-panel" data-finished="${finished ? '1' : '0'}">
    <div class="v3-predict-topline"><span class="v3-free">100% 무료 승부 예상 · 칭호·배지 명예 시스템</span><a class="v3-rank-link" href="#/ranking" data-testid="predict-rank-link">팬 랭킹 · TOP 100 ${ico('chevron', 12)}</a></div>
    ${finished ? '' : predictFormHtml(m, predictDraftOf(m), mine)}
    ${finished ? '' : topFanPicksHtml(m, topPicks)}
    <section class="v3-pred-list" data-testid="v3-pred-list">
      <div class="v3-list-head">
        <h2>관심 많은 팬 예상</h2>
        <div class="v3-sort" role="group" aria-label="예상 정렬" data-testid="v3-pred-sort">
          ${[['hit', '적중률순'], ['popular', '인기순'], ['latest', '최신순']].map(([id, label]) => `<button class="v3-sort-chip ${sort === id ? 'active' : ''}" type="button" data-act="v3-predict-sort" data-sort="${id}" aria-pressed="${sort === id}" data-testid="v3-sort-${id}">${label}</button>`).join('')}
        </div>
      </div>
      <div class="v3-pred-cards" data-testid="v3-pred-cards" data-count="${cards.length}">
        ${mineCard}
        ${cards.map((p) => predCardHtml(m, p, finished)).join('')}
        ${!cards.length && !mineCard ? '<div class="empty-card" data-testid="v3-pred-empty">아직 다른 회원의 예상이 없습니다.</div>' : ''}
      </div>
    </section>
  </div>`;
}
function realPredictPanelHtml(m) {
  const mine = myPredictionOf(m.id);
  return `
  <div class="v3-predict-wrap" data-testid="v3-predict-panel" data-finished="0" data-real="1">
    <div class="v3-predict-topline"><span class="v3-free">100% 무료 승부 예상 · 칭호·배지 명예 시스템</span><a class="v3-rank-link" href="#/ranking" data-testid="predict-rank-link">팬 랭킹 · TOP 100 ${ico('chevron', 12)}</a></div>
    ${predictFormHtml(m, predictDraftOf(m), mine)}
    ${mine ? `<section class="v3-pred-list" data-testid="v3-pred-list"><div class="v3-list-head"><h2>내 예상</h2></div><div class="v3-pred-cards" data-testid="v3-pred-cards" data-count="1">${myLivePredCardHtml(m, mine)}</div></section>` : ''}
    ${topFanPicksHtml(m, buildTopFanPicks(m, v3Fans(), 5))}
    <div class="empty-card real-pred-note" data-testid="real-pred-note">다른 회원들의 예상은 실회원 기능이 열리면 표시됩니다. 지금은 내 예상만 이 기기에 저장돼요.</div>
  </div>`;
}
function handlePredictSubmit(form) {
  const matchId = form.dataset.match;
  const m = MATCH_MAP[matchId];
  if (!m) return;
  const d = predictDraftOf(m);
  const reasonEl = form.querySelector('.v3-reason-input');
  const reasonRaw = (reasonEl ? reasonEl.value : d.reason || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  d.reason = reasonRaw;
  const spam = spamCheck(reasonRaw);
  if (!spam.ok) {
    shell.dataset.spamBlocked = String(Number(shell.dataset.spamBlocked || 0) + 1);
    toast(`등록 차단 · ${spam.message}`);
    return;
  }
  const pick = m.sport === 'football' ? d.pick : d.pick === 'draw' ? 'home' : d.pick;
  if (!['home', 'draw', 'away'].includes(pick)) return;
  // v3.0.8 — 승부 예상은 경기 시작 전(예정 경기)에만 등록·수정할 수 있다
  if (m.status !== 'upcoming' || effectiveStatus(m) !== 'upcoming') {
    toast('예정된 경기에서만 승부 예상을 남길 수 있어요');
    return;
  }
  const max = scoreMaxOf(m.sport);
  const h = Math.max(0, Math.min(max, Math.round(Number(d.h) || 0)));
  const a = Math.max(0, Math.min(max, Math.round(Number(d.a) || 0)));
  const had = !!myPredictionOf(matchId);
  const now = Date.now();
  // v3.2.0 — 총 득점 흐름만 저장 (승리 폭 제거)
  const flow = ['low', 'high'].includes(d.flow) ? d.flow : null;
  state.v3.predicts[matchId] = { pick, h, a, reason: reasonRaw, flow, at: had ? state.v3.predicts[matchId].at : now, updatedAt: now };
  saveState();
  // v3.0.2 — 예상을 새로 올리면 새 팬이 내 팬클럽에 가입 (끈 항목이면 생성 안 됨)
  if (!had) simulateNewFan();
  rerenderKeepScroll();
  toast(had ? '승부 예상을 수정했어요' : '승부 예상을 등록했어요 · 종료 후 자동 채점');
}

// ── 공유 카드 (Canvas PNG) ───────────────────────────────────────────────────
function buildShareCardCanvas({ headline, topLine, bottomLine }) {
  const W = 720;
  const H = 420;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0F2140');
  grad.addColorStop(1, '#1B3B6F');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.save();
  g.globalAlpha = 0.07;
  g.fillStyle = '#FFFFFF';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(W - 40 - i * 72, 0);
    g.lineTo(W + 70 - i * 72, 0);
    g.lineTo(W - 170 - i * 72, H);
    g.lineTo(W - 280 - i * 72, H);
    g.closePath();
    g.fill();
  }
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.78)';
  g.font = '600 22px Pretendard, "Noto Sans KR", sans-serif';
  g.fillText(topLine, 44, 72);
  let size = 46;
  g.font = `800 ${size}px Pretendard, "Noto Sans KR", sans-serif`;
  while (g.measureText(headline).width > W - 88 && size > 20) {
    size -= 2;
    g.font = `800 ${size}px Pretendard, "Noto Sans KR", sans-serif`;
  }
  g.fillStyle = '#FFFFFF';
  g.fillText(headline, 44, 212);
  g.fillStyle = '#E5484D';
  g.fillRect(44, 242, 88, 6);
  g.fillStyle = 'rgba(255,255,255,0.74)';
  g.font = '600 20px Pretendard, "Noto Sans KR", sans-serif';
  g.fillText(bottomLine, 44, 326);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.font = '500 15px Pretendard, "Noto Sans KR", sans-serif';
  g.fillText('TEAMLOOK SPORTS · 무료 승부 예상 · 도박 관련 정보 없음', 44, 386);
  const dataUrl = cv.toDataURL('image/png');
  return { dataUrl, text: headline, width: W, height: H };
}
function predictSharePayload(m, draft) {
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const pick = m.sport === 'football' ? draft.pick : draft.pick === 'draw' ? 'home' : draft.pick;
  const pickSuffix = pick === 'draw' ? '무승부 예상' : `${pick === 'home' ? h.short : a.short} 승 예상`;
  return {
    headline: `${h.short} ${draft.h} : ${draft.a} ${a.short} · ${pickSuffix}`,
    topLine: `${state.nickname}의 예상 · ${m.leagueName}`,
    bottomLine: '종료 후 자동 채점 · 무료 승부 예상',
    filename: `teamlook-predict-${m.id}.png`,
    title: '이미지 공유',
  };
}
function openPredictShare(el) {
  const id = el.dataset.match || curMatchId();
  const m = MATCH_MAP[id];
  if (!m) return;
  const d = predictDraftOf(m);
  const pl = predictSharePayload(m, d);
  const card = buildShareCardCanvas({ headline: pl.headline, topLine: pl.topLine, bottomLine: pl.bottomLine });
  ui.lastShareCard = { ...card, filename: pl.filename, kind: 'predict', matchId: m.id };
  shell.dataset.shareCardText = pl.headline;
  openSheet('share', { dataUrl: card.dataUrl, text: pl.headline, subText: pl.topLine, filename: pl.filename, title: pl.title });
}
function fanSharePayload(fan) {
  const hist = buildFanHistory(fan, historyMatches());
  const first = hist[0] || null;
  let headline = `${fan.name}의 예상`;
  let topLine = `${fan.name}의 예상 · ${fan.title}`;
  if (first) {
    const m = MATCH_MAP[first.matchId];
    if (m) {
      const h = TEAMS[m.homeId];
      const a = TEAMS[m.awayId];
      const pickSuffix = first.pick === 'draw' ? '무승부 예상' : `${first.pick === 'home' ? h.short : a.short} 승 예상`;
      headline = `${h.short} ${first.h} : ${first.a} ${a.short} · ${pickSuffix}`;
      topLine = `${fan.name}의 예상 · ${first.leagueName}`;
    }
  }
  return {
    headline,
    topLine,
    bottomLine: `적중률 ${fan.hitRate}% · ${fan.streak}연승 중`,
    filename: `teamlook-fan-${fan.id}.png`,
    title: '내 예상 공유 카드',
  };
}
function openFanShare(fanId) {
  const fan = fanById(v3Fans(), fanId);
  if (!fan) return;
  const pl = fanSharePayload(fan);
  const card = buildShareCardCanvas({ headline: pl.headline, topLine: pl.topLine, bottomLine: pl.bottomLine });
  ui.lastShareCard = { ...card, filename: pl.filename, kind: 'fan', fanId: fan.id };
  shell.dataset.shareCardText = pl.headline;
  openSheet('share', { dataUrl: card.dataUrl, text: pl.headline, subText: pl.topLine, filename: pl.filename, title: pl.title });
}

// ── 팬 예상 프로필 (#/fan/:id) ────────────────────────────────────────────────
function historyMatches() {
  return MATCHES.map((m) => {
    const st = effectiveStatus(m);
    return {
      id: m.id,
      sport: m.sport,
      leagueId: m.leagueId,
      leagueName: m.leagueName,
      homeShort: TEAMS[m.homeId].short,
      awayShort: TEAMS[m.awayId].short,
      status: st,
      score: st === 'finished' ? finishedScoreOf(m) : null,
    };
  });
}
function fanPreviewFromHistory(fan, hist) {
  const first = hist[0] || null;
  const m = first ? MATCH_MAP[first.matchId] : null;
  if (!first || !m) return { leagueName: 'TEAMLOOK', homeShort: '', awayShort: '', h: 0, a: 0, pickSuffix: '', line: `${fan.name}의 예상` };
  const h = TEAMS[m.homeId];
  const a = TEAMS[m.awayId];
  const pickSuffix = first.pick === 'draw' ? '무승부 예상' : `${first.pick === 'home' ? h.short : a.short} 승 예상`;
  return { leagueName: first.leagueName, homeShort: h.short, awayShort: a.short, h: first.h, a: first.a, pickSuffix };
}
function renderFanProfile(fan) {
  const isFollowing = (state.v3.following || []).includes(fan.id);
  const isFan = (state.v3.fanOf || []).includes(fan.id);
  const recTxt = recentRecordText(fan);
  const hist = buildFanHistory(fan, historyMatches());
  const dots = (fan.recent10 || [])
    .map((r) => `<span class="fan-dot ${r}" data-res="${r}" aria-label="${r === 'w' ? '승' : r === 'd' ? '무' : '패'}">${r === 'w' ? '승' : r === 'd' ? '무' : '패'}</span>`)
    .join('');
  return `<div class="fan-page" data-testid="fan-profile" data-fan="${esc(fan.id)}">
    <section class="card fan-head-card">
      <div class="fan-head-top">
        <span class="fan-avatar" style="background:${esc(fan.color)}" data-testid="fan-avatar">${esc(fan.initial)}</span>
        <div class="fan-head-info">
          <strong data-testid="fan-name">${esc(fan.name)}</strong>
          <span data-testid="fan-sub">팔로워 ${fanViewFans(fan)} · ${esc(fan.title)}</span>
        </div>
      </div>
      <div class="fan-head-btns">
        <button class="fan-follow ${isFollowing ? 'on' : ''}" type="button" data-act="v3-follow" data-fan="${esc(fan.id)}" aria-pressed="${isFollowing}" data-testid="fan-follow-btn">${isFollowing ? '팔로잉' : '팔로우'}</button>
        <button class="fan-fanbtn ${isFan ? 'on' : ''}" type="button" data-act="v3-fan" data-fan="${esc(fan.id)}" aria-pressed="${isFan}" data-testid="fan-fan-btn">${isFan ? '가입됨 ✓' : '팬가입'}</button>
      </div>
      <div class="fan-stats" data-testid="fan-stats">
        <div><span>최근 10경기</span><b data-testid="fan-stat-recent">${esc(recTxt)}</b></div>
        <div><span>적중률</span><b data-testid="fan-stat-hit">${fan.hitRate}%</b></div>
        <div><span>현재 연승</span><b class="hot" data-testid="fan-stat-streak">${fan.streak}연승</b></div>
      </div>
      <div class="fan-form">
        <span class="fan-form-label">최근 10경기 결과</span>
        <div class="fan-dots" data-testid="fan-dots">${dots}</div>
      </div>
    </section>

    <div class="fan-sec-head"><h2>최근 예상 기록</h2><span>전체 ${fan.games}경기 · 자동 채점</span></div>
    <div class="fan-hist" data-testid="fan-history">
      ${hist
        .map(
          (h, i) => `<article class="card fan-hist-card ${esc(h.status)}" data-testid="fan-hist-${i}">
        <div class="fan-hist-top"><span class="fan-hist-match">${esc(h.leagueName)} · ${esc(h.matchLabel)}</span><span class="fan-status ${esc(h.status)}" data-testid="fan-hist-status-${i}">${esc(h.statusLabel)}</span></div>
        <div class="fan-hist-mid"><strong>${esc(h.pickText)}${h.actualText ? ` · ${esc(h.actualText)}` : ''}</strong><span class="fan-cheers">${ico('heart', 13)} 응원 ${h.cheers}</span></div>
      </article>`
        )
        .join('')}
    </div>
  </div>`;
}

// ── 팬 랭킹 · 팬클럽 TOP 100 (#/ranking) ─────────────────────────────────────
function podiumFanInner(fan, tab) {
  const hr = hitRateLabel(fan);
  const sub = tab === 'popular' ? `팬 ${fanViewFans(fan)} · 적중 ${hr}` : tab === 'streak' ? `${fan.streak}연승 · 적중률 ${hr}` : `적중률 ${hr} · 팬 ${fanViewFans(fan)}`;
  return { name: fan.name, initial: fan.initial, color: fan.color, sub, href: fan.isMe ? '#/my' : null };
}
function podiumClubInner(c) {
  return { name: c.name, initial: c.initial, color: c.color, href: c.isMe ? '#/my' : `#/fan/${c.fanId}`, sub: `적중률 ${hitRateLabel(c)} · 팬 ${clubMembersView(c)}명` };
}
function podiumHtml(top3, tab) {
  if (top3.length < 3) return '';
  const order = [top3[1], top3[0], top3[2]]; // 2위 - 1위 - 3위
  const place = [2, 1, 3];
  return `<section class="podium" data-testid="rank-podium" aria-label="상위 3명">
    ${order
      .map((it, i) => {
        const p = place[i];
        const inner = it.kind === 'club' ? podiumClubInner(it.club) : podiumFanInner(it.fan, tab);
        return `<div class="podium-col p${p}${it.kind === 'club' ? ' club' : ''}" data-id="${esc(it.key)}" data-place="${p}" data-testid="podium-${p}">
        ${p === 1 ? `<span class="podium-crown" aria-hidden="true">${ico('crown', 20)}</span>` : ''}
        <span class="podium-av" style="background:${esc(inner.color)}" aria-hidden="true">${esc(inner.initial)}<i class="podium-rank">${p}</i></span>
        ${inner.href ? `<a class="podium-name" href="${esc(inner.href)}" data-testid="podium-link-${p}">${esc(inner.name)}</a>` : `<strong class="podium-name">${esc(inner.name)}</strong>`}
        <span class="podium-sub">${esc(inner.sub)}</span>
        <div class="podium-base"><b>${p}</b></div>
      </div>`;
      })
      .join('')}
  </section>`;
}
function rankRowHtml(it, rank, tab) {
  if (it.kind === 'club') {
    // v3.0.1 — 회원 개인 팬클럽 행: 분석률·적중률 높은 회원의 팬클럽 · 행을 누르면 #/fan/:id 프로필 · 버튼은 팬가입/가입됨 ✓
    const c = it.club;
    const joined = clubIsJoined(c);
    if (c.isMe) {
      return `<article class="rank-row club mine" data-club="${esc(c.id)}" data-fan="me" data-rank="${rank}" data-testid="rank-row-${rank}">
        <span class="rank-num">${rank}</span>
        <a class="rank-av" style="background:${esc(c.color)}" href="#/my" aria-label="내 프로필" data-testid="rank-club-link-${esc(c.id)}">${esc(c.initial)}</a>
        <div class="rank-info">
          <span class="rank-name-line"><a class="rank-name" href="#/my" data-testid="rank-club-name-${esc(c.id)}">${esc(c.name)}</a><em class="rank-tag">나</em></span>
          <span class="rank-sub">적중률 ${hitRateLabel(c)} · 팬 <b data-testid="club-members-${esc(c.id)}">${clubMembersView(c)}</b>명${c.streak >= 2 ? ` · ${c.streak}연승` : ''}</span>
        </div>
        <span class="rank-btn mine" data-testid="club-join-${esc(c.id)}">내 팬클럽</span>
      </article>`;
    }
    return `<article class="rank-row club${joined ? ' joined' : ''}" data-club="${esc(c.id)}" data-fan="${esc(c.fanId)}" data-rank="${rank}" data-testid="rank-row-${rank}">
      <span class="rank-num">${rank}</span>
      <a class="rank-av" style="background:${esc(c.color)}" href="#/fan/${esc(c.fanId)}" aria-label="${esc(c.fanName)} 프로필" data-testid="rank-club-link-${esc(c.id)}">${esc(c.initial)}</a>
      <div class="rank-info">
        <span class="rank-name-line"><a class="rank-name" href="#/fan/${esc(c.fanId)}" data-testid="rank-club-name-${esc(c.id)}">${esc(c.name)}</a><em class="rank-tag">${esc(chipLabelOf(c.chip))}</em></span>
        <span class="rank-sub">적중률 ${hitRateLabel(c)} · 팬 <b data-testid="club-members-${esc(c.id)}">${clubMembersView(c)}</b>명${c.streak >= 2 ? ` · ${c.streak}연승` : ''}</span>
      </div>
      <button class="rank-btn join ${joined ? 'on' : ''}" type="button" data-act="club-join" data-club="${esc(c.id)}" data-fan="${esc(c.fanId)}" aria-pressed="${joined}" data-testid="club-join-${esc(c.id)}">${joined ? '가입됨 ✓' : '팬가입'}</button>
    </article>`;
  }
  const f = it.fan;
  if (f.isMe) {
    const sub =
      tab === 'popular'
        ? `팬 ${fanViewFans(f)} · 적중률 ${hitRateLabel(f)}`
        : tab === 'streak'
          ? `${f.streak}연승 · 적중률 ${hitRateLabel(f)} · 팬 ${fanViewFans(f)}`
          : `적중률 ${hitRateLabel(f)} · ${f.streak >= 2 ? `${f.streak}연승 · ` : ''}팬 ${fanViewFans(f)}`;
    return `<article class="rank-row mine" data-fan="me" data-rank="${rank}" data-testid="rank-row-${rank}">
      <span class="rank-num">${rank}</span>
      <a class="rank-av" style="background:${esc(f.color)}" href="#/my" aria-label="${esc(f.name)} 프로필" data-testid="rank-fan-link-me">${esc(f.initial)}</a>
      <div class="rank-info">
        <span class="rank-name-line"><a class="rank-name" href="#/my" data-testid="rank-name-me">${esc(f.name)}</a><em class="rank-tag">${esc(chipLabelOf(f.chip))}</em><em class="rank-tag">나</em></span>
        <span class="rank-sub">${esc(sub)}</span>
      </div>
      <span class="rank-btn mine" data-testid="rank-fan-me">내 기록</span>
    </article>`;
  }
  const isFan = (state.v3.fanOf || []).includes(f.id);
  const sub =
    tab === 'popular'
      ? `팬 ${fanViewFans(f)} · 적중률 ${hitRateLabel(f)}`
      : tab === 'streak'
        ? `${f.streak}연승 · 적중률 ${hitRateLabel(f)} · 팬 ${fanViewFans(f)}`
        : `적중률 ${hitRateLabel(f)} · ${f.streak >= 2 ? `${f.streak}연승 · ` : ''}팬 ${fanViewFans(f)}`;
  return `<article class="rank-row" data-fan="${esc(f.id)}" data-rank="${rank}" data-testid="rank-row-${rank}">
    <span class="rank-num">${rank}</span>
    <a class="rank-av" style="background:${esc(f.color)}" href="#/fan/${esc(f.id)}" aria-label="${esc(f.name)} 프로필" data-testid="rank-fan-link-${esc(f.id)}">${esc(f.initial)}</a>
    <div class="rank-info">
      <span class="rank-name-line"><a class="rank-name" href="#/fan/${esc(f.id)}" data-testid="rank-name-${esc(f.id)}">${esc(f.name)}</a><em class="rank-tag">${esc(chipLabelOf(f.chip))}</em></span>
      <span class="rank-sub">${esc(sub)}</span>
    </div>
    <button class="rank-btn fan ${isFan ? 'on' : ''}" type="button" data-act="v3-fan" data-fan="${esc(f.id)}" aria-pressed="${isFan}" data-testid="rank-fan-${esc(f.id)}">${isFan ? '가입됨 ✓' : '팬가입'}</button>
  </article>`;
}
function renderRanking() {
  const tab = ['hit', 'streak', 'popular', 'club'].includes(state.ui.v3RankTab) ? state.ui.v3RankTab : 'hit';
  const league = LEAGUE_CHIPS.some((c) => c.id === state.ui.v3RankLeague) ? state.ui.v3RankLeague : 'all';
  const tabs = [
    { id: 'hit', label: '적중률' },
    { id: 'streak', label: '연승' },
    { id: 'popular', label: '인기 팬' },
    { id: 'club', label: '회원 팬클럽' },
  ];
  const isClub = tab === 'club';
  const list = isClub ? rankingClubs(league).map((c) => ({ kind: 'club', club: c, key: c.id })) : rankingFans(tab, league).map((f) => ({ kind: 'fan', fan: f, key: f.id }));
  const usePodium = list.length >= 3;
  const top3 = usePodium ? list.slice(0, 3) : [];
  const rest = usePodium ? list.slice(3, 100) : list.slice(0, 100);
  const my = myRankInfo(tab, league);
  const me = myMemberEntry();
  let emptyHtml = '';
  if (!list.length) {
    if (me && league !== 'all') {
      emptyHtml = `<section class="rank-empty" data-testid="rank-empty">
        <div class="rank-empty-ico" aria-hidden="true">${ico('trophy', 34)}</div>
        <h2 data-testid="rank-empty-title">선택한 리그에는 아직 랭킹 회원이 없습니다</h2>
        <p data-testid="rank-empty-desc">다른 리그를 골라 보거나, 오늘 경기 승부 예상을 남겨 보세요.</p>
        <button class="btn navy rank-empty-btn" type="button" data-act="rank-league" data-league="all" data-testid="rank-empty-cta">전체 랭킹 보기</button>
      </section>`;
    } else {
      emptyHtml = `<section class="rank-empty" data-testid="rank-empty">
        <div class="rank-empty-ico" aria-hidden="true">${ico('trophy', 34)}</div>
        <h2 data-testid="rank-empty-title">아직 랭킹에 등록된 회원이 없습니다</h2>
        <p data-testid="rank-empty-desc">오늘 경기 승부 예상을 남기면 첫 랭킹에 올라가요!</p>
        <a class="btn navy rank-empty-btn" href="${firstUpcomingPredictHref()}" data-testid="rank-empty-cta">승부 예상 남기러 가기 ${ico('chevron', 14)}</a>
      </section>`;
    }
  }
  const mybarHtml = my.registered
    ? `<a class="rank-mybar" href="#/my" data-testid="rank-mybar">
      <span class="rank-mybar-avatar" aria-hidden="true" data-testid="rank-mybar-avatar"${myAvatarAttrs()}>${myAvatarInner(30)}</span>
      <span class="rank-mybar-text">내 순위 <b data-testid="rank-my-rank">${my.rank != null ? `${my.rank}위` : '-'}</b> · 팬 <b data-testid="rank-my-fans">${my.fans}명</b> · 이번 주 <b class="plus" data-testid="rank-my-weekly">+${my.weekly}</b></span>
      <span class="rank-mybar-go" aria-hidden="true">${ico('chevron', 16)}</span>
    </a>`
    : '';
  const listHtml = list.length
    ? `<div class="rank-list" data-testid="rank-list" data-count="${rest.length}" data-total="${list.length}">
      ${rest.map((it, idx) => rankRowHtml(it, usePodium ? idx + 4 : idx + 1, tab)).join('')}
    </div>`
    : '';
  return `<div class="rank-page" data-testid="ranking-page" data-tab="${tab}" data-league="${league}">
    <div class="rank-tabs" role="tablist" aria-label="팬 랭킹 탭">
      ${tabs.map((t) => `<button class="rank-tab ${tab === t.id ? 'active' : ''}" type="button" role="tab" aria-selected="${tab === t.id}" data-act="rank-tab" data-tab="${t.id}" data-testid="rank-tab-${t.id}">${esc(t.label)}</button>`).join('')}
    </div>
    <div class="chips rank-league-chips" role="group" aria-label="리그 필터" data-testid="rank-league-chips">
      ${LEAGUE_CHIPS.map((c) => `<button class="chip ${league === c.id ? 'active' : ''}" type="button" data-act="rank-league" data-league="${c.id}" aria-pressed="${league === c.id}" data-testid="rank-league-${c.id}">${esc(c.label)}</button>`).join('')}
    </div>
    <div class="rank-note" data-testid="rank-note">${isClub ? '적중률·인기 기준 회원 팬클럽 순위' : '승부 예상을 남긴 회원 랭킹 · 매주 월요일 초기화'}</div>
    ${emptyHtml}
    ${podiumHtml(top3, tab)}
    ${listHtml}
    ${mybarHtml}
  </div>`;
}

// ── MY 활동 허브 카드 ────────────────────────────────────────────────────────
function attendCardHtml() {
  const now = new Date();
  const week = weekDaysOf(now);
  const todayKey = attendedTodayKey();
  const set = new Set(state.v3.attendance || []);
  const done = set.has(todayKey);
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const days = week
    .map((d) => {
      const k = dateKeyOf(d);
      const isToday = k === todayKey;
      const isFuture = k > todayKey;
      const checked = set.has(k);
      const label = isToday ? '오늘' : WD[d.getDay()];
      return `<div class="attend-day ${checked ? 'done' : ''} ${isToday ? 'today' : ''} ${isFuture ? 'future' : ''}" data-date="${k}" data-checked="${checked}" data-testid="attend-day-${d.getDay()}">
        <span class="attend-circle" aria-hidden="true">${checked ? ico('check', 15) : isToday ? `<b>${WD[d.getDay()]}</b>` : ''}</span>
        <span class="attend-label">${label}</span>
      </div>`;
    })
    .join('');
  return `<section class="card attend-card" data-testid="my-attend">
    <div class="card-head"><h2>오늘 출석 체크 ${done ? '' : '<i class="attend-dot" role="img" aria-label="오늘 아직 출석하지 않음" title="오늘 아직 출석하지 않았어요"></i><span class="attend-dot-note" data-testid="attend-dot-note">출석 전</span>'}</h2><span class="sub" data-testid="attend-streak">연속 출석 ${attendStreak()}일</span></div>
    <div class="attend-days" data-testid="attend-days">${days}</div>
    <button class="btn navy wide attend-btn ${done ? 'done' : ''}" type="button" data-act="attend-check" data-testid="attend-check" aria-pressed="${done}" ${done ? 'disabled aria-disabled="true"' : ''}>${done ? '출석 완료 +1' : '출석 체크하기'}</button>
  </section>`;
}
function badgesCardHtml() {
  const badges = myBadges();
  return `<section class="card badges-card" data-testid="my-badges">
    <div class="card-head"><h2>내 배지 · 칭호</h2><span class="sub">${badges.filter((b) => b.active).length}/${badges.length} 활성</span></div>
    <div class="badge-row">
      ${badges.map((b) => `<span class="badge-chip ${b.active ? 'on' : ''}" data-badge="${esc(b.id)}" data-active="${b.active}" data-testid="badge-${esc(b.id)}" title="${esc(b.desc)}"><span class="badge-ico" aria-hidden="true">${b.icon}</span>${esc(b.label)}</span>`).join('')}
    </div>
  </section>`;
}
function myMenuCardHtml() {
  const predCount = Object.keys(state.v3.predicts || {}).length;
  const fanOfN = (state.v3.fanOf || []).length;
  const followN = (state.v3.following || []).length;
  const myRank = myRankInfo('popular', 'all');
  const rankTxt = myRank.registered ? `${myRank.rank != null ? myRank.rank : '-'}위` : '참여 전';
  return `<section class="card list-card my-menu-card" data-testid="my-menu">
    <button class="row-btn" type="button" data-act="open-my-predicts" data-testid="my-predicts-row">${ico('poll', 18)}<span>내가 올린 승부 예상 (<b data-testid="my-pred-count">${predCount}</b>건)</span>${ico('chevron', 16)}</button>
    <button class="row-btn" type="button" data-act="open-my-fans" data-testid="my-fans-row">${ico('heart', 18)}<span>내 팬 · 팔로우 관리 (<b data-testid="my-fanof-count">${fanOfN}</b> / <b data-testid="my-follow-count">${followN}</b>)</span>${ico('chevron', 16)}</button>
    <a class="row-btn" href="#/ranking" data-testid="my-ranking-row">${ico('trophy', 18)}<span>팬 랭킹 · TOP 100 보기 (이번 주 <b data-testid="my-rank-text">${rankTxt}</b>)</span>${ico('chevron', 16)}</a>
  </section>`;
}

// ── v3 시트 (신고 · 공유 · 랭킹 안내 · 내 예상 · 내 팬 관리) ─────────────────
function reportSheetHtml(s) {
  const rep = ui.v3Report || { reason: '광고·스팸' };
  const targetFan = s.kind === 'pred' ? fanById(v3Fans(), s.target) : null;
  const targetName = targetFan ? targetFan.name : s.target || '회원';
  const what = s.kind === 'pred' ? '승부 예상' : '응원톡 메시지';
  return `${sheetHead('신고하기')}
    <p class="sheet-desc">${esc(what)}을(를) 신고합니다. 운영팀이 확인 후 조치해요. 신고 내용은 이 기기에 기록됩니다.</p>
    <div class="safety-sub">신고 대상 · <b data-testid="report-target">${esc(targetName)}</b></div>
    ${s.text ? `<blockquote class="v3-report-quote" data-testid="report-quote">${esc(String(s.text).slice(0, 120))}</blockquote>` : ''}
    <div class="chips" data-testid="report-reasons">
      ${REPORT_REASONS.map((r) => `<button class="chip ${rep.reason === r ? 'active' : ''}" type="button" data-act="report-reason" data-reason="${esc(r)}" aria-pressed="${rep.reason === r}" data-testid="report-reason-${esc(r)}">${esc(r)}</button>`).join('')}
    </div>
    <div class="sheet-actions">
      <button class="btn" type="button" data-act="close-sheet">취소</button>
      <button class="btn navy" type="button" data-act="report-submit" data-testid="report-submit">신고 접수</button>
    </div>`;
}
function shareSheetHtml(s) {
  return `${sheetHead(s.title || '이미지 공유')}
    <div class="v3-share-preview"><img src="${s.dataUrl}" alt="승부 예상 공유 카드" data-testid="v3-share-img"></div>
    <p class="v3-share-caption" data-testid="v3-share-text">${esc(s.text)}</p>
    <p class="v3-share-sub">${esc(s.subText || '')}</p>
    <div class="sheet-actions v3-share-actions">
      <a class="btn navy" href="${s.dataUrl}" download="${esc(s.filename || 'teamlook-share.png')}" data-testid="v3-share-download">${ico('download', 15)} 이미지 저장</a>
      <button class="btn" type="button" data-act="v3-share-native" data-testid="v3-share-native">${ico('share', 15)} 공유하기</button>
    </div>`;
}
function rankingInfoSheetHtml() {
  return `${sheetHead('팬 랭킹 안내')}
    <div class="policy-list">
      <section class="policy-sec"><h4>랭킹 기준</h4><p>적중률·연승·인기 팬은 무료 승부 예상과 응원 활동으로 쌓이는 명예 지표이고, 회원 팬클럽 TOP 100은 분석률(적중률)과 인기가 높은 회원의 개인 팬클럽 순서예요. 금전·상품 보상은 없습니다.</p></section>
      <section class="policy-sec"><h4>초기화</h4><p>주간 응원·팬 점수는 매주 월요일 초기화되고, 종료된 경기의 예상은 자동 채점돼 적중률에 반영됩니다.</p></section>
      <section class="policy-sec"><h4>데이터</h4><p>랭킹은 테스트 회원 없이 빈 상태에서 시작해요. 승부 예상을 남긴 회원부터 차례로 올라가고, 실제 회원 로그인 기능이 열리면 모든 기기에서 함께 집계됩니다.</p></section>
    </div>
    <div class="sheet-actions"><button class="btn navy" type="button" data-act="close-sheet">확인</button></div>`;
}
function myPredictsSheetHtml() {
  const list = myGradedList();
  const items = list
    .map(({ matchId, m, p, status, grade, score }) => {
      const h = TEAMS[m.homeId];
      const a = TEAMS[m.awayId];
      const badge = grade === 'hit' ? '<em class="v3-mini-badge hit">적중 ✓</em>' : grade === 'miss' ? '<em class="v3-mini-badge miss">빗나감</em>' : '<em class="v3-mini-badge live">진행중</em>';
      const actual = status === 'finished' && score ? ` · 실제 ${score.home}:${score.away}` : '';
      const tags = predictExtraTagsHtml(m.sport, p, `my-pred-${matchId}`, 'em');
      return `<button class="kr-sheet-item" type="button" data-act="my-pred-open" data-match="${esc(matchId)}" data-testid="my-pred-${esc(matchId)}">
        <span class="fd-kr-body"><strong>${esc(m.leagueName)} · ${esc(h.short)} vs ${esc(a.short)}</strong><span>${esc(pickLabel(p.pick, h.short, a.short))} (${p.h}:${p.a}) 예상${esc(actual)}</span>${tags}</span>
        ${badge}
      </button>`;
    })
    .join('');
  return `${sheetHead('내가 올린 승부 예상')}
    <div class="sheet-sub">총 ${list.length}건 · 종료 경기는 자동 채점돼요</div>
    <div class="kr-sheet-list" data-testid="my-predicts-list">${items || '<div class="sheet-empty">아직 올린 승부 예상이 없어요. 경기방 → 승부 예상 탭에서 남겨 보세요.</div>'}</div>
    <div class="sheet-actions"><button class="btn" type="button" data-act="close-sheet">닫기</button></div>`;
}
function myFansSheetHtml() {
  const fans = v3Fans();
  const fanOf = (state.v3.fanOf || []).map((id) => fanById(fans, id)).filter(Boolean);
  const following = (state.v3.following || []).map((id) => fanById(fans, id)).filter(Boolean);
  const row = (f, kind) => `<li class="safety-row"><a class="m-name" href="#/fan/${esc(f.id)}" data-testid="my-fan-link-${esc(f.id)}">${esc(f.name)}</a>
    <button class="mini-btn danger" type="button" data-act="${kind === 'fan' ? 'v3-fan' : 'v3-follow'}" data-fan="${esc(f.id)}" data-testid="my-fan-${kind === 'fan' ? 'unfan' : 'unfollow'}-${esc(f.id)}">${kind === 'fan' ? '팬가입 취소' : '팔로우 취소'}</button></li>`;
  return `${sheetHead('내 팬 · 팔로우 관리')}
    <div class="sheet-sub">내가 팬가입한 회원 ${fanOf.length}명 · 팔로우 ${following.length}명</div>
    <div class="safety-sub">내 팬클럽 (팬가입한 회원)</div>
    ${fanOf.length ? `<ul class="safety-list" data-testid="my-fanof-list">${fanOf.map((f) => row(f, 'fan')).join('')}</ul>` : '<div class="sheet-empty">아직 팬가입한 회원이 없어요. 랭킹이나 예상 카드에서 팬가입을 눌러 보세요.</div>'}
    <div class="safety-sub">팔로우</div>
    ${following.length ? `<ul class="safety-list" data-testid="my-follow-list">${following.map((f) => row(f, 'follow')).join('')}</ul>` : '<div class="sheet-empty">아직 팔로우한 회원이 없어요.</div>'}
    <div class="sheet-actions"><a class="btn navy" href="#/ranking">팬 랭킹 보기</a><button class="btn" type="button" data-act="close-sheet">닫기</button></div>`;
}

// ── v3.0.2 — 팬 · 활동 알림 3종 생성 (경기 이벤트 알림은 저장하지 않는다) ─────
// ① 내 예상 적중/채점 결과 : 종료된 경기의 내 예상이 채점되면 알림 (경기마다 1회)
function syncMyGradeNotifications() {
  if (!fanNotifPrefOn('myGrade')) return 0;
  let created = 0;
  for (const [mid, p] of Object.entries(state.v3.predicts || {})) {
    const m = MATCH_MAP[mid];
    if (!m || !p) continue;
    if (effectiveStatus(m) !== 'finished') continue;
    const sc = finishedScoreOf(m);
    if (!sc) continue;
    const g = gradePick(m.sport, p.pick, sc.home, sc.away);
    if (g !== 'hit' && g !== 'miss') continue;
    const h = TEAMS[m.homeId];
    const a = TEAMS[m.awayId];
    const hit = g === 'hit';
    const item = pushFanNotification('myGrade', {
      key: `grade|${mid}|${p.updatedAt || p.at || 0}|${g}`,
      title: `${h.short} vs ${a.short} 예상이 ${hit ? '적중했어요 ✓' : '빗나갔어요'}`,
      body: `${pickLabel(p.pick, h.short, a.short)} (${p.h}:${p.a}) 예상 · 실제 ${sc.home} : ${sc.away}`,
      matchId: mid,
    });
    if (item) created += 1;
  }
  return created;
}
// ② 팬가입한 회원의 새 예상 : 내가 팬가입한 회원이 진행 중·예정 경기에 예상을 올리면 알림 (회원 · 경기마다 1회)
function syncFanPredictionNotifications(onlyFanId = '') {
  if (!fanNotifPrefOn('fanPred')) return 0;
  const ids = (state.v3.fanOf || []).filter((id) => !onlyFanId || id === onlyFanId);
  if (!ids.length) return 0;
  let created = 0;
  const pool = MATCHES.filter((m) => ['live', 'upcoming'].includes(effectiveStatus(m))).sort((x, y) => new Date(x.kickoff) - new Date(y.kickoff));
  const predCache = new Map();
  for (const fid of ids) {
    if (!fanNotifPrefOn('fanPred')) break;
    const fan = fanById(v3Fans(), fid);
    if (!fan) continue;
    // 회원의 전문 리그(칩) 경기를 먼저 보고, 없으면 다른 종목 경기로 이어진다
    const sameChip = pool.filter((m) => chipLeague(m.leagueId) === fan.chip);
    const tryPool = sameChip.length ? [...sameChip, ...pool.filter((m) => !sameChip.includes(m))] : pool;
    for (const m of tryPool) {
      if (!predCache.has(m.id)) predCache.set(m.id, buildPredictions(m, v3Fans()));
      const p = predCache.get(m.id).find((x) => x.fanId === fid);
      if (!p) continue;
      const h = TEAMS[m.homeId];
      const a = TEAMS[m.awayId];
      const chip = LEAGUE_CHIPS.find((c) => c.id === fan.chip);
      const leagueLabel = chip ? chip.label : '스포츠';
      const item = pushFanNotification('fanPred', {
        key: `fanpred|${fid}|${m.id}`,
        title: `${fan.name}님이 ${leagueLabel} 예상을 올렸어요`,
        body: `${h.short} vs ${a.short} · ${pickLabel(p.pick, h.short, a.short)} (${p.h}:${p.a}) 예상`,
        matchId: m.id,
        fanId: fid,
      });
      if (item) created += 1;
      break;
    }
  }
  return created;
}
// ③ 새 팬 생김 : 출석 체크·예상 등록 같은 활동을 하면 실제 회원이 있을 때만 새 팬 알림 (v3.2.1 — 테스트 회원 0명이면 생성 안 됨)
function simulateNewFan() {
  if (!fanNotifPrefOn('newFan')) return null;
  const fans = v3Fans();
  if (!fans.length) return null;
  const seen = Array.isArray(state.v3.fanNotifSeen) ? state.v3.fanNotifSeen : [];
  // 이미 새 팬 알림에 나온 회원은 건너뛴다
  const used = new Set((state.notificationLog || []).filter((n) => n && n.kind === 'newFan' && n.fanId).map((n) => n.fanId));
  const fan = fans.find((f) => f && !seen.includes(`newfan|${f.id}`) && !used.has(f.id));
  if (!fan) return null;
  return pushFanNotification('newFan', {
    key: `newfan|${fan.id}`,
    title: `${fan.name}님이 회원님 팬클럽에 가입했어요`,
    body: `내 팬 ${myFanCount()}명 · 회원 팬클럽에서 확인해 보세요`,
    fanId: fan.id,
  });
}

function toggleV3List(key, fanId) {
  if (!fanId) return;
  if (!Array.isArray(state.v3[key])) state.v3[key] = [];
  const arr = state.v3[key];
  const i = arr.indexOf(fanId);
  const on = i === -1;
  if (on) arr.push(fanId);
  else arr.splice(i, 1);
  saveState();
  // v3.0.2 — 팬가입한 회원이 예상을 올리면 팬 · 활동 알림 (끈 항목이면 생성 안 됨)
  if (key === 'fanOf' && on) syncFanPredictionNotifications(fanId);
  rerenderKeepScroll();
  if (ui.sheet) renderSheet();
  const fan = fanById(v3Fans(), fanId);
  const name = fan ? fan.name : '회원';
  if (key === 'fanOf') toast(on ? `${name} 팬클럽에 팬가입했어요` : `${name} 팬클럽 팬가입을 취소했어요`);
  else toast(on ? `${name} 님을 팔로우했어요` : `${name} 님 팔로우를 취소했어요`);
}


// -----------------------------------------------------------------------------
let actionSeq = 0;
let lastActionName = '';
function bumpAction(name) {
  actionSeq += 1;
  lastActionName = name;
  shell.dataset.actionSeq = String(actionSeq);
  shell.dataset.lastAction = name;
}

function toast(text) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  toastEl.dataset.toastSeq = String(Number(toastEl.dataset.toastSeq || 0) + 1);
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2400);
}

function setSettingLabel(key) {
  return key === 'start' ? '경기 시작' : key === 'goal' ? '득점·주요 이벤트' : key === 'end' ? '경기 종료' : '알림';
}

async function doInstall() {
  if (isStandalone()) {
    toast('이미 앱으로 설치되어 있어요');
    return;
  }
  if (ui.installedPrompt) {
    try {
      ui.installedPrompt.prompt();
      const res = await ui.installedPrompt.userChoice;
      ui.installedPrompt = null;
      toast(res && res.outcome === 'accepted' ? '설치를 시작했어요' : '설치를 취소했어요');
    } catch (err) {
      ui.installedPrompt = null;
      openSheet('install-guide');
    }
    return;
  }
  openSheet('install-guide');
}

async function doNotifTest() {
  // v3.0.2 — 알림 테스트도 알림함에 저장하지 않는다. 폰 푸시·알림음으로만 한 번 울린다.
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission().catch(() => 'default');
  } catch (err) {
    /* 브라우저 알림 미지원/거부 환경 무시 */
  }
  const res = fireMatchPush('test', null, '알림 테스트', '알림이 정상적으로 도착했어요. 경기 알림은 폰 푸시·알림음으로만 울리고 알림함에 저장하지 않아요.');
  if (ui.route && ui.route.name === 'my') render();
  toast(res && res.pushed ? '테스트 알림을 보냈어요 · 알림함에는 저장하지 않아요' : '알림음·진동으로 테스트했어요 · 알림함에는 저장하지 않아요');
  return res;
}

function doDeleteAccount() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    /* ignore */
  }
  state = defaultState();
  state.deletedAt = Date.now();
  state.notificationLog = [];
  state.myChats = {};
  state.subscribedMatches = [];
  state.blockedUsers = [];
  state.reportedUsers = [];
  state.likedIds = [];
  state.nickname = '게스트';
  for (const k of Object.keys(simStore)) delete simStore[k];
  ui.liveTab = {};
  ui.upTab = {};
  saveState();
  applyAppearance();
  closeSheet({ nav: true });
  ui.listHash = '#/home';
  if (location.hash !== '#/home') location.hash = '#/home';
  else render();
  toast('계정 삭제 요청을 처리했어요. 저장된 데이터가 모두 삭제됐어요');
}

function doResetData() {
  state = defaultState();
  for (const k of Object.keys(simStore)) delete simStore[k];
  for (const k of Object.keys(trackers)) delete trackers[k];
  ui.liveTab = {};
  ui.upTab = {};
  saveState();
  applyAppearance();
  closeSheet();
  render();
  toast('앱 데이터를 처음 상태로 되돌렸어요');
}

function handleChatSend(form) {
  const input = form.querySelector('.chat-input');
  if (!input) return;
  // v3.0.0 — 응원톡 스팸·외부 링크 자동 차단 (http·kakao·t.me·전화번호·픽판매·리딩방·유료픽)
  const spam = spamCheck(input.value);
  if (!spam.ok) {
    shell.dataset.spamBlocked = String(Number(shell.dataset.spamBlocked || 0) + 1);
    toast(`등록 차단 · ${spam.message}`);
    input.focus();
    return;
  }
  const res = filterChatMessage(input.value);
  if (!res.ok) {
    toast(res.reason === 'url' ? '링크가 포함된 메시지는 보낼 수 없어요' : '메시지를 입력해 주세요');
    return;
  }
  const matchId = form.dataset.match;
  const m = MATCH_MAP[matchId];
  if (!m) return;
  const msgId = `my-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const text = res.clean;
  const liveNow = m.status === 'live' && effectiveStatus(m) === 'live';
  if (!state.myChats[matchId]) state.myChats[matchId] = [];
  if (liveNow) {
    const sim = simStore[matchId];
    if (!sim) return;
    const at = Math.round(sim.clock);
    sim.feed.push({ kind: 'me', id: msgId, user: state.nickname, text, at });
    sim.chatCount += 1;
    state.myChats[matchId].push({ id: msgId, text, at, createdAt: Date.now() });
    saveState();
    const feed = $('feed');
    if (feed) {
      feed.insertAdjacentHTML('beforeend', feedItemHtml({ kind: 'me', id: msgId, text }));
      viewEl.scrollTop = viewEl.scrollHeight;
    }
    ui.feedRendered = sim.feed.length;
    syncChatCount(sim);
  } else {
    state.myChats[matchId].push({ id: msgId, text, at: Date.now(), createdAt: Date.now() });
    saveState();
    const list = $('chatList');
    if (list) {
      const empty = list.querySelector('.empty');
      if (empty) list.innerHTML = '';
      list.insertAdjacentHTML('beforeend', chatItemHtml({ id: msgId, kind: 'me', user: state.nickname, text }));
      const cntEl = document.querySelector('[data-chat-count]');
      if (cntEl) cntEl.textContent = `${previewChatItems(m).length}개 메시지`;
    }
  }
  input.value = '';
  syncComposerState(input);
  toast(res.masked ? '금칙어는 *로 가려서 보냈어요' : '응원톡을 보냈어요');
  input.focus();
}

function saveNickname() {
  const inp = $('nickInput');
  const next = (inp ? inp.value : '').replace(/\s+/g, ' ').trim().slice(0, 12) || '게스트';
  state.nickname = next;
  saveState();
  closeSheet();
  render();
  toast(`닉네임을 '${next}'(으)로 바꿨어요`);
}

function navigateTo(hash) {
  const target = hash || '#/home';
  if ((location.hash || '#/home') === target) {
    render();
  } else {
    // v3.3.5 — 새 화면으로 '이동'(push) — 뒤로가기 복원 대상이 아니다(맨 위 0)
    ui.pushHash = target;
    ui.restoreHash = '';
    cancelScrollPin();
    location.hash = target;
  }
}

// 뒤로가기 깊이 추적 — history.state.tlDepth (0 = 앱에 직접 들어온 첫 화면)
//  · 앱 안에서 쌓인 화면이 있으면 history.back() 으로 실제 직전 화면 복귀
//  · 직접 진입(깊이 0)이면 넘겨받은 홈으로 이동
function initNavDepth() {
  const st = history.state;
  if (st && typeof st.tlDepth === 'number') {
    ui.navDepth = st.tlDepth;
    return;
  }
  ui.navDepth = 0;
  try {
    history.replaceState({ ...(st && typeof st === 'object' ? st : {}), tlDepth: 0 }, '');
  } catch (err) {
    /* history.state 를 못 쓰는 환경은 메모리 값만 사용 */
  }
}
function trackNavDepth() {
  const st = history.state;
  if (st && typeof st.tlDepth === 'number') {
    ui.navDepth = st.tlDepth;
    return;
  }
  ui.navDepth = (ui.navDepth || 0) + 1;
  try {
    history.replaceState({ tlDepth: ui.navDepth }, '');
  } catch (err) {
    /* ignore */
  }
}
function goBack(fallback) {
  if (ui.navDepth > 0) {
    ui.pushHash = '';
    ui.restoreHash = '';
    history.back();
  } else {
    // v3.3.5 — 직접 진입(깊이 0) fallback 도 저장된 위치가 있으면 복원한다
    const fb = fallback || '#/home';
    if ((location.hash || '#/home') === fb) {
      render();
      return;
    }
    ui.restoreHash = fb;
    ui.pushHash = '';
    cancelScrollPin();
    location.hash = fb;
  }
}

const ACTIONS = {
  'close-sheet': () => closeSheet(),
  'refresh-app': () => doRefresh('button'),
  'nav-back': () => goBack(ui.listHash || '#/home'),
  'match-back': () => goBack(ui.listHash || '#/home'),
  'page-back': () => {
    // v2.6.0 — 뉴스 종목 화면에서는 뒤로가기가 먼저 '전체 종목'으로 돌아간다 (일정 뒤로가기와 동작 일관)
    if (ui.route && ui.route.name === 'news' && state.ui.newsSport && state.ui.newsSport !== 'all') {
      state.ui.newsSport = 'all';
      saveState();
      render();
      viewEl.scrollTop = 0;
      return;
    }
    goBack('#/home');
  },
  'share-link': async () => {
    const url = location.href;
    shell.dataset.shareUrl = url;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'TEAMLOOK SPORTS', url });
        toast('링크를 공유했어요');
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      /* 공유 취소·미지원 → 복사로 대체 */
    }
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch (err) {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      } catch (err) {
        copied = false;
      }
    }
    toast(copied ? '현재 화면 링크를 복사했어요' : '링크를 복사하지 못했어요');
  },

  'open-notif': () => openSheet('notif'),
  'notif-go-settings': () => {
    // v3.0.2 — 알림함 우측 상단 `설정` 링크 → MY 알림 설정 카드로 이동
    closeSheet({ nav: true });
    const focus = () => {
      const card = document.querySelector('[data-testid="my-notif"]');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'start' });
    };
    if (location.hash === '#/my') {
      render();
      setTimeout(focus, 60);
    } else {
      navigateTo('#/my');
      setTimeout(focus, 380);
    }
  },
  'notif-open': (el) => {
    const item = state.notificationLog.find((n) => n.id === el.dataset.id);
    if (item) {
      item.read = true;
      saveState();
    }
    closeSheet({ nav: true });
    if (item && item.matchId && MATCH_MAP[item.matchId]) {
      navigateTo(`#/match/${item.matchId}`);
    } else if (item && item.kind === 'newFan' && item.fanId && fanById(v3Fans(), item.fanId)) {
      navigateTo(`#/fan/${item.fanId}`);
    } else {
      updateHeaderBadge();
      render();
    }
  },
  'notif-read-all': () => {
    state.notificationLog.forEach((n) => {
      n.read = true;
    });
    saveState();
    updateHeaderBadge();
    renderSheet();
    toast('모든 알림을 읽었어요');
  },
  'notif-clear': () => {
    state.notificationLog = [];
    saveState();
    updateHeaderBadge();
    renderSheet();
    toast('알림을 모두 비웠어요');
  },

  'open-nick': () => openSheet('nick'),
  'nick-save': () => saveNickname(),
  // v3.0.2 — 내 프로필 사진·아이콘 변경
  'open-avatar': () => openSheet('avatar'),
  'avatar-icon': (el) => {
    const id = el.dataset.icon;
    const meta = AVATAR_ICONS.find((x) => x.id === id);
    if (!meta) return;
    const cur = myAvatarSpec();
    setMyAvatar({ type: 'icon', icon: id, color: cur.color });
    toast(`프로필 아이콘을 바꿨어요 · ${meta.label}`);
  },
  'avatar-color': (el) => {
    const c = el.dataset.color;
    if (!AVATAR_COLORS.includes(c)) return;
    const cur = myAvatarSpec();
    // 색을 먼저 고르면 기본 축구 아이콘으로 아이콘 모드를 켠다
    setMyAvatar({ type: 'icon', icon: cur.type === 'icon' && cur.icon ? cur.icon : 'sport-football', color: c });
    toast('아이콘 배경색을 바꿨어요');
  },
  'avatar-reset': () => {
    setMyAvatar({ type: 'initial', photo: '', icon: '', color: AVATAR_COLORS[0] });
    toast('기본 이니셜로 되돌렸어요');
  },

  'open-safety': (el) => openSheet('safety', { matchId: el.dataset.match || (ui.route.name === 'match' ? ui.route.id : '') }),
  'safety-report': (el) => {
    const u = el.dataset.user;
    if (!state.reportedUsers.some((r) => r.user === u)) {
      state.reportedUsers.push({ user: u, matchId: ui.sheet?.matchId || '', at: Date.now() });
      saveState();
    }
    renderSheet();
    toast(`${u} 님을 신고했어요. 운영팀이 확인합니다`);
  },
  'safety-block': (el) => {
    const u = el.dataset.user;
    if (!state.blockedUsers.includes(u)) state.blockedUsers.push(u);
    saveState();
    render();
    renderSheet();
    toast(`${u} 님을 차단했어요`);
  },
  'safety-unblock': (el) => {
    const u = el.dataset.user;
    state.blockedUsers = state.blockedUsers.filter((x) => x !== u);
    saveState();
    render();
    renderSheet();
    toast(`${u} 님 차단을 해제했어요`);
  },

  'lb-bell': (el) => {
    const id = el.dataset.match;
    const m = MATCH_MAP[id];
    if (!m) return;
    const i = (state.subscribedMatches || []).indexOf(id);
    if (i === -1) state.subscribedMatches.push(id);
    else state.subscribedMatches.splice(i, 1);
    saveState();
    rerenderKeepScroll();
    const label = `${(TEAMS[m.homeId] || {}).short || ''} vs ${(TEAMS[m.awayId] || {}).short || ''}`.trim();
    toast(i === -1 ? `${label} 관심 경기 알림을 켰어요` : `${label} 관심 경기 알림을 껐어요`);
    pushOnBellChanged(i === -1);
  },
  'toggle-bell': (el) => {
    const id = el.dataset.match;
    const m = MATCH_MAP[id];
    if (!m) return;
    if (m.status !== 'upcoming') {
      toast('예정 경기만 알림을 켤 수 있어요');
      return;
    }
    const i = state.subscribedMatches.indexOf(id);
    if (i === -1) state.subscribedMatches.push(id);
    else state.subscribedMatches.splice(i, 1);
    saveState();
    render();
    toast(i === -1 ? `${TEAMS[m.homeId].short} vs ${TEAMS[m.awayId].short} 알림을 켰어요` : `${TEAMS[m.homeId].short} vs ${TEAMS[m.awayId].short} 알림을 껐어요`);
    // v3.2.7 — 종(관심 경기) 변경을 백그라운드 구독 matchIds 에도 동기화
    pushOnBellChanged(i === -1);
  },
  // v2.8.3 — 히어로 카드 '관심 ×' 버튼: 절대 게임방으로 이동하지 않는다
  //   · 알림 종으로 직접 추가한 관심 경기 → 즉시 관심 경기에서 해제
  //   · 관심팀 때문에 표시 중인 경기 → 어느 팀 때문인지 안내하고 MY 관심팀 변경으로 연결
  'hero-interest-toggle': (el, ev) => {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    const id = el.dataset.match;
    const m = MATCH_MAP[id];
    if (!m) return;
    const kind = heroInterestOf(m);
    if (kind === 'sub') {
      state.subscribedMatches = state.subscribedMatches.filter((x) => x !== id);
      saveState();
      render();
      toast('관심 경기에서 해제했어요');
      return;
    }
    if (kind === 'team') {
      openSheet('hero-interest', { matchId: id });
      return;
    }
    toast('이 경기는 관심 경기로 등록돼 있지 않아요');
  },
  'hero-interest-go-my': () => {
    closeSheet({ nav: true });
    navigateTo('#/my');
  },
  // ── v2.9.0 홈 압축 피드 ───────────────────────────────────────────────
  'feed-tab': (el) => {
    const v = el.dataset.value;
    if (!FEED_TABS.includes(v) || state.ui.feedSport === v) return;
    state.ui.feedSport = v;
    saveState();
    render();
  },
  // v3.2.6 — 홈 날짜 이동 바: 날짜 고르기(/오늘/) · 이전/다음 날짜 · 간단/상세 토글 · 리그 접기/펴기 · 맨 위로
  'feed-date': (el) => {
    const v = el.dataset.value === 'today' ? 'today' : String(el.dataset.value || '');
    if (v !== 'today' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    if (feedDateValue() === v) return;
    ui.feedDate = v;
    render();
    if (v !== 'today' && v < kstDateKey()) loadArchiveDate(v);
  },
  'feed-date-step': (el) => {
    const step = Number(el.dataset.step) === 1 ? 1 : -1;
    const todayKey = kstDateKey();
    const cur = feedDateValue() === 'today' ? todayKey : feedDateValue();
    const next = shiftDateKey(cur, step);
    const nextKey = next === todayKey ? 'today' : next;
    // v3.3.30 — 저장된 기록이 없는 날짜로는 넘어가지 않는다 (홈 빈 날짜 페이지 금지)
    // v3.3.59 — 내일 이후 날짜는 예정 일정(MATCHES)이 있으면 이동 허용
    const futureOk = nextKey !== 'today' && nextKey > todayKey && feedDateHasMatches(nextKey);
    if (nextKey !== 'today' && !ARCHIVES.dates.includes(nextKey) && !archiveRecordOf(nextKey) && !futureOk) return;
    if (feedDateValue() === nextKey) return;
    ui.feedDate = nextKey;
    render();
    if (nextKey !== 'today' && nextKey < todayKey && ARCHIVES.dates.includes(nextKey)) loadArchiveDate(nextKey);
  },
  'feed-simple': () => {
    state.ui.feedSimple = !feedSimpleOn();
    saveState();
    rerenderKeepScroll();
  },
  'feed-lg-toggle': (el) => {
    const key = String(el.dataset.key || '');
    if (!key) return;
    const list = Array.isArray(state.ui.feedCollapsed) ? state.ui.feedCollapsed.slice() : [];
    const i = list.indexOf(key);
    if (i === -1) list.push(key);
    else list.splice(i, 1);
    state.ui.feedCollapsed = list;
    saveState();
    rerenderKeepScroll();
  },
  'scroll-top': () => {
    scrollViewToTop();
  },
  'feed-filter': (el) => {
    const v = el.dataset.value;
    if (!FEED_FILTERS.includes(v) || state.ui.feedFilter === v) return;
    state.ui.feedFilter = v;
    saveState();
    render();
  },
  'feed-reset': () => {
    state.ui.feedSport = 'all';
    state.ui.feedFilter = 'all';
    state.ui.feedLeagues = [];
    saveState();
    render();
    toast('피드 필터를 초기화했어요');
  },
  'feed-league-open': () => {
    const fu = feedUi();
    ui.feedLeagueDraft = fu.leagues.length ? fu.leagues.slice() : FEED_ALL_LEAGUES.slice();
    openSheet('feed-league');
  },
  'feed-league-toggle': (el) => {
    const id = el.dataset.league;
    if (!FEED_ALL_LEAGUES.includes(id)) return;
    if (!Array.isArray(ui.feedLeagueDraft)) ui.feedLeagueDraft = FEED_ALL_LEAGUES.slice();
    const i = ui.feedLeagueDraft.indexOf(id);
    if (i === -1) ui.feedLeagueDraft.push(id);
    else ui.feedLeagueDraft.splice(i, 1);
    renderSheet();
  },
  'feed-league-all': () => {
    ui.feedLeagueDraft = FEED_ALL_LEAGUES.slice();
    renderSheet();
  },
  'feed-league-none': () => {
    ui.feedLeagueDraft = [];
    renderSheet();
  },
  'feed-league-apply': () => {
    const draft = Array.isArray(ui.feedLeagueDraft) ? ui.feedLeagueDraft : FEED_ALL_LEAGUES.slice();
    const picked = FEED_ALL_LEAGUES.filter((id) => draft.includes(id));
    state.ui.feedLeagues = picked.length === 0 || picked.length === FEED_ALL_LEAGUES.length ? [] : picked;
    saveState();
    closeSheet();
    render();
    toast(state.ui.feedLeagues.length ? `${state.ui.feedLeagues.length}개 리그만 모아서 보여요` : '모든 리그를 보여드려요');
  },
  'feed-sound': () => {
    const on = !feedSoundOn();
    state.ui.feedSound = on;
    saveState();
    const btn = document.querySelector('[data-testid="feed-sound"]');
    if (btn) {
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', `알림음 ${on ? '끄기' : '켜기'}`);
      btn.innerHTML = `${ico(on ? 'soundOn' : 'soundOff', 16)}<span>알림음</span>`;
    }
    if (on) playFeedChime();
    toast(on ? '알림음을 켰어요' : '알림음을 껐어요');
  },
  // v2.9.0 — 피드 카드 종 아이콘: 예정뿐 아니라 LIVE·종료 경기도 바로 관심(구독) 토글 · 링크 이동 0
  'feed-bell': (el, ev) => {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    const id = el.dataset.match;
    const m = MATCH_MAP[id];
    if (!m) return;
    const i = state.subscribedMatches.indexOf(id);
    if (i === -1) state.subscribedMatches.push(id);
    else state.subscribedMatches.splice(i, 1);
    saveState();
    rerenderKeepScroll();
    const label = `${TEAMS[m.homeId].short} vs ${TEAMS[m.awayId].short}`;
    if (i === -1) toast(`${label} 관심 경기에 추가했어요`);
    else if (heroInterestOf(m)) toast(`${label} 관심 경기에서 해제했어요 · 관심팀 경기로 계속 표시`);
    else toast(`${label} 관심 경기에서 해제했어요`);
    // v3.2.7 — 종(관심 경기) 변경을 백그라운드 구독 matchIds 에도 동기화
    pushOnBellChanged(i === -1);
  },
  'feed-vote-open': (el) => {
    const id = el.dataset.match;
    if (!MATCH_MAP[id]) return;
    openSheet('vote', { matchId: id });
  },
  'feed-vote-cast': (el) => {
    const id = el.dataset.match;
    const m = MATCH_MAP[id];
    if (!m) return;
    const side = el.dataset.side === 'away' ? 'away' : 'home';
    if (state.votes[id] === side) delete state.votes[id];
    else state.votes[id] = side;
    saveState();
    rerenderKeepScroll();
    if (ui.sheet && ui.sheet.type === 'vote') renderSheet();
    const teamShort = side === 'home' ? TEAMS[m.homeId].short : TEAMS[m.awayId].short;
    toast(state.votes[id] ? `${teamShort}에 투표했어요` : '투표를 취소했어요');
  },
  'home-sport': (el) => {
    state.ui.homeSport = el.dataset.value;
    saveState();
    render();
  },
  'hero-dot': (el) => {
    const i = Number(el.dataset.i) || 0;
    if (typeof ui.carouselGo === 'function') ui.carouselGo(i);
  },
  'home-cat': (el) => {
    state.ui.schedSport = el.dataset.sport || 'all';
    state.ui.schedLeague = 'all';
    state.ui.schedDate = 'today';
    state.ui.schedDateAuto = true;
    saveState();
    navigateTo('#/schedule');
  },
  'home-live-all': () => {
    // v3.2.2 — 일정 탭은 예정 경기 전용(LIVE·종료 제외)이므로 'LIVE 전체'는 홈 피드의 진행 중 섹션으로 바로 이동한다
    const goLive = () => {
      const target = document.querySelector('#view [data-testid^="feed-sport-live-"]');
      if (!target) {
        toast('지금은 진행 중인 경기가 없어요');
        return;
      }
      const top = target.getBoundingClientRect().top - viewEl.getBoundingClientRect().top + viewEl.scrollTop - 8;
      viewEl.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    };
    const r = ui.route || parseRoute();
    if (r.name !== 'home') {
      navigateTo('#/home');
      setTimeout(goLive, 200);
    } else {
      goLive();
    }
  },
  'open-koreans': () => openSheet('koreans'),
  'kr-open': (el) => {
    closeSheet({ nav: true });
    navigateTo(`#/match/${el.dataset.match}`);
  },
  'korean-filter': (el) => {
    state.ui.koreanFilter = el.dataset.value || 'all';
    saveState();
    renderSheet();
  },
  'korean-player': (el) => {
    const name = el.dataset.name || '';
    const k = (KOREAN_EXTRA || []).find((x) => x.name === name) || {};
    openSheet('player', { name, teamId: k.teamId || '', teamName: k.teamName || '', note: k.note || '' });
  },
  'open-hotrooms': () => openSheet('hotrooms'),
  'open-subs': () => openSheet('subs'),
  'open-support': () => openSheet('support'),
  'open-team-sheet': (el) => openSheet('team', { id: el.dataset.team }),
  'vote': (el) => {
    const id = el.dataset.match;
    const side = el.dataset.side === 'away' ? 'away' : 'home';
    if (state.votes[id] === side) delete state.votes[id];
    else state.votes[id] = side;
    saveState();
    render();
    toast(state.votes[id] ? `${side === 'home' ? TEAMS[MATCH_MAP[id].homeId].short : TEAMS[MATCH_MAP[id].awayId].short}에 투표했어요` : '투표를 취소했어요');
  },
  'fin-tab': (el) => {
    const id = el.dataset.match || (ui.route && ui.route.id);
    if (!id) return;
    if (!state.ui.finTab) state.ui.finTab = {};
    // v3.3.25 — 종료 경기방 3탭: 결과(summary) / 경기 정보·분석(analysis) / 프리뷰(preview) · tab=lineup 은 analysis 로 폴백
    const t = el.dataset.tab === 'lineup' ? 'analysis' : el.dataset.tab;
    state.ui.finTab[id] = ['summary', 'analysis', 'preview'].includes(t) ? t : 'summary';
    render();
  },
  // v3.3.21 — 축구 라인업 [피치 | 대칭 표] 토글 (기본 피치 · 스크롤 위치 유지)
  'lineup-view': (el) => {
    const id = el.dataset.match || (ui.route && ui.route.id);
    if (!id) return;
    ui.lineupView = ui.lineupView || {};
    ui.lineupView[id] = el.dataset.view === 'table' ? 'table' : 'pitch';
    rerenderKeepScroll();
  },
  // v3.3.7 — 문자 중계 카드 접기/펴기 (진행 중: 최신 8건 ↔ 전체 · 종료: 접힘 ↔ 펼침)
  'toggle-scoring': (el) => {
    const id = el.dataset.match || (ui.route && ui.route.id);
    if (!id) return;
    ui.scoringOpen = ui.scoringOpen || {};
    ui.scoringOpen[id] = !ui.scoringOpen[id];
    rerenderKeepScroll();
  },
  'set-fontsize': (el) => {
    const v = FONT_SCALE[el.dataset.value] ? el.dataset.value : 'normal';
    state.fontSize = v;
    saveState();
    applyAppearance();
    render();
    toast(v === 'small' ? '글자 크기를 작게 했어요' : v === 'large' ? '글자 크기를 크게 했어요' : '글자 크기를 보통으로 했어요');
  },
  'set-theme': (el) => {
    state.theme = el.dataset.value === 'light' ? 'light' : 'dark';
    saveState();
    applyAppearance();
    render();
    toast(state.theme === 'dark' ? '다크 테마로 바꿨어요' : '라이트 테마로 바꿨어요');
  },
  'tracker-toggle': () => {
    const m = ui.route && ui.route.name === 'match' ? MATCH_MAP[ui.route.id] : null;
    if (!m) return;
    const tr = trackers[m.id];
    if (tr) tr.toggle();
    // v3.0.1 — 경기판 펼침 상태를 localStorage에 유지
    if (tr) {
      if (!state.ui.trackerOpen) state.ui.trackerOpen = {};
      state.ui.trackerOpen[m.id] = !tr.collapsed;
      saveState();
    }
  },
  'sim-panel-toggle': () => {
    const id = ui.route && ui.route.name === 'match' ? ui.route.id : '';
    if (!id) return;
    const open = !ui.demoOpen[id];
    ui.demoOpen[id] = open;
    const wrap = $('simControls');
    if (wrap) wrap.hidden = !open;
    const btn = document.querySelector('[data-testid="sim-panel-toggle"]');
    if (btn) {
      btn.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    }
    toast(open ? '시연 제어를 열었어요' : '시연 제어를 접었어요');
  },
  // v3.2.2 — 일정 탭은 예정 경기 전용: 날짜(오늘/내일/전체)·종목·리그 필터만 둔다
  'sched-date': (el) => {
    state.ui.schedDate = el.dataset.value;
    state.ui.schedDateAuto = false;
    saveState();
    render();
  },
  'sched-sport': (el) => {
    state.ui.schedSport = el.dataset.value;
    const cur = LEAGUES_META.find((l) => l.id === state.ui.schedLeague);
    if (state.ui.schedLeague && state.ui.schedLeague !== 'all' && (!cur || (state.ui.schedSport !== 'all' && cur.sport !== state.ui.schedSport))) state.ui.schedLeague = 'all';
    saveState();
    render();
  },
  'sched-league': (el) => {
    state.ui.schedLeague = el.dataset.value || 'all';
    if (state.ui.schedLeague !== 'all') {
      const lg = LEAGUES_META.find((l) => l.id === state.ui.schedLeague);
      if (lg) state.ui.schedSport = lg.sport;
    }
    saveState();
    render();
  },
  'sched-reset': () => {
    state.ui.schedDateAuto = true;
    state.ui.schedDate = 'today';
    state.ui.schedSport = 'all';
    state.ui.schedLeague = 'all';
    syncAutoSchedDate();
    saveState();
    render();
    toast('일정 필터를 초기화했어요');
  },
  'standings-sport': (el) => {
    // v2.8.0 — 1차 탭(축구·농구·배구·야구): 종목의 마지막으로 보던 표(없으면 첫 리그)로 바로 연다
    const sport = el.dataset.sport;
    const def = STANDINGS_SPORTS.find((s) => s.sport === sport);
    if (!def) return;
    const cur = normalizeStandingsTab(state.ui.standingsLeague);
    if (STANDINGS_SPORT_OF_TAB[cur] === sport) return;
    const bySport = state.ui.standingsBySport || {};
    const next = def.leagues.includes(bySport[sport]) ? bySport[sport] : def.leagues[0];
    state.ui.standingsLeague = next;
    state.standingsSort[next] = { key: 'rank', dir: 'asc' };
    saveState();
    render();
  },
  'standings-league': (el) => {
    const id = normalizeStandingsTab(el.dataset.league);
    state.ui.standingsLeague = id;
    const sport = STANDINGS_SPORT_OF_TAB[id];
    if (sport) state.ui.standingsBySport = { ...(state.ui.standingsBySport || {}), [sport]: id };
    // v2.7.0 — 리그를 바꾸면 정렬을 초기화해 항상 1위부터 연다 (NBA 16위·V리그 7위부터 열리던 문제)
    state.standingsSort[id] = { key: 'rank', dir: 'asc' };
    saveState();
    render();
  },
  'standings-mode': (el) => {
    // v2.8.0 — 기본(6열) ↔ 상세(전체 열) 전환. 지금 정렬 기준이 새 보기에 없으면 공식 순위로 되돌린다
    // v2.8.2 — 표 아래에서 전환해도 보던 스크롤 위치를 그대로 유지(맨 위로 튀지 않음)
    const mode = el.dataset.mode === 'detail' ? 'detail' : 'basic';
    if ((state.ui.standingsMode || 'basic') === mode) return;
    state.ui.standingsMode = mode;
    const id = normalizeStandingsTab(state.ui.standingsLeague);
    const tbl = standingsTable(id);
    const visKeys = standingViewColumns(tbl, mode).map((c) => c.key);
    const sort = state.standingsSort[id];
    if (sort && sort.key !== 'rank' && !visKeys.includes(sort.key)) state.standingsSort[id] = { key: 'rank', dir: 'asc' };
    saveState();
    const keepTop = viewEl.scrollTop;
    render();
    if (keepTop > 0) {
      viewEl.scrollTop = keepTop;
      requestAnimationFrame(() => {
        viewEl.scrollTop = keepTop;
      });
    }
  },
  'sort-standings': (el) => {
    const leagueId = normalizeStandingsTab(state.ui.standingsLeague);
    const key = el.dataset.key;
    const cur = state.standingsSort[leagueId];
    let dir;
    if (cur && cur.key === key) dir = cur.dir === 'desc' ? 'asc' : 'desc';
    else dir = key === 'rank' ? 'asc' : 'desc';
    state.standingsSort[leagueId] = { key, dir };
    saveState();
    const keepTop = viewEl.scrollTop;
    render();
    if (keepTop > 0) {
      viewEl.scrollTop = keepTop;
      requestAnimationFrame(() => {
        viewEl.scrollTop = keepTop;
      });
    }
    const labelEl = el.querySelector('.st-th-label');
    const label = (labelEl ? labelEl.textContent : el.textContent).trim();
    toast(`${label} 기준 · ${dir === 'asc' ? '낮은 순' : '높은 순'}`);
  },

  'news-sport': (el) => {
    state.ui.newsSport = el.dataset.value;
    saveState();
    render();
  },
  'news-more': (el) => {
    state.ui.newsSport = el.dataset.value;
    saveState();
    render();
    if (typeof viewEl !== 'undefined' && viewEl.scrollTo) viewEl.scrollTo(0, 0);
  },
  'news-tab': (el) => {
    state.ui.newsTab = el.dataset.value;
    saveState();
    render();
  },
  'open-news': (el) => openSheet('news', { id: el.dataset.id }),
  'open-highlight': (el) => openSheet('highlight', { id: el.dataset.id }),

  'my-sport': (el) => {
    state.mySport = el.dataset.value;
    saveState();
    render();
  },
  // v3.3.30 — MY 관심 팀 고르기: 종목 칩 → 리그 칩(남녀 구분) → 리그 접기/펴기
  'my-fav-sport': (el) => {
    const v = el.dataset.value || 'all';
    state.ui.myFavSport = v === 'all' || SPORTS.some((s) => s.id === v) ? v : 'all';
    state.ui.myFavLeague = 'all';
    saveState();
    render();
  },
  'my-fav-league': (el) => {
    state.ui.myFavLeague = el.dataset.value || 'all';
    saveState();
    render();
  },
  'my-fav-league-toggle': (el) => {
    const key = el.dataset.league;
    if (!key) return;
    const grp = el.closest('.my-fav-league');
    const isOpen = !!(grp && grp.classList.contains('is-open'));
    state.ui.myFavOpen = { ...(state.ui.myFavOpen && typeof state.ui.myFavOpen === 'object' ? state.ui.myFavOpen : {}), [key]: !isOpen };
    saveState();
    render();
  },
  'my-toggle-teams': () => {
    state.ui.myTeamsExpanded = !state.ui.myTeamsExpanded;
    saveState();
    render();
  },
  'choose-team': (el) => {
    const id = el.dataset.team;
    state.favoriteTeamId = id;
    state.mySport = TEAMS[id].sport;
    saveState();
    render();
    toast(`${TEAMS[id].name}을(를) 관심팀으로 설정했어요 · 홈에 반영`);
  },
  'toggle-setting': (el) => {
    const key = el.dataset.key;
    state.settings[key] = !state.settings[key];
    saveState();
    render();
    toast(`${setSettingLabel(key)} ${state.settings[key] ? '켜짐' : '꺼짐'}`);
    // v3.2.7 — 항목별 ON/OFF 를 백그라운드 구독 prefs 에도 동기화
    if (state.push && state.push.enabled) pushSyncSubscription();
  },
  // v3.0.2 — 경기 푸시 알림의 `알림음` 스위치(홈 피드 알림음과 같은 설정)
  'toggle-sound': () => {
    const on = !feedSoundOn();
    state.ui.feedSound = on;
    saveState();
    if (on) playFeedChime();
    render();
    toast(on ? '알림음을 켰어요' : '알림음을 껐어요');
  },
  // v3.0.2 — 팬 · 활동 알림 항목별 ON/OFF (localStorage 영속 · 끈 항목은 생성·배지 카운트 제외)
  'toggle-fan-notif': (el) => {
    const key = el.dataset.key;
    if (!FAN_NOTIF_KINDS.includes(key)) return;
    state.v3.fanNotifPrefs = normalizeFanNotifPrefs(state.v3.fanNotifPrefs);
    const next = state.v3.fanNotifPrefs[key] === false;
    state.v3.fanNotifPrefs[key] = next;
    saveState();
    if (next) {
      if (key === 'myGrade') syncMyGradeNotifications();
      else if (key === 'fanPred') syncFanPredictionNotifications();
    }
    render();
    toast(`${FAN_NOTIF_PREF_LABEL[key]} 알림을 ${next ? '켰어요' : '껐어요'}`);
  },
  // v3.3.30 — 알림음 고르기: 4종 중 하나를 선택 (알림음이 켜져 있으면 바로 그 소리로 들려준다)
  'sound-select': (el) => {
    const id = el.dataset.value;
    const meta = ALERT_SOUNDS.find((s) => s.id === id);
    if (!meta) return;
    state.ui.feedSoundId = meta.id;
    saveState();
    if (feedSoundOn()) playAlertSound(meta.id);
    rerenderKeepScroll();
    toast(feedSoundOn() ? `알림음을 「${meta.name}」${josaRo(meta.name)} 바꿨어요` : `알림음을 「${meta.name}」${josaRo(meta.name)} 골랐어요 · 스위치를 켜면 이 소리로 울려요`);
  },
  // v3.3.3 — 알림음 미리 듣기: 알림음이 켜져 있으면 그 알림음을 즉시 재생 (꺼져 있으면 토글을 그대로 존중해 조용히 안내)
  'sound-preview': (el) => {
    const id = el && el.dataset ? el.dataset.value : '';
    const meta = alertSoundMeta(id || alertSoundId());
    if (!feedSoundOn()) {
      toast('알림음이 꺼져 있어요 · 알림음을 켜면 미리 들을 수 있어요');
      return;
    }
    const ok = playAlertSound(meta.id);
    toast(ok ? `${meta.name}${josaRo(meta.name)} 미리 들려드려요` : '이 브라우저에서는 알림음을 재생할 수 없어요');
  },
  'notif-test': () => {
    if (typeof Notification === 'undefined') {
      toast('이 브라우저는 알림을 지원하지 않아요');
      return;
    }
    doNotifTest();
  },
  // v3.2.7 — 폰 백그라운드 알림(Web Push) 토글 · 전체 경기 · 테스트 발송
  'toggle-push': async () => {
    try {
      if (pushConfiguredOn()) {
        await pushDisable();
        if (ui.route && ui.route.name === 'my') render();
        toast('폰 백그라운드 알림을 껐어요');
        return;
      }
      const r = await pushEnable();
      await refreshPushSubscriptionState();
      if (ui.route && ui.route.name === 'my') render();
      toast(r && r.ok ? '폰 백그라운드 알림을 켰어요 · 테스트 알림으로 확인해 보세요' : pushErrorMessage(r && r.error));
    } catch (err) {
      toast(pushErrorMessage(err && err.message));
    }
  },
  // v3.2.8 — '백그라운드 알림 연결하기' CTA: 권한은 이미 허용됐는데 구독이 없을 때 한 번에 연결
  'push-connect': async () => {
    try {
      const r = await pushEnable();
      await refreshPushSubscriptionState();
      if (ui.route && ui.route.name === 'my') render();
      toast(r && r.ok ? '백그라운드 알림을 연결했어요 · 테스트 알림으로 확인해 보세요' : pushErrorMessage(r && r.error));
    } catch (err) {
      toast(pushErrorMessage(err && err.message));
    }
  },
  'push-test': async () => {
    try {
      const r = await pushSendTest();
      await refreshPushSubscriptionState();
      if (ui.route && ui.route.name === 'my') render();
      toast(r && r.ok ? '테스트 알림을 보냈어요 · 잠금화면을 확인해 보세요' : pushErrorMessage(r && r.error));
    } catch (err) {
      toast(pushErrorMessage(err && err.message));
    }
  },
  // v3.2.7 — 인앱 실시간 팝업을 누르면 그 경기방으로 이동
  'live-pop-go': (el) => {
    const id = el.dataset.match;
    dismissAllLivePopups();
    if (id && MATCH_MAP[id]) {
      location.hash = matchHref(id, 'home');
    }
  },
  'pwa-install': () => doInstall(),
  'dismiss-install': () => {
    state.installDismissed = true;
    saveState();
    render();
    toast('설치 배너를 숨겼어요. MY에서 다시 설치할 수 있어요');
  },
  'install-guide': () => openSheet('install-guide'),

  'open-notice': () => openSheet('notice'),
  'open-terms': () => openSheet('terms'),
  'open-privacy': () => openSheet('privacy'),
  'open-delete': () => openSheet('delete'),
  'delete-reason': (el) => {
    ui.deleteReason = el.dataset.reason;
    renderSheet();
  },
  'delete-confirm': () => doDeleteAccount(),
  'reset-data': () => openSheet('reset'),
  'reset-confirm': () => doResetData(),

  'live-tab': (el) => {
    const id = ui.route.id;
    // v3.3.25 — 진행 중 경기방 3탭: 중계(chat) / 경기 정보·분석(analysis) / 프리뷰(preview) · tab=lineup 은 analysis 로 폴백
    const want = el.dataset.tab === 'lineup' ? 'analysis' : el.dataset.tab;
    const tab = ['chat', 'analysis', 'preview'].includes(want) ? want : 'chat';
    ui.liveTab[id] = tab;
    render();
    // v2.8.2 — 통계·라인업 탭: 내용이 위 sticky 헤더에 가리지 않고 바로 보이게 스크롤을 맞춘다
    // v3.0.1 — sticky 헤더가 탭 바 하나로 줄어서, 탭 바 바로 아래에 패널 첫 카드가 오도록 맞춘다
    if (tab !== 'chat') alignRoomPanelToTabs();
  },
  'up-tab': (el) => {
    // v3.3.25 — 예정 경기방 2탭: 경기 정보(analysis) / 프리뷰(preview) · tab=lineup 은 analysis 로 폴백
    const id = el.dataset.match || (ui.route && ui.route.id);
    const mm = id ? MATCH_MAP[id] : null;
    if (!mm || mm.status !== 'upcoming') return;
    const tab = el.dataset.tab === 'lineup' ? 'analysis' : el.dataset.tab;
    if (!['analysis', 'preview'].includes(tab)) return;
    ui.upTab[id] = tab;
    render();
    alignRoomPanelToTabs();
  },
  like: (el) => {
    // 종료된 경기(응원방 마감)에서는 좋아요를 받지 않는다
    if (ui.route && ui.route.name === 'match') {
      const mm = MATCH_MAP[ui.route.id];
      if (mm && effectiveStatus(mm) === 'finished') return;
    }
    const id = el.dataset.id;
    const i = state.likedIds.indexOf(id);
    const liked = i === -1;
    if (liked) state.likedIds.push(id);
    else state.likedIds.splice(i, 1);
    saveState();
    el.classList.toggle('liked', liked);
    el.setAttribute('aria-pressed', String(liked));
    el.innerHTML = `${ico(liked ? 'heartFill' : 'heart', 14)}<span class="like-n">${likeCount(id)}</span>`;
  },
  'sim-toggle': () => {
    const id = ui.route.id;
    const sim = simStore[id];
    if (!sim) return;
    if (sim.real) {
      toast('이 경기는 실시간으로 유지돼요');
      return;
    }
    if (sim.finished) {
      destroySim(id);
      simStore[id] = new LiveSim(MATCH_MAP[id]).init();
      render();
      return;
    }
    sim.playing = !sim.playing;
    syncControls(sim);
    toast(sim.playing ? '중계를 재생했어요' : '중계를 일시정지했어요');
  },
  'sim-speed': (el) => {
    const sim = simStore[ui.route.id];
    if (!sim || sim.real) return;
    sim.speed = Number(el.dataset.speed) || 1;
    syncControls(sim);
  },
  // v2.5.2 — 묶음 수신 (3연속): 득점/이벤트 3건을 0ms에 동시에 동기화 큐로 투입한다
  'sim-burst': () => {
    const id = ui.route && ui.route.name === 'match' ? ui.route.id : '';
    const sim = simStore[id];
    if (!sim || sim.real) return;
    const n = sim.pushBurst(3);
    updateSyncIndicator(sim);
    toast(`묶음 수신 ${n}건을 동기화 큐에 넣었어요`);
  },
  'sim-next': () => {
    const id = ui.route.id;
    const sim = simStore[id];
    if (!sim) return;
    if (sim.real) {
      toast('이 경기는 실시간으로 유지돼요');
      return;
    }
    const ok = sim.nextEvent();
    if (!ok) {
      toast('마지막 이벤트까지 봤어요');
      return;
    }
    if (sim.finished) {
      ui.activeSimId = null;
      render();
      return;
    }
    updateLiveDom(sim);
    syncControls(sim);
  },
  'sim-reset': () => {
    const id = ui.route.id;
    if (simStore[id] && simStore[id].real) {
      toast('이 경기는 실시간으로 유지돼요');
      return;
    }
    destroySim(id);
    simStore[id] = new LiveSim(MATCH_MAP[id]).init();
    render();
    toast('중계를 처음부터 다시 시작했어요');
  },
  'sim-replay': (el) => {
    const id = el.dataset.match || ui.route.id;
    destroySim(id);
    simStore[id] = new LiveSim(MATCH_MAP[id]).init();
    ui.liveTab[id] = 'chat';
    render();
    toast('AI 중계를 다시 시작했어요');
  },

  'search-fill': (el) => {
    ui.searchQuery = el.dataset.q || '';
    addRecentSearch(ui.searchQuery);
    const inp = $('searchInput');
    if (inp) {
      inp.value = ui.searchQuery;
      const clr = document.querySelector('.search-clear');
      if (clr) clr.hidden = !ui.searchQuery;
    }
    renderSearchResults(ui.searchQuery);
    if (inp) inp.focus();
  },
  'search-clear': () => {
    ui.searchQuery = '';
    const inp = $('searchInput');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    const clr = document.querySelector('.search-clear');
    if (clr) clr.hidden = true;
    renderSearchResults('');
  },
  'search-recent-del': (el) => {
    const q = el.dataset.q || '';
    state.recentSearches = (state.recentSearches || []).filter((x) => x !== q);
    saveState();
    renderSearchResults(ui.searchQuery);
    toast('최근 검색어를 지웠어요');
  },
  'search-recent-clear': () => {
    state.recentSearches = [];
    saveState();
    renderSearchResults(ui.searchQuery);
    toast('최근 검색어를 모두 지웠어요');
  },
  'search-open': (el) => {
    const type = el.dataset.type;
    const id = el.dataset.id;
    addRecentSearch(ui.searchQuery);
    if (type === 'team') {
      // v2.6.0 — 팀 검색 결과 → 팀 정보 화면(시트): 순위 · 일정 · 관심팀 설정
      openSheet('team', { id });
    } else if (type === 'player') {
      // v2.6.0 — 선수 검색 결과 → 선수 정보 화면(시트)
      const idx = id.indexOf(':');
      const teamId = idx >= 0 ? id.slice(0, idx) : '';
      const name = idx >= 0 ? id.slice(idx + 1) : id;
      const k = (KOREAN_EXTRA || []).find((x) => x.name === name) || {};
      openSheet('player', { name, teamId, teamName: k.teamName || '', note: k.note || '' });
    } else if (type === 'league') {
      const lg = LEAGUES_META.find((l) => l.id === id);
      if (lg) {
        state.ui.schedSport = lg.sport;
        state.ui.schedLeague = lg.id;
        state.ui.schedDate = 'all';
        state.ui.schedDateAuto = false;
        saveState();
        toast(`${lg.name} 일정을 열었어요`);
      }
      navigateTo('#/schedule');
    } else if (type === 'match') {
      navigateTo(`#/match/${id}`);
    } else if (type === 'news') {
      openSheet('news', { id });
    } else if (type === 'highlight') {
      openSheet('highlight', { id });
    }
  },
  'team-set-fav': (el) => {
    const id = el.dataset.team;
    state.favoriteTeamId = id;
    state.mySport = TEAMS[id].sport;
    saveState();
    closeSheet();
    render();
    toast(`${TEAMS[id].name}을(를) 관심팀으로 설정했어요`);
  },
};
function refreshPredictDraftUI() {
  const m = curMatch();
  if (!m) return;
  const d = predictDraftOf(m);
  document.querySelectorAll('.v3-pick-btn').forEach((b) => {
    const on = b.dataset.pick === d.pick;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const hEl = document.querySelector('[data-testid="v3-score-home"]');
  const aEl = document.querySelector('[data-testid="v3-score-away"]');
  if (hEl) hEl.textContent = String(d.h);
  if (aEl) aEl.textContent = String(d.a);
  // v3.2.0 — 총 득점 흐름 칩 상태만 반영 (승리 폭 제거)
  document.querySelectorAll('.v3-xchip[data-act="v3-flow"]').forEach((b) => {
    const on = b.dataset.val === d.flow;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

Object.assign(ACTIONS, {
  // ── 승부 예상 ───────────────────────────────────────────────────────────
  'v3-pick': (el) => {
    const m = curMatch();
    // v3.0.8 — 승부 예상 입력은 예정 경기에서만 (진행 중·종료 경기는 폼 자체가 없다)
    if (!m || m.status !== 'upcoming') return;
    const d = predictDraftOf(m);
    const pick = el.dataset.pick;
    if (!['home', 'draw', 'away'].includes(pick)) return;
    if (pick === 'draw' && m.sport !== 'football') return;
    d.pick = pick;
    const max = scoreMaxOf(m.sport);
    // 선택한 승리 팀과 예상 스코어가 어긋나지 않게 자동 보정
    if (pick === 'draw') d.a = d.h;
    else if (pick === 'home' && d.h <= d.a) d.h = Math.min(max, d.a + 1);
    else if (pick === 'away' && d.a <= d.h) d.a = Math.min(max, d.h + 1);
    refreshPredictDraftUI();
  },
  // v3.2.0 — 총 득점 흐름 선택 칩 (다시 누르면 선택 해제 = 저장 안 함)
  'v3-flow': (el) => {
    const m = curMatch();
    if (!m || m.status !== 'upcoming') return;
    const d = predictDraftOf(m);
    const val = el.dataset.val;
    if (!['low', 'high'].includes(val)) return;
    d.flow = d.flow === val ? null : val;
    refreshPredictDraftUI();
  },
  'v3-score': (el) => {
    const m = curMatch();
    if (!m || m.status !== 'upcoming') return;
    const d = predictDraftOf(m);
    const side = el.dataset.side === 'away' ? 'a' : 'h';
    const delta = Number(el.dataset.delta) || 0;
    const max = scoreMaxOf(m.sport);
    d[side] = Math.max(0, Math.min(max, (Number(d[side]) || 0) + delta));
    // 스코어에 맞춰 승부 선택을 자동 동기화 (예: 2:1 → 홈 승, 1:1 → 무승부)
    if (m.sport === 'football') d.pick = d.h > d.a ? 'home' : d.h < d.a ? 'away' : 'draw';
    else if (d.h !== d.a) d.pick = d.h > d.a ? 'home' : 'away';
    refreshPredictDraftUI();
  },
  'v3-edit-predict': () => {
    const cm = curMatch();
    if (!cm || cm.status !== 'upcoming') return;
    const form = document.querySelector('[data-testid="v3-predict-form"]');
    const inp = $('v3ReasonInput');
    if (form && form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (inp) inp.focus();
    toast('아래 내 승부 예상에서 고친 뒤 예상 수정을 눌러 주세요');
  },
  'v3-predict-sort': (el) => {
    const s = el.dataset.sort;
    if (!['hit', 'popular', 'latest'].includes(s)) return;
    state.ui.v3PredSort = s;
    saveState();
    rerenderKeepScroll();
    toast(s === 'hit' ? '적중률순으로 정렬했어요' : s === 'popular' ? '인기순으로 정렬했어요' : '최신순으로 정렬했어요');
  },
  'v3-follow': (el) => toggleV3List('following', el.dataset.fan),
  'v3-fan': (el) => toggleV3List('fanOf', el.dataset.fan),
  'v3-like': (el) => {
    const id = el.dataset.id;
    if (!id) return;
    const i = state.likedIds.indexOf(id);
    const liked = i === -1;
    if (liked) state.likedIds.push(id);
    else state.likedIds.splice(i, 1);
    saveState();
    const base = Number(el.dataset.base) || 8;
    el.classList.toggle('on', liked);
    el.setAttribute('aria-pressed', String(liked));
    el.innerHTML = `${ico(liked ? 'heartFill' : 'heart', 14)} <b>${base + (liked ? 1 : 0)}</b>`;
  },
  'v3-cheer': (el) => {
    const id = el.dataset.id || '';
    const fanId = el.dataset.fan || '';
    const kind = el.dataset.kind === 'fan' ? 'fan' : 'cheer';
    if (kind === 'fan') {
      if (!fanId) return;
      const arr = state.v3.fanOf;
      const i = arr.indexOf(fanId);
      if (i === -1) arr.push(fanId);
      else arr.splice(i, 1);
      saveState();
      // v3.0.2 — 팬가입한 회원이 예상을 올리면 팬 · 활동 알림
      if (i === -1) syncFanPredictionNotifications(fanId);
      refreshCheerButtons();
      const fan = fanById(v3Fans(), fanId);
      toast(i === -1 ? `${fan ? fan.name : '회원'} 팬을 눌렀어요 · 팬 +1` : `${fan ? fan.name : '회원'} 팬을 취소했어요 · 팬 −1`);
    } else {
      if (!id) return;
      if (state.v3.cheerPicks[id]) delete state.v3.cheerPicks[id];
      else state.v3.cheerPicks[id] = true;
      saveState();
      refreshCheerButtons();
      toast(state.v3.cheerPicks[id] ? '응원을 눌렀어요 · 응원 +1' : '응원을 취소했어요 · 응원 −1');
    }
  },
  // ── 신고 ───────────────────────────────────────────────────────────────
  'open-report': (el) => {
    ui.v3Report = { reason: '광고·스팸' };
    openSheet('report', { kind: el.dataset.kind || 'chat', target: el.dataset.target || '', text: el.dataset.text || '' });
  },
  'report-reason': (el) => {
    ui.v3Report = { reason: el.dataset.reason || '기타' };
    renderSheet();
  },
  'report-submit': () => {
    const s = ui.sheet;
    if (!s || s.type !== 'report') return;
    const rep = ui.v3Report || { reason: '광고·스팸' };
    state.v3.reports.push({ kind: s.kind, target: s.target, reason: rep.reason, text: String(s.text || '').slice(0, 120), matchId: curMatchId(), at: Date.now() });
    saveState();
    shell.dataset.reports = String(state.v3.reports.length);
    closeSheet();
    toast('신고가 접수됐어요 · 운영팀이 확인합니다');
  },
  'v3-share-native': async () => {
    const s = ui.sheet;
    const text = s && s.text ? s.text : '';
    const title = 'TEAMLOOK SPORTS';
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url: location.href });
        toast('공유했어요');
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(`${text} · ${location.href}`);
        copied = true;
      }
    } catch (err) {
      copied = false;
    }
    toast(copied ? '공유 문구를 복사했어요' : '이 브라우저는 바로 공유를 지원하지 않아요 · 이미지 저장을 눌러 주세요');
  },
  // ── 출석 · MY ──────────────────────────────────────────────────────────
  'attend-check': () => {
    const key = attendedTodayKey();
    if (!state.v3.attendance.includes(key)) {
      state.v3.attendance.push(key);
      saveState();
      // v3.0.2 — 출석 체크하면 새 팬이 내 팬클럽에 가입 (끈 항목이면 생성 안 됨)
      const nf = simulateNewFan();
      rerenderKeepScroll();
      toast(`출석 체크 완료! 연속 출석 ${attendStreak()}일 · 출석 완료 +1${nf ? ' · 새 팬이 가입했어요' : ''}`);
    } else {
      toast('오늘 출석은 이미 완료했어요');
    }
  },
  'open-my-predicts': () => openSheet('my-predicts'),
  'my-pred-open': (el) => {
    const id = el.dataset.match;
    const m = MATCH_MAP[id];
    if (!m) return;
    closeSheet({ nav: true });
    const finished = effectiveStatus(m) === 'finished' || m.status === 'finished';
    const upcoming = m.status === 'upcoming' && !finished;
    // v3.0.8 — 승부 예상 탭은 예정 경기방에만: 진행 중·종료 경기는 기본 탭으로 연다
    ui.pendingMatchTab = { id, tab: upcoming ? 'predict' : 'chat', finTab: finished ? 'summary' : null };
    navigateTo(`#/match/${id}`);
    if (location.hash === `#/match/${id}`) render();
  },
  'open-my-fans': () => openSheet('my-fans'),
  'open-ranking-info': () => openSheet('ranking-info'),
  // ── 랭킹 ───────────────────────────────────────────────────────────────
  'rank-tab': (el) => {
    const t = el.dataset.tab;
    if (!['hit', 'streak', 'popular', 'club'].includes(t)) return;
    state.ui.v3RankTab = t;
    saveState();
    render();
    viewEl.scrollTop = 0;
  },
  'rank-league': (el) => {
    const l = el.dataset.league;
    if (!LEAGUE_CHIPS.some((c) => c.id === l)) return;
    state.ui.v3RankLeague = l;
    saveState();
    render();
    viewEl.scrollTop = 0;
  },
  'club-cheer': (el) => {
    const id = el.dataset.club;
    if (!id) return;
    if (!state.v3.fanClubCheers || typeof state.v3.fanClubCheers !== 'object') state.v3.fanClubCheers = {};
    const on = !!state.v3.fanClubCheers[id];
    if (on) delete state.v3.fanClubCheers[id];
    else state.v3.fanClubCheers[id] = true;
    saveState();
    rerenderKeepScroll();
    toast(on ? '응원을 취소했어요' : '응원 +1 · 주간 응원 점수에 더했어요');
  },
  'club-join': (el) => {
    // v3.0.1 — 회원 개인 팬클럽 팬가입: 그 회원의 팬가입(state.v3.fanOf)과 같은 상태·토글
    const id = el.dataset.club;
    if (!id) return;
    const c = v3Clubs().find((x) => x.id === id);
    if (!c) return;
    toggleV3List('fanOf', c.fanId);
  },
});


// -----------------------------------------------------------------------------
// 20. 이벤트 위임
// -----------------------------------------------------------------------------
// v2.7.0 — 순위표 행을 드래그·스크롤한 뒤 손을 떼면 팀 정보 팝업이 열리던 문제 방지
const ROW_DRAG = { x: 0, y: 0, moved: false, tracking: false };
document.addEventListener(
  'pointerdown',
  (e) => {
    ROW_DRAG.tracking = true;
    ROW_DRAG.moved = false;
    ROW_DRAG.x = e.clientX;
    ROW_DRAG.y = e.clientY;
  },
  true
);
document.addEventListener(
  'pointermove',
  (e) => {
    if (!ROW_DRAG.tracking) return;
    if (Math.hypot(e.clientX - ROW_DRAG.x, e.clientY - ROW_DRAG.y) > 8) ROW_DRAG.moved = true;
  },
  true
);
document.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length !== 1) return;
    ROW_DRAG.tracking = true;
    ROW_DRAG.moved = false;
    ROW_DRAG.x = e.touches[0].clientX;
    ROW_DRAG.y = e.touches[0].clientY;
  },
  { capture: true, passive: true }
);
document.addEventListener(
  'touchmove',
  (e) => {
    if (!ROW_DRAG.tracking || e.touches.length !== 1) return;
    if (Math.hypot(e.touches[0].clientX - ROW_DRAG.x, e.touches[0].clientY - ROW_DRAG.y) > 8) ROW_DRAG.moved = true;
  },
  { capture: true, passive: true }
);

document.addEventListener('click', (e) => {
  const anchor = e.target.closest('a[href]');
  const actEl = e.target.closest('[data-act]');
  if (anchor && !actEl) {
    const rawHref = anchor.getAttribute('href') || '';
    const curHash = location.hash || '#/home';
    // v3.3.5 — 링크 클릭은 '새 화면으로 이동(push)' — 해시가 실제로 바뀌는 경우에만 push 플래그를 세운다
    let nextHash = '';
    try {
      const u = new URL(anchor.href, location.href);
      if (u.origin === location.origin && u.pathname === location.pathname && u.search === location.search) nextHash = u.hash || '#/home';
    } catch (err) {
      /* 외부 링크·특수 href 는 해시 이동이 아니다 */
    }
    if (nextHash && nextHash === curHash) {
      // 현재 화면과 같은 주소의 링크(하단 탭 다시 누르기·홈 로고): 새 화면 이동이 아니므로 push 플래그를 세우지 않는다
      //   v3.3.0 은 여기서 '링크 클릭' 플래그를 세워 두어 다음 뒤로가기 복원을 삼켰고, 탭을 다시 누르면 맨 위로 가던 동작도 사라졌다
      bumpAction(`link:${rawHref}`);
      if (anchor.closest('#tabbar') || rawHref === '#/home') {
        e.preventDefault();
        ui.pushHash = '';
        ui.restoreHash = '';
        cancelScrollPin();
        viewEl.scrollTop = 0;
        if (rawHref === '#/home') {
          render();
          toast('홈');
        }
      }
      return;
    }
    if (nextHash) {
      ui.pushHash = nextHash;
      ui.restoreHash = '';
      cancelScrollPin();
    }
    bumpAction(`link:${rawHref}`);
    return;
  }
  if (!actEl) return;
  if (actEl.disabled) return;
  const act = actEl.dataset.act;
  if (act === 'open-team-sheet' && ROW_DRAG.moved) {
    ROW_DRAG.moved = false;
    return;
  }
  const fn = ACTIONS[act];
  if (!fn) {
    if (window.console) console.warn('TEAMLOOK: unknown action', act);
    return;
  }
  e.preventDefault();
  fn(actEl, e);
  bumpAction(act);
});

sheetBackdrop.addEventListener('click', (e) => {
  if (e.target === sheetBackdrop) {
    closeSheet();
    bumpAction('backdrop-close');
  }
});

// v2.8.2 — 바텀 시트 드래그 핸들: 핸들·헤더를 아래로 밀면 닫힘
let sheetDrag = null;
sheetEl.addEventListener('pointerdown', (e) => {
  if (!e.target.closest || !e.target.closest('.sheet-grip, .sheet-head')) return;
  if (e.target.closest('button')) return;
  sheetDrag = { y: e.clientY, t: Date.now() };
});
window.addEventListener('pointermove', (e) => {
  if (!sheetDrag) return;
  const dy = e.clientY - sheetDrag.y;
  if (dy > 0) sheetEl.style.transform = `translateY(${Math.round(dy)}px)`;
});
window.addEventListener('pointerup', (e) => {
  if (!sheetDrag) return;
  const dy = e.clientY - sheetDrag.y;
  const quick = Date.now() - sheetDrag.t < 320 && dy > 36;
  sheetDrag = null;
  sheetEl.style.transform = '';
  if (dy > 90 || quick) {
    closeSheet();
    bumpAction('sheet-drag-close');
  }
});
window.addEventListener('pointercancel', () => {
  if (!sheetDrag) return;
  sheetDrag = null;
  sheetEl.style.transform = '';
});

document.addEventListener('submit', (e) => {
  if (e.target.closest('form[data-form="predict"]')) {
    e.preventDefault();
    handlePredictSubmit(e.target.closest('form[data-form="predict"]'));
    bumpAction('predict-submit');
    return;
  }
  const form = e.target.closest('form[data-form="chat"]');
  if (!form) return;
  e.preventDefault();
  handleChatSend(form);
  bumpAction('chat-send');
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t && t.classList && t.classList.contains('avatar-file-input')) handleAvatarFile(t);
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t) return;
  if (t.id === 'searchInput') {
    ui.searchQuery = t.value;
    const clr = document.querySelector('.search-clear');
    if (clr) clr.hidden = !t.value;
    renderSearchResults(ui.searchQuery);
  } else if (t.id === 'myFavSearch') {
    // v3.3.30 — MY 관심 팀 검색: 렌더 없이 DOM 필터만 (입력 포커스 유지)
    state.ui.myFavQuery = t.value;
    applyMyFavFilter();
  } else if (t.classList && t.classList.contains('chat-input')) {
    syncComposerState(t);
  } else if (t.id === 'v3ReasonInput') {
    // v3.0.0 — 예상 이유 입력값을 초안에 보관 (책 선택·점수 조절 뒤에도 유지)
    const form = t.closest('form[data-form="predict"]');
    const id = form && form.dataset.match;
    if (id && ui.predictDraft[id]) ui.predictDraft[id].reason = t.value;
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.id === 'searchInput') {
    e.preventDefault();
    addRecentSearch(ui.searchQuery);
    renderSearchResults(ui.searchQuery);
    return;
  }
  if (e.key === 'Escape' && ui.sheet) {
    closeSheet();
    bumpAction('escape-close');
    return;
  }
  if (e.key === 'Enter' && ui.sheet && ui.sheet.type === 'nick' && e.target && e.target.id === 'nickInput') {
    e.preventDefault();
    saveNickname();
    bumpAction('nick-save');
  }
  if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('chat-input')) {
    e.preventDefault();
    const form = e.target.closest('form');
    if (form) {
      handleChatSend(form);
      bumpAction('chat-send');
    }
  }
});

// v3.3.5 — 브라우저/안드로이드 뒤로가기(popstate)로 돌아온 화면은 저장해 둔 스크롤 위치를 복원한다
//   popstate 가 hashchange 보다 먼저 오든 늦게 오든(브라우저마다 다름) 동작하도록 둘을 분리했다.
window.addEventListener('popstate', () => {
  if (ui.sheetPopClosed) {
    ui.sheetPopClosed = false; // 바텀시트만 닫힌 popstate(화면 전환 아님)
    return;
  }
  const h = location.hash || '#/home';
  // 크롬은 링크 클릭·프로그램 해시 이동(push)에도 popstate 를 쏜다 → push 플래그가 있는 이동은 복원하지 않는다
  if (ui.pushHash && ui.pushHash === h) return;
  if (ui.restoreHash && ui.restoreHash === h) return; // goBack fallback 으로 이미 복원 예약됨
  if (ui.route && h === lastHash) {
    // hashchange 가 먼저 화면을 바꾼 경우: 방금 전환이 새 화면 push 가 아니면 저장 위치를 다시 고정한다
    if (ui.lastNavKind !== 'push' && SCROLL_POS[h] !== undefined) pinScrollRestore(h, SCROLL_POS[h]);
    return;
  }
  ui.restoreHash = h; // 뒤로가기·앞으로가기 → 다음 render 에서 저장 위치 복원
});
window.addEventListener('hashchange', () => {
  if (ui.sheet) closeSheet({ fromPop: true });
  trackNavDepth();
  render();
});

// -----------------------------------------------------------------------------
// 21. PWA
// -----------------------------------------------------------------------------
function isStandalone() {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch (err) {
    return false;
  }
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  ui.installedPrompt = e;
});
window.addEventListener('appinstalled', () => {
  ui.installedPrompt = null;
  toast('TEAMLOOK SPORTS를 설치했어요');
});
// -----------------------------------------------------------------------------
// 21-b. v2.3.1 — 새로고침 (헤더 버튼 · 풀투리프레시 · 서비스워커 즉시 업데이트)
// -----------------------------------------------------------------------------
const REFRESH = {
  busy: false,
  seq: 0,
  lastSource: '',
  lastAt: 0,
  lastResult: '',
  swUpdated: false,
  purgedCaches: 0,
  swUpdateCalls: 0,
  swSkipWaiting: 0, // v3.2.8 — SKIP_WAITING 전송 횟수
  swVersionMismatch: 0, // v3.2.8 — 서버 version.json 과 앱 버전 불일치 감지 횟수
  swVersionChecks: 0,
};
// v3.2.8 — 자동 업데이트 엔진
//   · 앱 시작 직후 + visibilitychange(앱 복귀, 30초 쿨다운) + pageshow + 10분 주기로 reg.update()
//   · updatefound → installing → installed 되면 대기 없이 SKIP_WAITING
//   · controllerchange → sessionStorage 1회 리로드 가드로 즉시 최신 버전 반영(무한 리로드 0%)
//   · 서버 version.json 과 APP_VERSION 이 다르면(구버전 탭) 강제 업데이트 + 1회 리로드
const SW_UPDATE_COOLDOWN_MS = 30000; // visibilitychange·pageshow·online 자동 확인은 30초에 한 번만
const SW_PERIODIC_MS = 10 * 60 * 1000; // 10분 주기 reg.update()
const SW_VERSION_URL = './version.json';
const SW_RELOAD_GUARD_KEY = 'teamlook.sw.reloadGuard';
const SW_RELOAD_WINDOW_MS = 30000;
const SW_RELOAD_MAX = 1; // v3.2.8 — 30초 안 자동 리로드는 최대 1회 (무한 리로드 0% 보장)
const SW_VERSION_RELOAD_DELAY_MS = 1500; // SKIP_WAITING → controllerchange 를 잠깐 기다린 뒤 1회 리로드
// 최초 설치(컨트롤러 없음) 때는 controllerchange가 와도 리로드하지 않는다
const SW_HAD_CONTROLLER = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
let swReg = null;
let lastSwCheckAt = 0;
let swReloading = false;
let swReloadCount = 0;
let swUpdatePendingDuringRefresh = false;
let swUpdateWatcherReg = null; // updatefound 감시를 붙인 registration
let swPeriodicTimer = null; // 10분 주기 타이머
let swVersion = { server: '', mismatch: false, lastCheckAt: 0, lastError: '', applied: '' };
let swVersionReloadTimer = null;
let swHandleChecks = 0; // visibilitychange / pageshow / online / 시작 처리 횟수(진단용)

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function swReloadAllowed() {
  try {
    const raw = sessionStorage.getItem(SW_RELOAD_GUARD_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    const recent = Array.isArray(arr) ? arr.filter((t) => Date.now() - t < SW_RELOAD_WINDOW_MS) : [];
    return recent.length < SW_RELOAD_MAX;
  } catch (err) {
    return true;
  }
}
function markSwReload() {
  try {
    const raw = sessionStorage.getItem(SW_RELOAD_GUARD_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    const recent = Array.isArray(arr) ? arr.filter((t) => Date.now() - t < SW_RELOAD_WINDOW_MS) : [];
    recent.push(Date.now());
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, JSON.stringify(recent));
  } catch (err) {
    /* sessionStorage를 못 쓰는 환경은 메모리 가드만 사용 */
  }
}
// v3.2.8 — 새 워커로 한 번만 리로드(sessionStorage 1회 가드).
//   allowWithoutController=true 는 version.json 불일치 안전장치용(SW 가 없거나 구버전이어도 새 파일을 한 번 받는다)
function reloadOnce(allowWithoutController = false) {
  if (swReloading) return false;
  if (!allowWithoutController && !SW_HAD_CONTROLLER) return false; // 최초 설치에서는 리로드하지 않는다
  if (!swReloadAllowed()) return false; // 무한 리로드 가드(30초 안 최대 1회)
  swReloading = true;
  swReloadCount += 1;
  markSwReload();
  window.location.reload();
  return true;
}
function reloadForNewWorker() {
  return reloadOnce(false);
}
// v3.2.8 — installing 워커가 installed 상태가 되면 기다리지 않고 SKIP_WAITING 전송
function watchInstallingWorker(w) {
  if (!w) return;
  const sendSkip = () => {
    if (w.state !== 'installed') return;
    try {
      w.postMessage({ type: 'SKIP_WAITING' });
      REFRESH.swSkipWaiting += 1;
    } catch (err) {
      /* ignore */
    }
  };
  if (w.state === 'installed') {
    sendSkip();
    return;
  }
  w.addEventListener('statechange', () => {
    if (w.state === 'installed') sendSkip();
  });
}
// v3.2.8 — 새 워커 발견(updatefound) → installing 감시 → installed 즉시 SKIP_WAITING
function attachSwUpdateWatcher(reg) {
  if (!reg) return;
  if (swUpdateWatcherReg === reg) return;
  swUpdateWatcherReg = reg;
  try {
    reg.addEventListener('updatefound', () => {
      watchInstallingWorker(reg.installing);
    });
  } catch (err) {
    /* ignore */
  }
  if (reg.installing) watchInstallingWorker(reg.installing);
  if (reg.waiting) {
    try {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      REFRESH.swSkipWaiting += 1;
    } catch (err) {
      /* ignore */
    }
  }
}
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    swReg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
    attachSwUpdateWatcher(swReg);
  } catch (err) {
    swReg = null;
  }
  return swReg;
}
// v3.2.8 — 버전 불일치 안전장치: 서버 version.json({ "version": "3.2.8" })과 지금 돌고 있는 APP_VERSION 비교.
//   다르면(구버전 탭) SW 업데이트를 강제하고, controllerchange 가 없으면 1회만 리로드한다.
async function checkVersionMismatch() {
  if (typeof fetch !== 'function') return swVersion;
  REFRESH.swVersionChecks += 1;
  try {
    const res = await fetch(`${SW_VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res || !res.ok) return swVersion;
    const data = await res.json();
    const server = String((data && data.version) || '').trim();
    swVersion.server = server;
    swVersion.lastCheckAt = Date.now();
    swVersion.lastError = '';
    swVersion.mismatch = !!server && server !== APP_VERSION;
    if (!swVersion.mismatch) {
      swVersion.applied = APP_VERSION;
      return swVersion;
    }
    REFRESH.swVersionMismatch += 1;
    try {
      const reg = swReg || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        attachSwUpdateWatcher(reg);
        try { await reg.update(); } catch (err) { /* 오프라인 등 */ }
        if (reg.waiting) {
          try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (err) { /* ignore */ }
        }
      }
    } catch (err) { /* ignore */ }
    scheduleVersionReload();
  } catch (err) {
    swVersion.lastError = String(err && err.message ? err.message : err).slice(0, 80);
  }
  return swVersion;
}
// controllerchange 를 잠깐 기다렸다가, 그래도 안 바뀌면 sessionStorage 가드로 딱 1회 리로드
function scheduleVersionReload() {
  if (swReloading || swVersionReloadTimer) return;
  swVersionReloadTimer = setTimeout(() => {
    swVersionReloadTimer = null;
    if (swReloading) return;
    reloadOnce(true);
  }, SW_VERSION_RELOAD_DELAY_MS);
}
// 앱 시작 · 포그라운드 복귀 · pageshow · 온라인 복귀 · 10분 주기마다 새 버전 확인 (30초 쿨다운)
async function checkSwUpdate(force = false) {
  if (!('serviceWorker' in navigator)) return false;
  const now = Date.now();
  if (!force && now - lastSwCheckAt < SW_UPDATE_COOLDOWN_MS) return false;
  lastSwCheckAt = now;
  REFRESH.swUpdateCalls += 1;
  let touched = false;
  try {
    let reg = swReg || (await navigator.serviceWorker.getRegistration());
    if (!reg) reg = await registerServiceWorker();
    if (reg) {
      attachSwUpdateWatcher(reg);
      await reg.update();
      if (reg.waiting) {
        try {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          REFRESH.swSkipWaiting += 1;
        } catch (err) { /* ignore */ }
      }
      touched = true;
    }
  } catch (err) {
    /* 오프라인 등: 이미 설치된 워커로 계속 */
  }
  // SW 가 없거나 update 가 막혀도 서버 version.json 으로 한 번 더 확인한다
  const v = await checkVersionMismatch();
  return touched || !!(v && v.mismatch);
}
// v3.2.8 — 앱 시작 직후 + 10분 주기 reg.update()
function startSwAutoUpdate() {
  if (!('serviceWorker' in navigator)) return;
  if (swPeriodicTimer) return;
  swPeriodicTimer = setInterval(() => {
    checkSwUpdate();
  }, SW_PERIODIC_MS);
  checkSwUpdate(true);
}
// 수동 새로고침: reg.update() + 대기/새 워커가 있으면 SKIP_WAITING → controllerchange → 리로드
async function refreshServiceWorker() {
  if (!('serviceWorker' in navigator)) return false;
  let updated = false;
  let onChange = null;
  try {
    let reg = swReg || (await navigator.serviceWorker.getRegistration());
    if (!reg) reg = await registerServiceWorker();
    if (!reg) return false;
    lastSwCheckAt = Date.now();
    REFRESH.swUpdateCalls += 1;
    onChange = () => {
      updated = true;
    };
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
    try {
      await reg.update();
    } catch (err) {
      /* 오프라인 등: 이미 설치된 워커로 계속 */
    }
    let pending = reg.waiting || null;
    if (!pending && reg.installing) {
      const w = reg.installing;
      pending = await new Promise((resolve) => {
        let done = false;
        const finish = (v) => {
          if (done) return;
          done = true;
          resolve(v);
        };
        const onState = () => {
          if (w.state === 'installed' || w.state === 'activated') finish(w);
          else if (w.state === 'redundant') finish(null);
        };
        w.addEventListener('statechange', onState);
        onState();
        setTimeout(() => finish(w.state === 'installed' || w.state === 'activated' ? w : null), 1200);
      });
    }
    if (pending) {
      updated = true;
      try {
        pending.postMessage({ type: 'SKIP_WAITING' });
      } catch (err) {
        /* ignore */
      }
      await sleep(250); // SKIP_WAITING → activate → controllerchange 대기
    }
    await sleep(60);
    navigator.serviceWorker.removeEventListener('controllerchange', onChange);
  } catch (err) {
    if (onChange) navigator.serviceWorker.removeEventListener('controllerchange', onChange);
  }
  return updated;
}
// 구버전 teamlook-app-* 캐시 삭제 (현재 sw.js가 쓰는 CACHE_VERSION은 남긴다)
async function purgeOldCaches() {
  if (typeof caches === 'undefined') return 0;
  let current = null;
  try {
    const res = await fetch(`./sw.js?t=${Date.now()}`, { cache: 'no-store' });
    if (res && res.ok) {
      const txt = await res.text();
      const m = txt.match(/CACHE_VERSION\s*=\s*['"]([^'"]+)['"]/);
      if (m) current = m[1];
    }
  } catch (err) {
    /* 오프라인이면 현재 캐시를 지우지 않는다 */
  }
  if (!current) return 0;
  let deleted = 0;
  try {
    const keys = await caches.keys();
    for (const k of keys) {
      if (k.startsWith('teamlook-app-') && k !== current) {
        try {
          if (await caches.delete(k)) deleted += 1;
        } catch (err) {
          /* ignore */
        }
      }
    }
  } catch (err) {
    /* ignore */
  }
  return deleted;
}
function setRefreshUI(active) {
  if (active) shell.dataset.refreshing = '1';
  else delete shell.dataset.refreshing;
  const btn = appbarEl.querySelector('[data-testid="refresh-btn"]');
  if (btn) {
    btn.classList.toggle('is-spinning', !!active);
    btn.setAttribute('aria-busy', active ? 'true' : 'false');
  }
}
async function doRefresh(source = 'button') {
  if (REFRESH.busy) return { skipped: true };
  REFRESH.busy = true;
  REFRESH.seq += 1;
  REFRESH.lastSource = source;
  swUpdatePendingDuringRefresh = false;
  const started = Date.now();
  setRefreshUI(true);
  if (source === 'pull') showPtrRefreshing();
  let swUpdated = false;
  let purged = 0;
  let liveOk = false;
  try {
    purged = await purgeOldCaches();
    swUpdated = await refreshServiceWorker();
    if (swUpdatePendingDuringRefresh) swUpdated = true;
    await loadLiveNews(true); // cache: 'no-store' + ?t=<현재 시각>
    await loadLiveMatches(true); // v3.1.0 — 실데이터 경기·스코어 (cache: 'no-store')
    await loadArchives(true); // v3.2.6 — 날짜별 아카이브(어제·과거 7일) 새로고침
    liveOk = LIVE_NEWS.loaded || LIVE_MATCHES.loaded;
  } catch (err) {
    /* 실패해도 아래에서 현재 상태를 다시 그린다 */
  }
  const remain = 480 - (Date.now() - started); // 스피너가 눈에 보이도록 최소 0.48초
  if (remain > 0) await sleep(remain);
  REFRESH.busy = false;
  REFRESH.purgedCaches = purged;
  REFRESH.swUpdated = !!swUpdated;
  REFRESH.lastAt = Date.now();
  REFRESH.lastResult = swUpdated ? 'updated' : 'refreshed';
  setRefreshUI(false);
  if (source === 'pull') resetPtr();
  toast(swUpdated ? '새 버전으로 업데이트했어요' : '최신 정보로 새로고침했어요');
  if (swUpdated) setTimeout(() => reloadForNewWorker(), 650);
  return { ok: liveOk, swUpdated, purged };
}

// 풀투리프레시 — #view 맨 위(scrollTop 0)에서 세로로 64px 이상 당겼다 놓으면 새로고침
const PTR_THRESHOLD = 64;
const PTR_MAX = 88;
const PTR_RESIST = 0.55;
const ptrEl = $('ptr');
const ptrIcoEl = ptrEl ? ptrEl.querySelector('.ptr-ico') : null;
const ptrLabelEl = ptrEl ? ptrEl.querySelector('[data-testid="ptr-label"]') : null;
const ptrState = { tracking: false, pulling: false, startX: 0, startY: 0, rawDy: 0 };

function ptrUpdateIndicator(raw) {
  if (!ptrEl) return;
  const pull = Math.min(PTR_MAX, raw * PTR_RESIST);
  const ready = raw >= PTR_THRESHOLD;
  ptrEl.classList.add('is-pulling');
  ptrEl.classList.toggle('is-visible', raw > 0);
  ptrEl.classList.toggle('is-ready', ready);
  ptrEl.style.transform = `translate(-50%, ${Math.round(-50 + pull)}px)`;
  if (ptrIcoEl) ptrIcoEl.style.transform = `rotate(${Math.round(Math.min(1, raw / PTR_THRESHOLD) * 360)}deg)`;
  if (ptrLabelEl) ptrLabelEl.textContent = ready ? '놓아서 새로고침' : '당겨서 새로고침';
  shell.dataset.ptr = ready ? 'ready' : 'pulling';
}
function showPtrRefreshing() {
  if (!ptrEl) return;
  ptrEl.classList.remove('is-pulling', 'is-ready');
  ptrEl.classList.add('is-visible', 'is-refreshing');
  ptrEl.style.transform = 'translate(-50%, 0px)';
  if (ptrIcoEl) ptrIcoEl.style.transform = '';
  if (ptrLabelEl) ptrLabelEl.textContent = '새로고침 중…';
  shell.dataset.ptr = 'refreshing';
}
function resetPtr() {
  ptrState.tracking = false;
  ptrState.pulling = false;
  ptrState.rawDy = 0;
  if (ptrEl) {
    ptrEl.classList.remove('is-visible', 'is-pulling', 'is-ready', 'is-refreshing');
    ptrEl.style.transform = 'translate(-50%, -50px)';
    if (ptrIcoEl) ptrIcoEl.style.transform = '';
    if (ptrLabelEl) ptrLabelEl.textContent = '당겨서 새로고침';
  }
  delete shell.dataset.ptr;
}
function ptrTouchStart(e) {
  if (e.touches.length !== 1) {
    resetPtr();
    return;
  }
  if (REFRESH.busy || ui.sheet) return;
  if (viewEl.scrollTop > 0 || (window.scrollY || 0) > 0) return;
  const t = e.touches[0];
  ptrState.tracking = true;
  ptrState.pulling = false;
  ptrState.startX = t.clientX;
  ptrState.startY = t.clientY;
  ptrState.rawDy = 0;
}
function ptrTouchMove(e) {
  if (!ptrState.tracking) return;
  if (e.touches.length !== 1) {
    resetPtr();
    return;
  }
  if (viewEl.scrollTop > 0) {
    resetPtr();
    return;
  }
  const t = e.touches[0];
  const dx = t.clientX - ptrState.startX;
  const dy = t.clientY - ptrState.startY;
  if (!ptrState.pulling) {
    if (dy <= 0) {
      if (dy < -12 || Math.abs(dx) > 12) resetPtr();
      return;
    }
    // 가로 스와이프(빅매치 캐러셀 등)는 건드리지 않는다
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
      resetPtr();
      return;
    }
    if (dy > 8 && dy > Math.abs(dx) * 1.4) ptrState.pulling = true;
    else return;
  }
  if (e.cancelable) e.preventDefault();
  ptrState.rawDy = dy;
  ptrUpdateIndicator(dy);
}
function ptrTouchEnd() {
  if (!ptrState.tracking) return;
  const raw = ptrState.rawDy;
  const wasPulling = ptrState.pulling;
  ptrState.tracking = false;
  ptrState.pulling = false;
  ptrState.rawDy = 0;
  if (wasPulling && raw >= PTR_THRESHOLD) {
    doRefresh('pull');
  } else {
    resetPtr();
  }
}
if (viewEl) {
  viewEl.addEventListener('touchstart', ptrTouchStart, { passive: true });
  viewEl.addEventListener('touchmove', ptrTouchMove, { passive: false });
  viewEl.addEventListener('touchend', ptrTouchEnd, { passive: true });
  viewEl.addEventListener('touchcancel', ptrTouchEnd, { passive: true });
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swVersionReloadTimer) {
      clearTimeout(swVersionReloadTimer);
      swVersionReloadTimer = null;
    }
    if (!SW_HAD_CONTROLLER) return; // 최초 설치: 리로드하지 않는다
    if (REFRESH.busy) {
      swUpdatePendingDuringRefresh = true; // 수동 새로고침이 토스트 후 리로드한다
      return;
    }
    reloadForNewWorker();
  });
  // v3.2.7 — 백그라운드 푸시 알림을 눌렀을 때 SW 가 보낸 이동 요청 → 해당 경기방으로
  navigator.serviceWorker.addEventListener('message', (ev) => {
    const d = ev.data || {};
    if (d.type !== 'TEAMLOOK_NAVIGATE') return;
    const url = String(d.url || '');
    const m = /#\/match\/([^?]+)/.exec(url);
    const id = m ? decodeURIComponent(m[1]) : String(d.matchId || '');
    if (id && MATCH_MAP[id]) {
      location.hash = matchHref(id, 'home');
    }
  });
  // v3.2.8 — 앱 복귀(visibilitychange) · 페이지 표시(pageshow) · online 복귀 시 reg.update() (30초 쿨다운)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      swHandleChecks += 1;
      checkSwUpdate();
    }
  });
  window.addEventListener('pageshow', () => {
    swHandleChecks += 1;
    checkSwUpdate();
  });
  window.addEventListener('online', () => {
    swHandleChecks += 1;
    checkSwUpdate();
  });
  // v3.2.8 — 앱 시작 직후 등록 + 즉시 reg.update() + 10분 주기 자동 확인
  const bootSw = () => {
    registerServiceWorker().then(() => {
      refreshPushSubscriptionState();
    });
  };
  if (document.readyState === 'complete') bootSw();
  else window.addEventListener('load', bootSw);
  startSwAutoUpdate();
}

// -----------------------------------------------------------------------------
// 22. 시작 & 디버그 훅
// -----------------------------------------------------------------------------
if (!location.hash || location.hash === '#' || location.hash === '#/') {
  try {
    history.replaceState(null, '', '#/home');
  } catch (err) {
    location.hash = '#/home';
  }
}
// 하이라이트 썸네일 로드 실패 → 기존 그라데이션(코트 아트) 폴백
// 뉴스 대표 사진 로드 실패 → img를 지워 상자 바탕의 종목별 기본 이미지가 그대로 보이게 한다 (깨진 이미지 아이콘 0)
// (이미지가 깨지면 img를 숨기고 .hl-thumb에 hl-img-failed 클래스 부여)
document.addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.classList) return;
    if (img.classList.contains('hl-thumb-img')) {
      const box = img.closest('.hl-thumb');
      if (box) box.classList.add('hl-img-failed');
      img.remove();
    } else if (img.classList.contains('news-img')) {
      img.remove();
    }
  },
  true
);

// v2.5.2 — 탭 전환 복귀 가드: 다른 탭에 있다 돌아오면 밀린 동기화 큐를 최신 상태로 맞춘다
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  Object.values(simStore).forEach((s) => {
    if (s && s.sync && s.sync.pending() > 0) s.sync.snap('visible');
  });
});

try {
  // v3.3.5 — 스크롤 복원은 앱(#view 컨테이너)이 직접 관리한다 (브라우저 기본 복원과 겹치지 않게)
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
} catch (err) {
  /* ignore */
}
initNavDepth();
initViewportHeight();
applyAppearance();
render();
loadLiveNews();
loadLiveMatches(); // v3.1.0 — API-Sports 실데이터(./data/live_matches.json), 실패 시 샘플 폴백
loadAgencyInfo(); // v3.3.1 — 에이전시 v2 무과금 공개 경기 정보(예정 경기 프리뷰 빈칸 보강 · 외부 API 호출 0)
loadArchives(); // v3.2.6 — 날짜별 아카이브(최근 7일 · Worker) — 어제 종료 경기 섹션·날짜 이동 바
// v3.0.2 — 시작 시 내 예상 채점 · 팬가입 회원의 새 예상 알림 동기화 (끈 항목이면 생성 안 됨)
syncMyGradeNotifications();
syncFanPredictionNotifications();
updateHeaderBadge();
// v3.2.7 — 30초 포그라운드 폴링(실시간 변동 팝업) + 켜 둔 백그라운드 알림 구독 동기화
startLiveWatch();
pushResumeOnLoad();
// v3.3.3 — 골 팡파르 mp3 미리 로드 (알림음 첫 재생이 바로 나도록)
goalFanfareAudio();

window.__teamlook = { 
  syncRules: () => JSON.parse(JSON.stringify(SYNC_RULES)),
  syncVersion: () => SYNC_VERSION,
  simBurst: (id, n = 3) => {
    const sim = simStore[id || (ui.route && ui.route.id)];
    if (!sim) return 0;
    return sim.pushBurst(n);
  },
  syncStats: (id) => {
    const sim = simStore[id || (ui.route && ui.route.id)];
    return sim && sim.sync ? sim.sync.stats() : null;
  },
  version: APP_VERSION,
  // v3.3.59 — 종료 경기 프리뷰 결과 대조 픽스처 검증용
  previewCompare: (m, pv) => previewResultCompare(m, pv),
  viewport: () => ({
    tlVh: VIEWPORT.h,
    innerHeight: window.innerHeight,
    vvHeight: window.visualViewport ? Math.round(window.visualViewport.height) : null,
  }),
  // v3.0.0 — 검증용: 팬 100 · 팬클럽 100 · AI 분석 캐시 호출 수 · 공유 카드 Canvas 결과 · 내 활동 통계
  v3Info: () => ({
    version: V3_VERSION,
    fans: v3Fans().length,
    fanIds: v3Fans().map((f) => f.id),
    fanNames: v3Fans().map((f) => f.name),
    clubs: v3Clubs().length,
    clubIds: v3Clubs().map((c) => c.id),
    clubNames: v3Clubs().map((c) => c.name),
    clubFanIds: v3Clubs().map((c) => c.fanId),
    clubFanNames: v3Clubs().map((c) => c.fanName),
    analysisGenerate: V3_CALLS.analysisGenerate,
    analysisKeys: Object.keys(state.v3.analysis || {}),
    lastShareCard: ui.lastShareCard ? { text: ui.lastShareCard.text, width: ui.lastShareCard.width, height: ui.lastShareCard.height, len: (ui.lastShareCard.dataUrl || '').length } : null,
    myFanCount: myFanCount(),
    hitStats: myHitStats(),
    attendStreak: attendStreak(),
    weeklyPlus: weeklyPlus(),
    reports: (state.v3.reports || []).length,
    predictions: JSON.parse(JSON.stringify(state.v3.predicts || {})),
    rankingSizes: { hit: rankingFans('hit', 'all').length, streak: rankingFans('streak', 'all').length, popular: rankingFans('popular', 'all').length, club: rankingClubs('all').length },
  }),
  shareCardInfo: () => (ui.lastShareCard ? { text: ui.lastShareCard.text, width: ui.lastShareCard.width, height: ui.lastShareCard.height, len: (ui.lastShareCard.dataUrl || '').length, kind: ui.lastShareCard.kind || '' } : null),
  spamCheck: (text) => spamCheck(text),
  // v3.0.2 — 내 프로필 사진·아이콘 검증용
  avatarInfo: () => {
    const a = myAvatarSpec();
    return { type: a.type, icon: a.icon, color: a.color, photoLen: (a.photo || '').length, photoPrefix: (a.photo || '').slice(0, 23), stored: JSON.parse(JSON.stringify(state.v3.myAvatar || null)) };
  },
  // v3.0.2 — 알림 분리 검증용: 팬 · 활동 알림 3종 · 본인 설정 · 최근 20건 · 경기 푸시(비저장) 기록
  fanNotifInfo: () => ({
    kinds: FAN_NOTIF_KINDS.slice(),
    labels: { ...FAN_NOTIF_PREF_LABEL },
    prefs: normalizeFanNotifPrefs(state.v3.fanNotifPrefs),
    seen: (state.v3.fanNotifSeen || []).slice(),
    stored: (state.notificationLog || []).map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, read: !!n.read, at: n.at, matchId: n.matchId || null })),
    storedCount: (state.notificationLog || []).length,
    visibleCount: fanNotifications().length,
    unread: unreadCount(),
    matchPushLog: JSON.parse(JSON.stringify(MATCH_PUSH_LOG)),
    matchPushCount: Number((shell && shell.dataset.matchPush) || 0),
  }),
  // v2.9.0 — 홈 압축 피드 상태(검증용) · v3.2.6 날짜·간단 모드·접힌 리그 포함
  feedInfo: () => {
    const fu = feedUi();
    return { ...fu, soundPlays: feedChime.plays, soundFilePlays: feedChime.filePlays, soundSynthPlays: feedChime.synthPlays, soundSource: feedChime.lastSource, soundFileOk: feedChime.audioOk, pool: feedPool().all.length, todayKey: kstDateKey(), yesterdayKey: shiftDateKey(kstDateKey(), -1) };
  },
  // v3.2.6 — 날짜별 아카이브 상태(검증용)
  archiveInfo: () => ({
    indexLoaded: ARCHIVES.indexLoaded,
    indexError: ARCHIVES.indexError,
    dates: ARCHIVES.dates.slice(),
    indexUpdatedAt: ARCHIVES.indexUpdatedAt,
    fetches: ARCHIVES.fetches,
    cache: Object.fromEntries(
      Object.keys(ARCHIVES.cache).map((k) => {
        const rec = ARCHIVES.cache[k];
        if (!rec || rec.missing) return [k, { missing: true }];
        const fin = rec.matches.filter((m) => effectiveStatus(m) === 'finished');
        return [k, { updatedAt: rec.updatedAt, total: rec.matches.length, finished: fin.length, ids: rec.matches.map((m) => m.id) }];
      })
    ),
  }),
  scrollTopFabShown: () => !!(scrollTopFabEl && scrollTopFabEl.classList.contains('show')),
  refresh: (source = 'api') => doRefresh(source),
  resetSwCooldown: () => {
    lastSwCheckAt = 0;
  },
  refreshInfo: () => ({
    version: APP_VERSION,
    busy: REFRESH.busy,
    seq: REFRESH.seq,
    lastSource: REFRESH.lastSource,
    lastAt: REFRESH.lastAt,
    lastResult: REFRESH.lastResult,
    swUpdated: REFRESH.swUpdated,
    purgedCaches: REFRESH.purgedCaches,
    swUpdateCalls: REFRESH.swUpdateCalls,
    swCooldownMs: SW_UPDATE_COOLDOWN_MS,
    swPeriodicMs: SW_PERIODIC_MS,
    swPeriodicTimerOn: !!swPeriodicTimer,
    swLastCheckAt: lastSwCheckAt,
    swHadController: SW_HAD_CONTROLLER,
    swReloading,
    swReloadCount,
    swReloadGuard: SW_RELOAD_GUARD_KEY,
    swReloadMax: SW_RELOAD_MAX,
    swGuardOk: swReloadAllowed(),
    swSkipWaiting: REFRESH.swSkipWaiting,
    swVersionMismatch: REFRESH.swVersionMismatch,
    swVersionChecks: REFRESH.swVersionChecks,
    swHandleChecks,
    liveFetches: LIVE_NEWS.fetches,
    liveLastFetchT: LIVE_NEWS.lastFetchT,
    liveUpdatedAt: LIVE_NEWS.updatedAt,
    ptr: shell.dataset.ptr || '',
  }),
  navDepth: () => ui.navDepth,
  emblem: (id, size = 40) => emblem(id, size),
  getState: () => state,
  getSim: (id) => simStore[id],
  hasAction: (name) => !!ACTIONS[name],
  actionCount: () => actionSeq,
  lastAction: () => lastActionName,
  freeze: (on) => {
    ui.frozen = !!on;
    if (on) {
      stopLiveLoop();
    }
  },
  matchIds: () => MATCHES.map((m) => m.id),
  // v3.1.0 — API-Sports 실데이터 상태(검증용)
  liveMatchesInfo: () => ({
    loaded: LIVE_MATCHES.loaded,
    error: LIVE_MATCHES.error,
    state: LIVE_MATCHES.state,
    source: LIVE_MATCHES.loaded ? 'api-sports' : 'sample',
    updatedAt: LIVE_MATCHES.updatedAt,
    updatedLabel: LIVE_MATCHES.updatedLabel,
    dateKst: LIVE_MATCHES.dateKst,
    counts: LIVE_MATCHES.counts,
    fetches: LIVE_MATCHES.fetches,
    realIds: LIVE_MATCHES.matches.map((m) => m.id),
    real: LIVE_MATCHES.matches.map((m) => ({
      id: m.id, sport: m.sport, status: m.status, leagueId: m.leagueId, leagueName: m.leagueName, round: m.round, venue: m.venue,
      homeId: m.homeId, awayId: m.awayId,
      homeName: TEAMS[m.homeId] ? TEAMS[m.homeId].name : '', awayName: TEAMS[m.awayId] ? TEAMS[m.awayId].name : '',
      homeShort: TEAMS[m.homeId] ? TEAMS[m.homeId].short : '', awayShort: TEAMS[m.awayId] ? TEAMS[m.awayId].short : '',
      score: m.result ? m.result.score : m.live ? m.live.anchorScore : null,
      clock: m.realClock || '', updatedLabel: m.realUpdatedLabel || '', ticker: m.live ? m.live.ticker : '',
    })),
    sampleCount: MATCHES.filter((m) => !m.real).length,
    total: MATCHES.length,
  }),
  newsIds: () => NEWS.map((n) => n.id),
  highlightIds: () => HIGHLIGHTS.map((h) => h.id),
  liveInfo: () => ({
    loaded: LIVE_NEWS.loaded,
    error: LIVE_NEWS.error,
    source: LIVE_NEWS.loaded ? 'live' : 'mock',
    updatedAt: LIVE_NEWS.updatedAt,
    counts: LIVE_NEWS.counts || computeLiveCounts(),
    cats: NEWS_CATS.map((c) => ({ id: c.id, name: c.name, sub: c.sub })),
    news: NEWS.map((n) => ({ id: n.id, sport: n.sport, title: n.title, source: n.source, publishedAt: n.publishedAt || null, url: n.url, image: n.image || '', live: !!n.live, summary: newsSummaryLines(n) })),
    highlights: HIGHLIGHTS.map((h) => ({ id: h.id, sport: h.sport, title: h.title, channel: h.channel || '', source: h.source || '', publishedAt: h.publishedAt || null, url: h.url, thumb: h.thumb || '', live: !!h.live })),
  }),
  route: () => ui.route,
  fireTracker: (ev) => {
    const id = ui.route && ui.route.name === 'match' ? ui.route.id : '';
    const tr = trackers[id];
    const sim = simStore[id];
    if (!tr || !sim) return false;
    tr.animateEvent(sim, ev, { moves: ev.__moves || [] });
    return true;
  },
  // v3.2.8 — 자동 업데이트 엔진 검증용
  versionInfo: () => ({
    app: APP_VERSION,
    server: swVersion.server,
    mismatch: !!swVersion.mismatch,
    lastCheckAt: swVersion.lastCheckAt,
    lastError: swVersion.lastError,
    applied: swVersion.applied,
    cooldownMs: SW_UPDATE_COOLDOWN_MS,
    periodicMs: SW_PERIODIC_MS,
    periodicTimerOn: !!swPeriodicTimer,
    reloadMax: SW_RELOAD_MAX,
    reloadWindowMs: SW_RELOAD_WINDOW_MS,
    reloadCount: swReloadCount,
    reloading: swReloading,
    hadController: SW_HAD_CONTROLLER,
    controllerNow: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
    versionReloadPending: !!swVersionReloadTimer,
    updateCalls: REFRESH.swUpdateCalls,
    versionChecks: REFRESH.swVersionChecks,
    versionMismatchHits: REFRESH.swVersionMismatch,
    skipWaitingSent: REFRESH.swSkipWaiting,
    handleChecks: swHandleChecks,
    guard: (() => { try { return JSON.parse(sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || '[]'); } catch (err) { return []; } })(),
    guardKey: SW_RELOAD_GUARD_KEY,
    guardOk: swReloadAllowed(),
    hadControllerFlag: SW_HAD_CONTROLLER,
    loaderSrc: (document.querySelector('script[type="module"]') || {}).src || '',
    cssHref: (document.querySelector('link[rel="stylesheet"]') || {}).href || '',
    metaVersion: (document.querySelector('meta[name="app-version"]') || {}).content || '',
  }),
  // v3.2.8 — 푸시 연결 상태 강제 재확인(검증용)
  refreshPushState: () => refreshPushSubscriptionState(),
  // v3.3.38 — 복귀 즉시 새로고침 검증용(트리거 이름을 넘기면 visibility/pageshow/focus 와 같은 경로)
  foregroundRefresh: (trigger) => refreshOnForeground(trigger || 'manual'),
  // v3.3.38 — 경기 상세 캐시 상태(검증용 · 응답 순서 가드 확인)
  detailInfo: (matchId) => { const e = MATCH_DETAIL.cache[matchId]; return e && e.data ? { updated_at: e.data.updated_at || '', points: (((e.data.team_stats || {}).home || {}).points), fetchedAt: e.fetchedAt, restored: !!e.restored, sig: !!e.sig } : null; },
  // v3.3.57 — 로딩 0초 체감 패치 상태(검증용 · 세션 캐시 · 유휴 프리페치)
  detailCacheInfo: () => ({
    version: APP_VERSION,
    ids: Object.keys(MATCH_DETAIL.cache).filter((id) => !!(MATCH_DETAIL.cache[id] && MATCH_DETAIL.cache[id].data)),
    restoredIds: Object.keys(MATCH_DETAIL.cache).filter((id) => !!(MATCH_DETAIL.cache[id] && MATCH_DETAIL.cache[id].restored)),
    pending: Object.keys(MATCH_DETAIL.pending),
    staleDrops: MATCH_DETAIL.staleDrops,
    state: (matchId) => detailStateOf(matchId),
    session: {
      stored: DETAIL_SESSION.stored, writes: DETAIL_SESSION.writes, reads: DETAIL_SESSION.reads, errors: DETAIL_SESSION.errors, restored: DETAIL_SESSION.restored,
      chars: (() => { try { return (sessionStorage.getItem(DETAIL_SESSION.key) || '').length; } catch (err) { return 0; } })(),
    },
    prefetch: {
      runs: DETAIL_PREFETCH.runs, fetched: DETAIL_PREFETCH.fetched, skipped: DETAIL_PREFETCH.skipped, running: DETAIL_PREFETCH.running,
      lastAt: DETAIL_PREFETCH.lastAt, tried: Object.keys(DETAIL_PREFETCH.lastTryAt),
    },
  }),
  // v3.2.7 — 폰 백그라운드 알림(Web Push) 검증용
  pushInfo: () => ({
    supported: pushSupported(),
    permission: pushPermission(),
    uiState: pushUiState(),
    stateLabel: pushStateLabel(),
    statusText: pushStatusText(),
    configured: pushConfiguredOn(),
    enabled: !!(state.push && state.push.enabled),
    allLive: !!(state.push && state.push.allLive),
    subState: PUSH.subState,
    subEndpointTail: PUSH.subEndpointTail,
    subCheckError: PUSH.subCheckError,
    checkedAt: PUSH.checkedAt,
    endpointTail: state.push && state.push.endpoint ? state.push.endpoint.slice(-16) : '',
    endpointSet: !!(state.push && state.push.endpoint),
    lastTestAt: state.push ? state.push.lastTestAt : 0,
    lastTestResult: state.push ? state.push.lastTestResult : '',
    prefs: pushPrefsPayload(),
    matchIds: (state.subscribedMatches || []).slice(),
    busy: PUSH.busy,
    syncing: PUSH.syncing,
    lastSyncAt: PUSH.lastSyncAt,
    lastError: PUSH.lastError,
    lastTest: PUSH.lastTest ? { ...PUSH.lastTest } : null,
    publicKeyLen: (PUSH.publicKey || '').length,
  }),
  // v3.2.7 — 포그라운드 실시간 팝업·알림음 검증용
  liveWatchInfo: () => ({
    intervalMs: LIVE_WATCH.intervalMs,
    liveIntervalMs: LIVE_WATCH.liveIntervalMs,
    quietIntervalMs: LIVE_WATCH.quietIntervalMs,
    foreground: { count: FOREGROUND_REFRESH.count, skipped: FOREGROUND_REFRESH.skipped, lastTrigger: FOREGROUND_REFRESH.lastTrigger, lastAt: FOREGROUND_REFRESH.lastAt, detailRefreshes: FOREGROUND_REFRESH.detailRefreshes },
    liveSeq: LIVE_MATCHES.reqSeq,
    liveAppliedSeq: LIVE_MATCHES.appliedSeq,
    liveStaleDrops: LIVE_MATCHES.staleDrops,
    detailStaleDrops: MATCH_DETAIL.staleDrops,
    detailLiveTtlMs: MATCH_DETAIL.liveTtlMs,
    timerOn: !!LIVE_WATCH.timer,
    ticks: LIVE_WATCH.ticks,
    hiddenSkips: LIVE_WATCH.hiddenSkips,
    hasLive: liveWatchHasLive(),
    route: ui.route ? ui.route.name : '',
    snapshotCount: LIVE_WATCH.snapshot ? Object.keys(LIVE_WATCH.snapshot).length : 0,
    events: LIVE_WATCH.events,
    popups: LIVE_WATCH.popups,
    pre30: LIVE_WATCH.pre30 || 0,
    pre30Seen: Object.keys(state.pre30Seen || {}),
    suppressed: LIVE_WATCH.suppressed,
    castSeen: Object.keys(LIVE_WATCH.castSeen || {}).length,
    lastEvents: LIVE_WATCH.lastEvents.slice(0, 10),
    activePopups: document.getElementById('livePops') ? document.getElementById('livePops').children.length : 0,
    soundOn: feedSoundOn(),
    chimePlays: feedChime.plays,
    chimeSource: feedChime.lastSource,
    chimeFilePlays: feedChime.filePlays,
    chimeSynthPlays: feedChime.synthPlays,
  }),
  // v3.3.3 — 알림음 검증용 (v3.3.59 — 벨소리 6종 · 성우 제거)
  soundInfo: () => ({
    url: GOAL_FANFARE_URL,
    notes: GOAL_FANFARE_NOTES.map((n) => ({ freq: n.freq, at: n.at, len: n.len, amp: n.amp })),
    soundId: alertSoundId(),
    lastSound: feedChime.lastSound,
    sounds: ALERT_SOUNDS.map((s) => ({ id: s.id, name: s.name, desc: s.desc })),
    plays: feedChime.plays,
    filePlays: feedChime.filePlays,
    synthPlays: feedChime.synthPlays,
    lastSource: feedChime.lastSource,
    lastError: feedChime.lastError,
    audioOk: feedChime.audioOk,
    unlocked: feedChime.unlocked,
    ctxState: feedChime.ctx ? feedChime.ctx.state : '',
    audio: feedChime.audio ? {
      src: feedChime.audio.currentSrc || feedChime.audio.src || '',
      readyState: feedChime.audio.readyState,
      networkState: feedChime.audio.networkState,
      duration: Number.isFinite(feedChime.audio.duration) ? Math.round(feedChime.audio.duration * 100) / 100 : null,
      paused: feedChime.audio.paused,
      currentTime: Math.round((feedChime.audio.currentTime || 0) * 100) / 100,
    } : null,
  }),
  soundPlay: () => playFeedChime(),
  soundPlayById: (id, ev) => playAlertSound(id, ev),
  // v3.3.44 — 대형 3D 연출·효과음 검증용
  fx3dInfo: () => ({
    active: LB_FX.active, plays: LB_FX.plays, byKind: { ...LB_FX.byKind },
    sounds: LB_FX.sounds, soundByKind: { ...LB_FX.soundByKind }, lastSound: LB_FX.lastSound, lastKind: LB_FX.lastKind,
    lastSilent: LB_FX.lastSilent, lastError: LB_FX.lastError || '', lastAt: LB_FX.lastAt, lastSync: LB_FX.lastSync,
    soundOn: feedSoundOn(), reduced: lbReduced(), unlocked: !!feedChime.unlocked, ctxState: feedChime.ctx ? feedChime.ctx.state : '',
    mem: Object.keys(LB_FX_MEM).map((id) => ({ id, score: LB_FX_MEM[id].score, yellow: LB_FX_MEM[id].yellow, red: LB_FX_MEM[id].red, pp: LB_FX_MEM[id].pp, ace: LB_FX_MEM[id].ace, logBase: LB_FX_MEM[id].logBase, statBase: LB_FX_MEM[id].statBase, seen: Object.keys(LB_FX_MEM[id].seen || {}).length })),
  }),
  fx3dPreview: (kind) => { const r = $('liveBoard'); return r ? lbFxPlayPreview(r, kind) : false; },
  detailNow: (id) => { ensureMatchDetail(id, { force: true }); return true; },
  fx3dAnchor: () => lbFxAnchor(),
  fx3dProbe: (m) => { try { const st = lbFxProbe(m); return { score: st.score, yellow: st.yellow, red: st.red, pp: st.pp, ace: st.ace, logReady: st.logReady, statsReady: st.statsReady, vars: st.vars.length, pens: st.pens.length, three: st.three.length }; } catch (e) { return null; } },
  // v3.3.45 — 축구 구간 점수표 폴백(전반/후반) 검증용
  periodProbe: (id) => { const m = MATCH_MAP[id]; if (!m) return null; const sim = simStore[id] || null; const pd = periodData(m, sim); return pd ? { labels: pd.labels, home: pd.home, away: pd.away, cur: pd.cur, total: pd.total } : null; },
  // v3.3.45 — 배구 15° 코트 좌표·궤적·카드 배지 검증용
  vbPt: (s, t) => lbVbPt(s, t),
  vbFlight: (side, seed) => { const fl = lbFlight('volleyball', side === 'away' ? 'away' : 'home', 1, String(seed || 'x')); return { start: fl.start, land: fl.land, c1: fl.c1, c2: fl.c2 }; },
  vbAcePath: (side) => lbVbAcePath(side === 'away' ? 'away' : 'home'),
  playFx: (id, opts) => lbFxPlayById(id, opts || {}),
  cardsProbe: (id) => lbCardsOf(MATCH_MAP[id] || null),
  // v3.3.49 — 경기 중 부상·부상 교체 추출 검증용 (전 종목 · 순수 함수 · 상태 변경 없음)
  liveInjuriesProbe: (m, detail) => {
    if (typeof m === 'string') { const mm = MATCH_MAP[m] || null; return mm ? liveInjuriesFromLog(mm, detail || detailOf(m)) : []; }
    return liveInjuriesFromLog(m, detail);
  },
  liveInjuriesSummaryProbe: (row) => liveInjurySummary(row),
  // v3.3.50 — 부상 배지 구분(부상 교체 / 부상 발생) 검증용 (전 종목 · 순수 함수)
  liveInjuryTagProbe: (row) => liveInjuryTag(row),
  // v3.3.48 — 실시간 영역 오버레이(축구 점유율 · 하키 유효슈팅/페이스오프) 검증용
  territoryInfo: (id) => { const mm = MATCH_MAP[id] || null; const mo = mm ? lbMomentumOf(mm) : null; return mo ? { pct: mo.pct, ht: mo.ht, at: mo.at, label: mo.label, src: mo.src, moves: LB_TERR_MEM[id] ? LB_TERR_MEM[id].moves || 0 : 0 } : null; },
  // v3.3.53 — 득점 팀 코트 테두리 라이트업 검증용 (v3.3.54 — 핫 배지·경기 흐름 제거)
  glowInfo: () => ({ plays: LB_GLOW.plays, last: LB_GLOW.last, skippedReduced: LB_GLOW.skippedReduced, ms: LB_GLOW_MS }),
  glowColorProbe: (mOrId, side) => { const mm = typeof mOrId === 'string' ? MATCH_MAP[mOrId] || null : mOrId; return mm ? lbTeamGlowColor(mm, side === 'away' ? 'away' : 'home').join(',') : null; },
  soundSelect: (id) => { const m = ALERT_SOUNDS.find((s) => s.id === id); if (!m) return false; state.ui.feedSoundId = m.id; saveState(); return true; },
  livePollNow: () => livePollNow(),
  clearLivePopups: () => dismissAllLivePopups(),
  // v3.3.34 — 전 종목 구간 버저 감지 검증용 (순수 함수 · 상태 변경 없음)
  phaseProbe: (m) => ({
    sport: m && m.sport,
    per: !m ? '' : m.sport === 'basketball' ? bkbPeriodState(m) : m.sport === 'hockey' ? hockeyPeriodState(m) : m.sport === 'football' ? fblPeriodState(m) : m.sport === 'volleyball' ? `S${(vbSetState(m) || {}).setNo || 0}` : m.sport === 'baseball' ? `I${bsbInningState(m) || 0}` : '',
  }),
  transitionProbe: (sport, prevPh, nextPh) => (sport === 'basketball' ? bkbTransition(prevPh, nextPh) : sport === 'hockey' ? hockeyTransition(prevPh, nextPh) : null),
  liveDetectProbe: (frames) => {
    const savedSnap = LIVE_WATCH.snapshot;
    const savedSet5 = Object.assign({}, LIVE_WATCH.set5Seen || {});
    const savedCast = Object.assign({}, LIVE_WATCH.castSeen || {});
    LIVE_WATCH.snapshot = null;
    const out = [];
    for (const frame of (Array.isArray(frames) ? frames : [])) {
      out.push(detectLiveChanges(frame || []).map((c) => ({ type: c.type, kind: c.kind || '', kicker: c.kicker || '', matchId: c.matchId, sport: c.sport || '', title: c.title || '', body: c.body || '', text: c.text || '' })));
    }
    LIVE_WATCH.snapshot = savedSnap;
    LIVE_WATCH.set5Seen = savedSet5;
    LIVE_WATCH.castSeen = savedCast;
    return out;
  },
  // v3.3.14 — 경기시작 30분 전 알림 검증용(알림 1회 기록 포함)
  pre30Info: () => ({
    title: PRE30_TITLE,
    minLeadMs: PRE30_MIN_LEAD_MS,
    maxLeadMs: PRE30_MAX_LEAD_MS,
    seen: Object.assign({}, state.pre30Seen || {}),
    count: LIVE_WATCH.pre30 || 0,
    bodyOf: (id) => { const m = MATCH_MAP[id]; return m ? pre30BodyOfMatch(m) : ''; },
    runNow: () => { try { return checkPre30Alerts(MATCHES, Date.now()); } catch (e) { return 'ERR ' + String((e && e.stack) || e); } },
  }),
};
