// TEAMLOOK SPORTS — v3.1.6 API-Sports 실데이터 어댑터
// · v3.1.6 — 경기 상세(농구 팀 스탯·선수 박스스코어·MVP) 를 Cloudflare Worker KV `/detail/{matchId}` 에서
//   가져오는 URL·파서(liveDetailUrl · parseMatchDetail) 를 추가한다.
// · v3.1.5 — 기본 소스를 Cloudflare Worker(teamlook-live-sync · KV · Cron */20)로 바꾸고,
//   로드 실패 시에만 GitHub Pages 의 ./data/live_matches.json 으로 자동 폴백한다.
// · 앱의 경기 스키마(v3.0.9 MATCHES 와 동일한 모양)로 변환한다.
// · v3.1.1 — 응답에 원래 들어 있는 팀 logo · 리그 logo · 국가 flag URL을 그대로 옮긴다(추가 호출 0).
// · v3.1.2 — 팀 이름을 team_ko.js 한글 사전으로 변환한다(JSON 에 이미 한글명이 있으면 그대로,
//   아직 영문이면 여기서 name_raw/name 을 사전에 걸어 표시용 한글명으로 바꾼다 · 추가 API 호출 0).
// · v3.1.3 — 팀 로고는 API-Sports CDN(https) 또는 여백 보정 자산(assets/logos/*.png) 경로를 그대로 옮긴다.
// · 순수 변환만 담당한다(DOM·localStorage 접근 없음). 팀·리그 등록은 app.js 가 한다.
// · 배당·핸디·언오버·기준점 같은 금지 필드/문구는 받지도 만들지도 않는다.
import { teamKo } from './team_ko.js';

// v3.1.5 — 기본: Cloudflare Worker(teamlook-live-sync · KV) / 폴백: GitHub Pages 스냅샷
export const LIVE_MATCHES_WORKER_URL = 'https://teamlook-live-sync.mememt77.workers.dev/live_matches.json';
export const LIVE_MATCHES_FALLBACK_URL = './data/live_matches.json';
export const LIVE_MATCHES_URL = LIVE_MATCHES_WORKER_URL;
export const LIVE_MATCHES_SCHEMA = 'teamlook-live-matches-v1';
export const LIVE_MATCHES_SOURCE = 'api-sports';

// v3.1.6 — 경기 상세(농구 팀 스탯·선수 박스스코어·MVP) — Worker KV `detail:{matchId}` 를 서빙하는 /detail/{id}
export const LIVE_DETAIL_BASE_URL = LIVE_MATCHES_WORKER_URL.replace(/\/live_matches\.json$/, '');
export const LIVE_DETAIL_SCHEMA = 'teamlook-match-detail-v1';
// v3.2.0 — 캐시된 경기 상세 목록(팀명 매칭·firsts 보유 여부) — 예정 경기 AI 경기 프리뷰의 최근 기록 참고용
export const LIVE_DETAIL_INDEX_URL = `${LIVE_DETAIL_BASE_URL}/detail_index.json`;

export function liveDetailUrl(matchId) {
  return `${LIVE_DETAIL_BASE_URL}/detail/${encodeURIComponent(String(matchId || ''))}`;
}

// v3.2.0 — /detail_index.json 파서: {schema, ids:{matchId:{updated_at,status,date_kst,home,away,firsts}}}
export function parseDetailIndex(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const ids = data.ids;
  if (!ids || typeof ids !== 'object' || Array.isArray(ids)) return null;
  const out = {};
  for (const [id, e] of Object.entries(ids)) {
    if (!e || typeof e !== 'object') continue;
    out[id] = {
      updated_at: str(e.updated_at),
      status: str(e.status),
      date_kst: str(e.date_kst),
      home: str(e.home),
      away: str(e.away),
      firsts: Number(e.firsts) ? 1 : 0,
    };
  }
  return out;
}

// Worker /detail/{id} 응답 검증 — 스키마·출처·match_id 일치·금지 용어 0건 확인 후 그대로 반환
export function parseMatchDetail(data, matchId) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.schema !== LIVE_DETAIL_SCHEMA || data.source !== LIVE_MATCHES_SOURCE) return null;
  if (matchId && data.match_id !== matchId) return null;
  if (BANNED_RE.test(JSON.stringify(data))) return null;
  if (!data.team_stats || typeof data.team_stats !== 'object' || !data.team_stats.home || !data.team_stats.away) return null;
  if (!data.players || typeof data.players !== 'object' || !data.players.home || !data.players.away) return null;
  return data;
}

