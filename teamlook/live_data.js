// TEAMLOOK SPORTS — v3.3.0 API-Sports 실데이터 어댑터 (matches_future · 공식 standings · SportsAPI Pro 프리뷰)
// · v3.2.8 — 자동 업데이트: 정적 import 를 app.js 와 같은 버전 쿼리(?v=3.3.0)로 맞춘다. 데이터 어댑터 변경 없음.
// · v3.2.7 — 백그라운드 Web Push 설정 추가: VAPID 공개키(/push/public-key) · 구독/해제/테스트 엔드포인트 상수.
// · v3.2.6 — 날짜별 아카이브(최근 7일 · Worker KV) 어댑터 추가: /archives.json 색인 · /archive/{YYYY-MM-DD}.json 스냅샷.
//   아카이브 JSON 은 live_matches.json 과 같은 스키마라 parseLiveMatchesPayload·buildAppMatch 를 그대로 쓴다(추가 API 호출 0).
// · v3.2.5 — 리그명·국가명·라운드도 화면에서 100% 한글로 바꾼다(team_ko.js 사전 보강 + 여기 런타임 매핑).
//   동기화 전 영문 스냅샷이 와도 앱에서 바로 한글 표기가 된다(추가 API 호출 0).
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
import { teamKo } from './team_ko.js?v=3.3.4';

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

// v3.2.6 — 날짜별 아카이브(최근 7일 롤링 · 어제 종료 경기 기록)
export const LIVE_ARCHIVES_INDEX_URL = `${LIVE_DETAIL_BASE_URL}/archives.json`;
// v3.2.7 — 백그라운드 Web Push (VAPID 공개키 · 구독/해제/테스트). 비밀키는 Worker Secret 에만 있다.
export const LIVE_PUSH_PUBLIC_KEY_URL = `${LIVE_DETAIL_BASE_URL}/push/public-key`;
export const LIVE_PUSH_SUBSCRIBE_URL = `${LIVE_DETAIL_BASE_URL}/push/subscribe`;
export const LIVE_PUSH_UNSUBSCRIBE_URL = `${LIVE_DETAIL_BASE_URL}/push/unsubscribe`;
export const LIVE_PUSH_TEST_URL = `${LIVE_DETAIL_BASE_URL}/push/test`;
// /push/public-key 가 막힐 때만 쓰는 공개키 사본(비밀 아님 · 65바이트 uncompressed P-256)
export const LIVE_PUSH_PUBLIC_KEY_FALLBACK = 'BHMuJqVqza31mQHpUThcqSvidlvfG3gvXvpAhRWgrJG4fVwNxYXCBCSdudMR6g59ILv6RSkmvhXaZVLay6huiXU';
export function liveArchiveUrl(dateKst) {
  return `${LIVE_DETAIL_BASE_URL}/archive/${encodeURIComponent(String(dateKst || ''))}.json`;
}
// /archives.json → { dates: ['2026-12-28', …](최신순 최대 7일), updatedAt }
export function parseArchiveIndex(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const raw = Array.isArray(data.dates) ? data.dates : [];
  const dates = raw
    .map((d) => str(d))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .filter((d, i, a) => a.indexOf(d) === i)
    .sort()
    .reverse()
    .slice(0, 7);
  return { dates, updatedAt: str(data.updatedAt) };
}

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