const SPORTS = ['football', 'basketball', 'volleyball', 'baseball'];
const STATUSES = ['live', 'upcoming', 'finished'];
const PATTERNS = ['stripes', 'band', 'hoops', 'half', 'sash', 'chevron', 'diamond'];
const BANNED_RE = /프로토|토토|배트맨|베트맨|배당|핸디|언오버|기준점|유료픽|리딩방|쪽지|귓말/;

function str(v) {
  return v == null ? '' : String(v).trim();
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function validTeam(t) {
  return !!(t && typeof t === 'object' && str(t.id) && str(t.name));
}

export function isValidLiveMatch(m) {
  if (!m || typeof m !== 'object') return false;
  if (!str(m.id)) return false;
  if (!SPORTS.includes(m.sport)) return false;
  if (!STATUSES.includes(m.status)) return false;
  if (!validTeam(m.home) || !validTeam(m.away)) return false;
  if (Number.isNaN(new Date(m.kickoff).getTime())) return false;
  if (m.status !== 'upcoming') {
    if (!m.score || num(m.score.home) == null || num(m.score.away) == null) return false;
  }
  // 금지 용어가 섞인 레코드는 통째로 버린다 (Google Play 심사 안전)
  if (BANNED_RE.test(JSON.stringify(m))) return false;
  return true;
}

// live_matches.json → { updatedAt, dateKst, source, matches:[정규화된 레코드] }
export function parseLiveMatchesPayload(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.source !== LIVE_MATCHES_SOURCE) return null;
  if (!Array.isArray(data.matches)) return null;
  const seen = new Set();
  const matches = [];
  for (const it of data.matches) {
    if (!isValidLiveMatch(it)) continue;
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    matches.push(it);
  }
  if (!matches.length) return null;
  const updatedAt = !Number.isNaN(new Date(data.updated_at).getTime()) ? data.updated_at : new Date().toISOString();
  return {
    updatedAt,
    dateKst: str(data.date_kst),
    source: data.source,
    schema: str(data.schema),
    counts: data.counts || null,
    matches,
    // v3.2.0 — 농구 최근 경기 결과·쿼터 점수 캐시(스케줄) — 예정 경기 AI 경기 프리뷰 계산에만 쓴다
    sportpro: data.sportpro && typeof data.sportpro === 'object' && !Array.isArray(data.sportpro) ? data.sportpro : null,
  };
}