// ── v3.2.5 — 리그명·국가명·라운드 한글 매핑(동기화 스크립트 teamlook_sync.py 와 같은 표) ──────────
const COUNTRY_KO = {
  USA: '미국', 'United States': '미국', 'South Korea': '대한민국', 'South-Korea': '대한민국',
  'United-Kingdom': '영국', 'Puerto-Rico': '푸에르토리코', 'Dominican-Republic': '도미니카 공화국',
  Venezuela: '베네수엘라', Mexico: '멕시코', Colombia: '콜롬비아', Australia: '호주', England: '잉글랜드',
  Scotland: '스코틀랜드', Belgium: '벨기에', Italy: '이탈리아', Spain: '스페인', Germany: '독일',
  France: '프랑스', Portugal: '포르투갈', Netherlands: '네덜란드', Turkey: '튀르키예', Greece: '그리스',
  Russia: '러시아', Poland: '폴란드', Finland: '핀란드', China: '중국', Croatia: '크로아티아',
  Serbia: '세르비아', 'Bosnia-and-Herzegovina': '보스니아 헤르체고비나', 'Czech-Republic': '체코',
  Slovakia: '슬로바키아', Sweden: '스웨덴', Denmark: '덴마크', Austria: '오스트리아', Argentina: '아르헨티나',
  Brazil: '브라질', Chile: '칠레', Cyprus: '키프로스', Latvia: '라트비아', Lithuania: '리투아니아',
  Estonia: '에스토니아', Israel: '이스라엘', Iran: '이란', Lebanon: '레바논', Kosovo: '코소보',
  Montenegro: '몬테네그로', Europe: '유럽', World: '월드', 'Saudi-Arabia': '사우디아라비아',
  'Saudi Arabia': '사우디아라비아', Egypt: '이집트', Morocco: '모로코', Indonesia: '인도네시아',
  Japan: '일본', Thailand: '태국', Qatar: '카타르', Ghana: '가나', Jamaica: '자메이카', Senegal: '세네갈',
  Sudan: '수단', Syria: '시리아', Uganda: '우간다', Rwanda: '르완다', Libya: '리비아', Mali: '말리',
  Benin: '베냉', Cameroon: '카메룬', Congo: '콩고', 'Ivory-Coast': '코트디부아르', Ethiopia: '에티오피아',
  Gambia: '감비아', Bahrain: '바레인', 'Hong-Kong': '홍콩', Albania: '알바니아',
  'Antigua-And-Barbuda': '앤티가 바부다', 'Trinidad-And-Tobago': '트리니다드 토바고',
  'Northern-Ireland': '북아일랜드', Bangladesh: '방글라데시', 'South-Africa': '남아프리카공화국',
  'New-Zealand': '뉴질랜드', 'Costa-Rica': '코스타리카', 'El-Salvador': '엘살바도르',
  Guatemala: '과테말라', Honduras: '온두라스', Panama: '파나마', Peru: '페루', Paraguay: '파라과이',
  Uruguay: '우루과이', Ecuador: '에콰도르', Bolivia: '볼리비아', Iceland: '아이슬란드',
  Norway: '노르웨이', Switzerland: '스위스', Hungary: '헝가리', Romania: '루마니아', Bulgaria: '불가리아',
  Slovenia: '슬로베니아', Georgia: '조지아', Kazakhstan: '카자흐스탄', India: '인도',
  Malaysia: '말레이시아', Singapore: '싱가포르', Philippines: '필리핀', Vietnam: '베트남',
  Uzbekistan: '우즈베키스탄', Iraq: '이라크', Jordan: '요르단', Kuwait: '쿠웨이트', Oman: '오만', UAE: '아랍에미리트',
};

// v3.3.4 — 경기장 영문명 → 한글 (현재 라이브·아카이브에 자주 보이는 국내·주요 경기장 · 사전에 없으면 영문 원문 유지)
const VENUE_KO = {
  'Wonju Gymnasium': '원주종합체육관',
  'Anyang Gymnasium': '안양 정관장 아레나',
  'Bucheon Gymnasium': '부천체육관',
  'Toyota Center': '토요타 센터',
  'Rocket Arena': '로켓 아레나',
  'Kaseya Center': '카세야 센터',
  'Madison Square Garden': '매디슨 스퀘어 가든',
  'Amway Center': '앰웨이 센터',
  'Golden 1 Center': '골든 1 센터',
  'Little Caesars Arena': '리틀 시저스 아레나',
  'Frost Bank Center': '프로스트 뱅크 센터',
  'Ball Arena': '볼 아레나',
  'Chase Center': '체이스 센터',
  'Intuit Dome': '인튜이트 돔',
  'Crypto.com Arena': '크립토닷컴 아레나',
  'Scotiabank Arena': '스코샤뱅크 아레나',
  'TD Garden': 'TD 가든',
  'Mortgage Matchup Center': '모기지 매치업 센터',
  'Old Trafford': '올드 트래퍼드',
  'Selhurst Park': '셀허스트 파크',
  'Afterpay Arena': '애프터페이 아레나',
  'Qudos Bank Arena': '쿠도스 뱅크 아레나',
  'State Basketball Centre': '스테이트 바스켓볼 센터',
  'Suzhou Sports Centre': '쑤저우 스포츠 센터',
  'Shenzhen Dayun Arena': '선전 다윈 아레나',
  'Tap Seac Multisport Pavilion': '탑식 다목적 체육관',
};

export function koVenue(raw) {
  const s = str(raw).trim();
  if (!s) return '';
  if (/[\uac00-\ud7a3]/.test(s)) return s;
  if (VENUE_KO[s]) return VENUE_KO[s];
  const k = s.toLowerCase().replace(/\s+/g, ' ');
  for (const key of Object.keys(VENUE_KO)) {
    if (key.toLowerCase().replace(/\s+/g, ' ') === k) return VENUE_KO[key];
  }
  return s;
}

const LEAGUE_KO_BY_ID = {
  'api-fbl-l667': '클럽 친선경기',
  'api-fbl-l811': '방글라데시 페더레이션컵',
  'api-fbl-l290': '이란 프로리그',
  'api-fbl-l309': '사우디 2부 리그',
  'api-fbl-l496': '이스라엘 리가 알레프',
  'api-fbl-l363': '에티오피아 프리미어리그',
  'api-bkb-l18': '아르헨티나 리가 A',
  'api-bkb-l423': '미국 NCAA 여자부',
  'api-bkb-l26': '브라질 NBB',
  'api-bkb-l125': '중국 WCBA',
  'api-vbl-l38': '체코 엑스트랄리가',
  'api-vbl-l157': '스페인 슈퍼컵',
  'api-vbl-l151': 'V리그 남자부',
  'api-vbl-l152': 'V리그 여자부',
};

// 리그 원문(영문) 소문자 → [국가명 접두 여부, 한글명]
const LEAGUE_KO_BY_RAW = {
  'friendlies clubs': [false, '클럽 친선경기'],
  'federation cup': [true, '페더레이션컵'],
  'persian gulf pro league': [false, '이란 프로리그'],
  'liga alef': [true, '리가 알레프'],
  'liga a': [true, '리가 A'],
  'ncaa women': [false, '미국 NCAA 여자부'],
  'nbb': [true, 'NBB'],
  'extraliga': [true, '엑스트랄리가'],
  'super cup': [true, '슈퍼컵'],
  'volleyball league': [false, 'V리그 남자부'],
  'volleyball league women': [false, 'V리그 여자부'],
};

function hasHangulText(s) {
  return /[\uac00-\ud7a3]/.test(String(s || ''));
}
function normLabel(s) {
  return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
}

export function koCountryName(raw) {
  const s = str(raw);
  if (!s || hasHangulText(s)) return s;
  if (COUNTRY_KO[s]) return COUNTRY_KO[s];
  if (COUNTRY_KO[s.replace(/\s+/g, '-')]) return COUNTRY_KO[s.replace(/\s+/g, '-')];
  if (COUNTRY_KO[s.replace(/-/g, ' ')]) return COUNTRY_KO[s.replace(/-/g, ' ')];
  return s;
}