function hhmm(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function fmtKickoffKst(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')} (${wd}) ${hhmm(isoStr)}`;
}

// v3.1.2 — 영문 팀명을 한글 사전으로 변환한다. 이미 한글이거나 사전에 없으면 원문 유지.
function koTeam(sport, t) {
  const rawName = str(t.name_raw) || str(t.name);
  const rawShort = str(t.short_raw) || str(t.short) || rawName;
  const ko = teamKo(rawName) || teamKo(str(t.name));
  const hasKo = /[\uac00-\ud7a3]/.test(str(t.name));
  if (!ko) {
    return {
      name: str(t.name),
      short: str(t.short) || str(t.name),
      badge: str(t.badge),
      nameRaw: rawName,
    };
  }
  const short = ko.short || ko.name;
  const badge = hasKo && str(t.badge) ? str(t.badge) : Array.from(short.replace(/\s+/g, '')).slice(0, 2).join('');
  return { name: hasKo ? str(t.name) : ko.name, short: hasKo ? (str(t.short) || short) : short, badge, nameRaw: rawName, shortRaw: rawShort };
}

// v3.1.3 — 팀 로고 URL: API-Sports CDN(https) 또는 여백 보정 로컬 자산(assets/logos/*.png)만 통과
function logoUrlOf(t) {
  const s = str(t && t.logo);
  if (!s) return '';
  if (/^https:\/\//.test(s) || /^assets\/logos\/[A-Za-z0-9_]+\.png$/.test(s)) return s;
  return '';
}

// 실데이터 레코드 1건 → { match, teams:[...], league:{id,name,sport} }
export function buildAppMatch(r, updatedAt) {
  const sport = r.sport;
  const leagueId = str(r.league_id) || `api-${sport}-l0`;
  const leagueLogo = str(r.league_logo);
  const league = { id: leagueId, name: str(r.league) || str(r.league_raw) || '리그', sport, logo: leagueLogo };
  const homeKo = koTeam(sport, r.home || {});
  const awayKo = koTeam(sport, r.away || {});
  const teams = [
    {
      id: r.home.id,
      name: homeKo.name,
      short: homeKo.short || homeKo.name,
      badge: homeKo.badge || str(r.home.badge),
      logo: logoUrlOf(r.home),
      nameRaw: homeKo.nameRaw,
      shortRaw: homeKo.shortRaw || '',
      sport,
      leagueId,
    },
    {
      id: r.away.id,
      name: awayKo.name,
      short: awayKo.short || awayKo.name,
      badge: awayKo.badge || str(r.away.badge),
      logo: logoUrlOf(r.away),
      nameRaw: awayKo.nameRaw,
      shortRaw: awayKo.shortRaw || '',
      sport,
      leagueId,
    },
  ];
  const score = r.score ? { home: num(r.score.home) ?? 0, away: num(r.score.away) ?? 0 } : null;
  const hShort = teams[0].short;
  const aShort = teams[1].short;
  const match = {
    id: r.id,
    sport,
    leagueId,
    leagueName: league.name,
    leagueRaw: str(r.league_raw),
    leagueLogo,
    country: str(r.country),
    countryFlag: str(r.country_flag),
    round: str(r.round),
    venue: str(r.venue),
    status: r.status,
    kickoff: r.kickoff,
    homeId: r.home.id,
    awayId: r.away.id,
    real: true,
    realSource: LIVE_MATCHES_SOURCE,
    realUpdatedAt: updatedAt || null,
    realUpdatedLabel: hhmm(updatedAt || new Date().toISOString()),
    realStatusShort: str(r.status_short),
    realClock: str(r.clock),
    realMajor: !!r.major,
  };

  if (r.status === 'live' && score) {
    const ct = sport;
    const anchorSet = r.clock_anchor_set
      ? { setNo: num(r.clock_anchor_set.setNo) || 1, home: num(r.clock_anchor_set.home) || 0, away: num(r.clock_anchor_set.away) || 0 }
      : { setNo: 1, home: 0, away: 0 };
    const ticker = `${r.clock ? `${r.clock} · ` : ''}${hShort} ${score.home} : ${score.away} ${aShort}`;
    const infoLine = [match.country, match.venue].filter((x) => x && String(x).trim()).join(' · ')
      || (match.round ? `${league.name} · ${match.round}` : league.name);
    match.live = {
      clockType: ct,
      real: true,
      startClock: num(r.clock_sec) || 0,
      endClock: num(r.clock_sec) || 0,
      anchorScore: { ...score },
      anchorSet,
      anchorInning: sport === 'baseball' ? str(r.clock_anchor_inning) || str(r.clock) || '' : undefined,
      realPeriods: r.periods || null,
      realStats: Array.isArray(r.stats) ? r.stats : null,
      rawEvents: [],
      events: [],
      fans: [],
      baseChatCount: 0,
      ticker,
      infoLine,
    };
  } else if (r.status === 'finished' && score) {
    const hName = teams[0].name;
    const aName = teams[1].name;
    const summary = score.home === score.away
      ? `양 팀 ${score.home} : ${score.away} 무승부`
      : `${score.home > score.away ? hName : aName} ${Math.max(score.home, score.away)} : ${Math.min(score.home, score.away)} 승리`;
    match.result = {
      score: { ...score },
      summary,
      periods: r.periods || null,
      stats: Array.isArray(r.stats) ? r.stats : [],
      keyPlayers: [],
      highlight: {
        title: `${hShort} vs ${aShort} 하이라이트`,
        channel: league.name,
        query: `${league.name} ${hName} ${aName} 하이라이트`,
      },
    };
  } else if (r.status === 'upcoming') {
    const when = fmtKickoffKst(r.kickoff);
    const lines = [
      `${teams[0].name} (홈) vs ${teams[1].name} (원정)`,
      `${league.name}${match.round ? ` ${match.round}` : ''} · ${when} (한국시간)`,
      match.venue ? `경기장 · ${match.venue}${match.country ? ` (${match.country})` : ''}` : `${match.country || '해외'}에서 열리는 경기`,
    ];
    match.preview = {
      real: true,
      ai: lines,
      form: null,
      avg: null,
      h2h: [],
      injuries: [],
      chat: [],
    };
  }
  return { match, teams, league };
}

export function realTeamStyle(seed, hashFn) {
  const h = hashFn(seed);
  return { pattern: PATTERNS[h % PATTERNS.length] };
}