export function koRoundName(raw) {
  const s = str(raw);
  if (!s || hasHangulText(s)) return s;
  if (s === 'Regular Season') return '';
  let m = s.match(/^Regular Season - (\d+)$/);
  if (m) return `${m[1]}라운드`;
  if (s === 'Round of 16') return '16강';
  if (s === 'Quarter-finals' || s === 'Quarterfinals') return '8강';
  if (s === 'Semi-finals' || s === 'Semifinals') return '4강';
  if (s === 'Final') return '결승';
  m = s.match(/^Group Stage - (\d+)$/);
  if (m) return `조별리그 ${m[1]}차전`;
  if (/^Group Stage$/i.test(s)) return '조별리그';
  if (/^(Club )?Friendlies$/i.test(s)) return '클럽 친선경기';
  m = s.match(/^Round of (\d+)$/i);
  if (m) return `${m[1]}강`;
  m = s.match(/^(North|South|East|West)\s*-\s*(\d+)$/i);
  if (m) {
    const reg = { north: '북부', south: '남부', east: '동부', west: '서부' }[m[1].toLowerCase()];
    return `${reg} ${m[2]}라운드`;
  }
  m = s.match(/League Phase\s*-\s*(\d+)/i);
  if (m) return `리그 페이즈 ${m[1]}차전`;
  return s;
}

export function koLeagueName(sport, leagueId, name, raw, country) {
  const cur = str(name) || str(raw) || '리그';
  if (hasHangulText(cur)) return cur;
  const byId = LEAGUE_KO_BY_ID[str(leagueId)];
  if (byId) return byId;
  const hit = LEAGUE_KO_BY_RAW[normLabel(str(raw) || cur)];
  const cc = hasHangulText(country) && country !== '월드' ? `${country} ` : '';
  if (hit) return hit[0] ? `${cc}${hit[1]}` : hit[1];
  const dm = normLabel(str(raw) || cur).match(/^division\s*(\d+)$/);
  if (dm) return `${cc}${dm[1]}부 리그`;
  return cur;
}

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
  // v3.3.0 — D+1~D+3 미래 예정 경기(matches_future)도 같은 스키마로 합쳐 MATCHES 에 올린다 (일정·상세 탭의 내일/다가오는 날짜)
  if (Array.isArray(data.matches_future)) {
    for (const it of data.matches_future) {
      if (!isValidLiveMatch(it)) continue;
      if (seen.has(it.id)) continue;
      seen.add(it.id);
      matches.push(it);
    }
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
    // v3.3.0 — 공식 API-Sports /standings 순위표 · SportsAPI Pro 축구 V2 프리뷰(예정 경기 프리뷰 10항목)
    standings: data.standings && typeof data.standings === 'object' && data.standings.leagues && typeof data.standings.leagues === 'object' ? data.standings : null,
    previews: data.previews && typeof data.previews === 'object' && data.previews.items && typeof data.previews.items === 'object' && !Array.isArray(data.previews.items) ? data.previews.items : null,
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
function koTeam(sport, t, leagueId) {
  const rawName = str(t.name_raw) || str(t.name);
  const rawShort = str(t.short_raw) || str(t.short) || rawName;
  // v3.3.4 — 리그 조건 분기(leagueId): 배구 남자부 'KB Stars' = 의정부 KB손해보험 스타즈
  const ko = teamKo(rawName, leagueId) || teamKo(str(t.name), leagueId);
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
  // v3.2.5 — 리그명·국가명·라운드도 한글로(영문 스냅샷이면 여기서 변환)
  const country = koCountryName(r.country || r.country_raw);
  const leagueName = koLeagueName(sport, leagueId, r.league || r.league_raw, r.league_raw || r.league, country);
  const roundName = koRoundName(r.round);
  const league = { id: leagueId, name: leagueName, sport, logo: leagueLogo };
  const homeKo = koTeam(sport, r.home || {}, leagueId);
  const awayKo = koTeam(sport, r.away || {}, leagueId);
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
    country,
    countryFlag: str(r.country_flag),
    round: roundName,
    venue: koVenue(str(r.venue)),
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
