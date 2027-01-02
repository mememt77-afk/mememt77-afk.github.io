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
import { teamKo } from './team_ko.js?v=3.3.10';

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
// v3.3.16 — 홈 진행 중 카드 실시간 해설 티커(최신 한글 문자 중계 1줄) — 0원 Worker /casts.json
export const LIVE_CASTS_URL = `${LIVE_DETAIL_BASE_URL}/casts.json`;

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
  // v3.3.8 — 해외 5대 축구 한글 문자 중계 상세(scoringLog: [{t,k,x,s,hs,as}])는 team_stats/players 없이도 통과
  const isFootballLog = data.sport === 'football' && Array.isArray(data.scoringLog);
  if (!isFootballLog) {
    const hasTeamStats = !!(data.team_stats && typeof data.team_stats === 'object' && data.team_stats.home && data.team_stats.away);
    const hasPlayers = !!(data.players && typeof data.players === 'object' && data.players.home && data.players.away);
    // v3.3.58 — 진행 중 WKBL 실시간 상세(wkbl-live)는 팀 기록(team_stats) 없이 선발·벤치·해설만 내려온다 → 선수 명단이 있으면 통과
    const wkblLive = data.detail_source === 'wkbl-live' || /^wkbl-/.test(String(data.match_id || matchId || ''));
    if (!hasTeamStats && !(wkblLive && hasPlayers)) return null;
    if (!hasPlayers) return null;
  }
  // v3.3.26 — 옛 KV NBA 상세(espn-bkb-*)의 분 버그 보정: '0:33'(min_sec 33) → '33:00'(1980초).
  //   ESPN MIN 은 콜론 없는 '분' 숫자라 0:XX 로 저장된 옛 상세만 고친다 (KBL·WKBL·축구의 정상 '39:25' 는 건드리지 않음)
  if (data.sport === 'basketball' && /^espn-bkb-/.test(String(data.match_id || matchId || '')) && data.players) {
    for (const side of ['home', 'away']) {
      for (const kind of ['starters', 'bench']) {
        const arr = data.players[side] && Array.isArray(data.players[side][kind]) ? data.players[side][kind] : [];
        for (const p of arr) {
          if (!p) continue;
          const m = /^0:(\d{1,2})$/.exec(String(p.minutes == null ? '' : p.minutes).trim());
          if (!m) continue;
          const n = parseInt(m[1], 10);
          if (n > 0 && n <= 48 && Number(p.min_sec) === n) {
            p.minutes = `${n}:00`;
            p.min_sec = n * 60;
          }
        }
      }
    }
  }
  return data;
}

const SPORTS = ['football', 'basketball', 'volleyball', 'baseball', 'hockey'];
const STATUSES = ['live', 'upcoming', 'finished'];
const PATTERNS = ['stripes', 'band', 'hoops', 'half', 'sash', 'chevron', 'diamond'];
const BANNED_RE = /프로토|토토|배트맨|베트맨|배당|핸디|언오버|기준점|유료픽|리딩방|쪽지|귓말/;

// ── v3.3.8 — 허용 리그(Allowlist): 국내 정규 4대 리그 + 세계 최상위 메이저만 노출한다 ──
//   · 축구 K리그1·2 · EPL · 라리가 · 분데스리가 · 세리에A · 리그1 · UEFA 챔피언스리그 · UEFA 유로파리그
//   · 농구 KBL · WKBL · NBA / 배구 V리그 남자부 · 여자부 / 야구 KBO · MLB · NPB
export const ALLOWED_LEAGUE_IDS = {
  // v3.3.44 — J리그1(jpn.1) · 호주 A-리그(aus.1) · 잉글랜드 챔피언십(eng.2) 추가 (Worker v2.7.2/v2.7.3)
  football: new Set(['kleague1', 'kleague2', 'epl', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'jpn.1', 'aus.1', 'eng.2', 'api-fbl-l2', 'api-fbl-l3']),
  basketball: new Set(['kbl', 'wkbl', 'nba']),
  volleyball: new Set(['api-vbl-l151', 'api-vbl-l152']),
  baseball: new Set(['kbo', 'mlb', 'npb', 'api-bsb-l1', 'api-bsb-l2', 'api-bsb-l5']),
  // v3.3.26 — 아이스하키는 NHL 하나만
  hockey: new Set(['nhl']),
};
export const ALLOWED_LEAGUE_NAMES = {
  football: new Set(['k리그1', 'k리그2', 'epl', '라리가', '분데스리가', '세리에a', '리그1', 'j리그1', '호주 a-리그', '잉글랜드 챔피언십', 'uefa 챔피언스리그', 'uefa 유로파리그']),
  basketball: new Set(['kbl', 'wkbl', 'nba']),
  volleyball: new Set(['v리그 남자부', 'v리그 여자부']),
  baseball: new Set(['kbo', 'mlb', 'npb', 'kbo 리그']),
  hockey: new Set(['nhl']),
};
export function isAllowedLeague(sport, leagueId, leagueName) {
  const ids = ALLOWED_LEAGUE_IDS[sport];
  if (ids && ids.has(str(leagueId))) return true;
  const nm = normLabel(str(leagueName));
  const names = ALLOWED_LEAGUE_NAMES[sport];
  return !!(names && nm && names.has(nm));
}
export function isAllowedMatchRecord(m) {
  if (!m || typeof m !== 'object') return false;
  return isAllowedLeague(m.sport, m.league_id, m.league || m.league_raw);
}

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
  // v3.3.8 — 해외 5대 축구(EPL·라리가·분데스리가·세리에A·리그1) + UEFA 대회 주요 경기장 한글명
  'Hill Dickinson Stadium': '힐 디킨슨 스타디움',
  'MKM Stadium': 'MKM 스타디움',
  'Tottenham Hotspur Stadium': '토트넘 홋스퍼 스타디움',
  'Emirates Stadium': '에미레이츠 스타디움',
  'Anfield': '안필드',
  'Etihad Stadium': '에티하드 스타디움',
  'Stamford Bridge': '스탬퍼드 브리지',
  "St James' Park": '세인트 제임스 파크',
  'St. James\' Park': '세인트 제임스 파크',
  'Villa Park': '빌라 파크',
  'London Stadium': '런던 스타디움',
  'King Power Stadium': '킹 파워 스타디움',
  'City Ground': '시티 그라운드',
  'Craven Cottage': '크레이븐 코티지',
  'Molineux Stadium': '몰리뉴 스타디움',
  'Vitality Stadium': '바이탈리티 스타디움',
  'Gtech Community Stadium': '지테크 커뮤니티 스타디움',
  'Elland Road': '엘런드 로드',
  'Unipol Domus': '우니폴 도무스',
  'Stadium of Light': '스타디움 오브 라이트',
  'Portman Road': '포트먼 로드',
  'Coventry Building Society Arena': '코번트리 빌딩 소사이어티 아레나',
  'Turf Moor': '터프 무어',
  'Riverside Stadium': '리버사이드 스타디움',
  "St. Mary's Stadium": '세인트 메리스 스타디움',
  'Ashton Gate': '애슈턴 게이트',
  'Bet365 Stadium': '벳365 스타디움',
  'Goodison Park': '구디슨 파크',
  'Bramall Lane': '브라몰 레인',
  'The Hawthorns': '더 호손스',
  'Vicarage Road': '비커리지 로드',
  'Carrow Road': '캐로 로드',
  'Loftus Road': '로프터스 로드',
  'Santiago Bernabéu': '산티아고 베르나베우',
  'Estadio Santiago Bernabéu': '산티아고 베르나베우',
  'Spotify Camp Nou': '스포티파이 캄프 누',
  'Camp Nou': '캄프 누',
  'Estadi Olímpic Lluís Companys': '에스타디 올림피크 루이스 콤파니스',
  'Riyadh Air Metropolitano': '리야드 에어 메트로폴리타노',
  'Civitas Metropolitano': '메트로폴리타노',
  'Estadio Metropolitano': '메트로폴리타노',
  'Ramón Sánchez-Pizjuán': '라몬 산체스 피스후안',
  'Estadio de La Cartuja': '라 카르투하',
  'San Mamés': '산 마메스',
  'Estadio de Mestalla': '메스타야',
  'Mestalla': '메스타야',
  'Estadio Benito Villamarín': '베니토 비야마린',
  'Reale Arena': '레알레 아레나',
  'Estadio de Balaídos': '발라이도스',
  'RCDE Stadium': 'RCDE 스타디움',
  'Estadio Coliseum': '콜리세움',
  'Estadio Municipal de Montilivi': '몬틸리비',
  'El Sadar': '엘 사다르',
  'Estadio de Vallecas': '바예카스',
  'Allianz Arena': '알리안츠 아레나',
  'Signal Iduna Park': '지그날 이두나 파르크',
  'BVB Stadion Dortmund': '도르트문트 스타디움',
  'BayArena': '바이아레나',
  'Red Bull Arena': '레드불 아레나',
  'Mercedes-Benz Arena': '메르세데스-벤츠 아레나',
  'MHPArena': 'MHP 아레나',
  'Volkswagen Arena': '폭스바겐 아레나',
  'Deutsche Bank Park': '도이체 방크 파크',
  'Europa-Park Stadion': '유로파파크 슈타디온',
  'Weserstadion': '베저슈타디온',
  'Millerntor-Stadion': '밀른토어 슈타디온',
  'Stadion An der Alten Försterei': '알텐 푀르스터라이',
  'PreZero Arena': '프리제로 아레나',
  'WWK Arena': 'WWK 아레나',
  'Mewa Arena': '메바 아레나',
  'Borussia-Park': '보루시아 파크',
  'San Siro': '산 시로',
  'Giuseppe Meazza': '주세페 메아차',
  'Stadio Giuseppe Meazza': '주세페 메아차',
  'Allianz Stadium': '알리안츠 스타디움',
  'Stadio Olimpico': '스타디오 올림피코',
  'Stadio Diego Armando Maradona': '디에고 아르만도 마라도나',
  'Stadio Artemio Franchi': '아르테미오 프란키',
  "Stadio Renato Dall'Ara": '레나토 달라라',
  'Gewiss Stadium': '게비스 스타디움',
  'Stadio Friuli': '프리울리',
  'Bluenergy Stadium': '블루에너지 스타디움',
  'Stadio Via del Mare': '비아 델 마레',
  'Stadio Marcantonio Bentegodi': '벤테고디',
  'Stadio Ennio Tardini': '타르디니',
  'Stadio Luigi Ferraris': '루이지 페라리스',
  'Stadio Carlo Castellani': '카를로 카스텔라니',
  'Stadio Pier Luigi Penzo': '펜초',
  'Parc des Princes': '파르크 데 프랭스',
  'Orange Vélodrome': '오랑주 벨로드롬',
  'Stade Vélodrome': '벨로드롬',
  'Stade Louis II': '스타드 루이 2세',
  'Groupama Stadium': '그루파마 스타디움',
  'Stade Pierre-Mauroy': '피에르 모루아',
  'Stade de la Beaujoire': '보주아르',
  'Roazhon Park': '로아종 파크',
  'Stade Geoffroy-Guichard': '제프루아 기샤르',
  'Stade Auguste-Delaune': '오귀스트 들론',
  'Stade Bollaert-Delelis': '볼라르 들렐리스',
  'Stade Gabriel Montpied': '가브리엘 몽피에',
  'Stade du Moustoir': '뒤 무스투아르',
  'Stade Francis-Le Blé': '프랑시스 르 블레',
  'Stade Raymond Kopa': '레몽 코파',
  'Allianz Riviera': '알리안츠 리비에라',
  'Stade de l\'Aube': '스타드 드 로브',
  'Stade Saint-Symphorien': '생심포리앵',
  "Stade Michel d'Ornano": '미셸 도르나노',
  'Estádio da Luz': '에스타디오 다 루즈',
  'Estádio José Alvalade': '에스타디오 주제 알바라드',
  'Estádio do Dragão': '에스타디오 두 드라강',
  'Johan Cruijff ArenA': '요한 크루이프 아레나',
  'Johan Cruyff Arena': '요한 크루이프 아레나',
  'Philips Stadion': '필립스 스타디온',
  'De Kuip': '더 카위프',
  'Stadion Feijenoord': '더 카위프',
  'Celtic Park': '셀틱 파크',
  'Ibrox Stadium': '아이브록스 스타디움',
  'Rams Park': '람스 파크',
  'Şükrü Saracoğlu Stadium': '쉬크뤼 사라조을루',
  'Karaiskakis Stadium': '카라이스카키스 스타디움',
  'Fortuna Arena': '포르투나 아레나',
  'Parken': '파르켄',
  'Jan Breydel Stadium': '얀 브레이델 스타디움',
  // v3.3.10 — NBA 경기장 한글명(오늘 라이브·종료 카드에 보이는 영문 경기장명 포함)
  'Moda Center': '모다 센터',
  'State Farm Arena': '스테이트 팜 아레나',
  'Spectrum Center': '스펙트럼 센터',
  'Gainbridge Fieldhouse': '게인브리지 필드하우스',
  'American Airlines Center': '아메리칸 에어라인스 센터',
  'FedExForum': '페덱스포럼',
  'Paycom Center': '페이콤 센터',
  'Barclays Center': '바클레이스 센터',
  'United Center': '유나이티드 센터',
  'Rocket Mortgage FieldHouse': '로켓 모기지 필드하우스',
  'Fiserv Forum': '파이서브 포럼',
  'Target Center': '타깃 센터',
  'Smoothie King Center': '스무디 킹 센터',
  'Kia Center': '기아 센터',
  'Wells Fargo Center': '웰스 파고 센터',
  'Footprint Center': '풋프린트 센터',
  'Delta Center': '델타 센터',
  'Capital One Arena': '캐피털 원 아레나',
  // v3.3.26 — NHL 아이스하키 32개 홈 경기장
  'Honda Center': '혼다 센터',
  'KeyBank Center': '키뱅크 센터',
  'Lenovo Center': '레노버 센터',
  'Nationwide Arena': '네이션와이드 아레나',
  'Scotiabank Saddledome': '스코샤뱅크 새들돔',
  'PSD Bank Dome': 'PSD 뱅크 돔',
  'Rogers Place': '로저스 플레이스',
  'Amerant Bank Arena': '애머런트 뱅크 아레나',
  'Grand Casino Arena': '그랜드 카지노 아레나',
  'Bell Centre': '벨 센터',
  'Prudential Center': '프루덴셜 센터',
  'Bridgestone Arena': '브리지스톤 아레나',
  'UBS Arena': 'UBS 아레나',
  'Canadian Tire Centre': '캐나디언 타이어 센터',
  'Xfinity Mobile Arena': '엑스피니티 모바일 아레나',
  'PPG Paints Arena': 'PPG 페인츠 아레나',
  'Climate Pledge Arena': '클라이밋 플레지 아레나',
  'SAP Center at San Jose': 'SAP 센터',
  'Enterprise Center': '엔터프라이즈 센터',
  'Benchmark International Arena': '벤치마크 인터내셔널 아레나',
  'Rice-Eccles Stadium': '라이스-에클스 스타디움',
  'Rogers Arena': '로저스 아레나',
  'T-Mobile Arena': 'T-모바일 아레나',
  'Canada Life Centre': '캐나다 라이프 센터',
};

// v3.3.8 — 경기장 이름 정규화(소문자 · 악센트/마침표/따옴표 제거 · 앞 'the' 제거 · 공백 정리)
function venueKey(s) {
  return String(s == null ? '' : s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\./g, ' ')
    .replace(/^\s*the\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const VENUE_KO_KEY = (() => {
  const out = {};
  for (const [k, v] of Object.entries(VENUE_KO)) {
    const kk = venueKey(k);
    if (kk && !out[kk]) out[kk] = v;
  }
  return out;
})();

export function koVenue(raw) {
  const s = str(raw).trim();
  if (!s) return '';
  if (/[\uac00-\ud7a3]/.test(s)) return s;
  if (VENUE_KO[s]) return VENUE_KO[s];
  const k = venueKey(s);
  if (VENUE_KO_KEY[k]) return VENUE_KO_KEY[k];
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
  'nhl': 'NHL',
  // v3.3.44 — Worker v2.7.2/v2.7.3 신규 축구 3리그
  'jpn.1': 'J리그1',
  'aus.1': '호주 A-리그',
  'eng.2': '잉글랜드 챔피언십',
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

// v3.3.29 — 미국 주·캐나다 주 한글 표기 (예정 경기 경기장 캡션 · ESPN gameInfo.venue.address.state)
const STATE_KO = {
  NC: '노스캐롤라이나', TX: '텍사스', CA: '캘리포니아', FL: '플로리다', NY: '뉴욕', IL: '일리노이', OH: '오하이오',
  PA: '펜실베이니아', MA: '매사추세츠', GA: '조지아', TN: '테네시', CO: '콜로라도', UT: '유타', AZ: '애리조나',
  OR: '오리건', WA: '워싱턴', WI: '위스콘신', MN: '미네소타', MI: '미시간', IN: '인디애나', KY: '켄터키',
  MO: '미주리', LA: '루이지애나', OK: '오클라호마', NV: '네바다', VA: '버지니아', DC: '컬럼비아특별구',
  MD: '메릴랜드', NJ: '뉴저지', CT: '코네티컷', NH: '뉴햄프셔', RI: '로드아일랜드', NE: '네브래스카',
  KS: '캔자스', IA: '아이오와', ID: '아이다호', NM: '뉴멕시코', AL: '앨라배마', AR: '아칸소', MS: '미시시피',
  SC: '사우스캐롤라이나', WV: '웨스트버지니아', DE: '델라웨어', HI: '하와이', AK: '알래스카',
  Ontario: '온타리오', Quebec: '퀘벡', Alberta: '앨버타', 'British Columbia': '브리티시컬럼비아', Manitoba: '매니토바',
  Saskatchewan: '서스캐처원', 'Nova Scotia': '노바스코샤', 'New Brunswick': '뉴브런즈윅',
  'Newfoundland and Labrador': '뉴펀들랜드 래브라도', 'Prince Edward Island': '프린스에드워드아일랜드',
};
export function koStateName(raw) {
  const s = str(raw).trim();
  if (!s) return '';
  if (/[\uac00-\ud7a3]/.test(s)) return s;
  return STATE_KO[s] || STATE_KO[s.replace(/-/g, ' ')] || '';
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

// v3.3.15 — 진행 중 홈 카드 실시간 해설 1줄: {t, k, x, s} — 한글 문장이 있고 금지어가 없을 때만 통과
export function normalizeLastCast(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const x = str(v.x).replace(/\s+/g, ' ').trim();
  if (!x || !/[\uac00-\ud7a3]/.test(x)) return null;
  const probe = x.replace(/\b(?:AFC|FC)\b/g, ''); // 팀 약칭(AFC 본머스·FC …)은 한국어 팀명의 일부
  if (/[A-Za-z]{2,}/.test(probe)) return null; // 영문 이름 잔존 금지
  if (BANNED_RE.test(x)) return null;
  const out = { t: str(v.t).trim().slice(0, 24), k: str(v.k).trim().slice(0, 16) || 'info', x: x.slice(0, 120), s: str(v.s) === 'home' || str(v.s) === 'away' ? str(v.s) : '' };
  return out;
}

// v3.3.17 — 하프타임 판정: 서버가 주는 휴식 표기(하프타임 · HT · HALFTIME · Half Time · 전반 종료 · 2Q 종료 · 2Q 0:00)를 하나로 본다
//   · 배구에는 하프타임이 없다 → 호출부에서 종목을 확인한다
//   · '2Q'(진행 중) 는 하프타임이 아니고, 시계가 0:00 인 2쿼터(2Q 0:00 · 2쿼터 0:00)만 하프타임 휴식으로 본다
export function isHalftimeClockText(v) {
  const s = str(v).replace(/\s+/g, ' ').trim();
  if (!s) return false;
  if (/하프\s*타임/.test(s)) return true;
  if (/^(?:HT|HALFTIME|HALF[\s-]?TIME)$/i.test(s)) return true;
  if (/^(?:전반\s*종료|2\s*(?:Q|쿼터|Quarter)\s*(?:종료|끝))$/i.test(s)) return true;
  if (/^2\s*(?:Q|쿼터|Quarter)\s*0?0:00$/i.test(s)) return true;
  return false;
}
// v3.3.17 — 서버 시계 표기를 앱 표기로 통일: 하프타임이면 '하프타임' 하나로
//   · 상태 코드(status_short)가 HT 이면 시계가 옛 값이어도 하프타임
//   · 배구의 '2세트' 같은 값은 그대로 둔다
//   · 축구 '45'+6'' 같은 추가시간 표기는 그대로(하프타임이 아님)
export function koLiveClock(sport, clock, statusShort) {
  const c = str(clock);
  if (sport === 'volleyball') return c;
  if (isHalftimeClockText(c) || isHalftimeClockText(statusShort)) return '하프타임';
  return c;
}

// v3.3.17 — 홈 카드 축구 경고·퇴장 딱지: {home:{y,r}, away:{y,r}} — 실제 ESPN 공식 집계만 통과
//   · 둘 다 0이면 null(딱지 없음) · 음수·비수치는 0으로
//   · 배구·야구·농구 레코드에는 카드가 없다
// v3.3.18 — 퇴장 시각(redMins: ["20'", "53'"]) — ESPN summary.keyEvents 의 clock.displayValue 원문만 통과(허구 시각 금지)
export function normalizeCards(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const mins = (s) => {
    if (!Array.isArray(s.redMins)) return [];
    const out = [];
    for (const x of s.redMins) {
      const t = String(x == null ? '' : x).trim().replace(/\u2032/g, "'");
      if (/^\d+'(?:\+\d+')?$/.test(t) && !out.includes(t)) out.push(t);
      if (out.length >= 8) break;
    }
    return out;
  };
  const side = (s) => {
    if (!s || typeof s !== 'object') return { y: 0, r: 0, redMins: [] };
    const y = Math.max(0, Math.floor(Number(s.y) || 0));
    const r = Math.max(0, Math.floor(Number(s.r) || 0));
    return { y, r, redMins: r > 0 ? mins(s) : [] };
  };
  const home = side(v.home);
  const away = side(v.away);
  if (!home.y && !home.r && !away.y && !away.r) return null;
  return { home, away };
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
    // v3.3.8 — 허용 리그(Allowlist)만 표시: 국내 정규 4대 리그 + 세계 최상위 메이저 (잡리그·2부·윈터리그 제외)
    if (!isAllowedMatchRecord(it)) continue;
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    matches.push(it);
  }
  // v3.3.0 — D+1~D+3 미래 예정 경기(matches_future)도 같은 스키마로 합쳐 MATCHES 에 올린다 (일정·상세 탭의 내일/다가오는 날짜)
  if (Array.isArray(data.matches_future)) {
    for (const it of data.matches_future) {
      if (!isValidLiveMatch(it)) continue;
      if (!isAllowedMatchRecord(it)) continue;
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

// v3.3.59 — 배구 API 리그 id(api-vbl-l151 남자부 · api-vbl-l152 여자부)를 정적 리그 칸(vleague_m · vleague_w)과 같은 id 로 통일
//   · 일정 리그 칩·홈 리그 선택 시트에 'V리그 남자부/여자부'가 두 벌로 중복되던 문제 해결
export const CANON_LEAGUE_ID = { 'api-vbl-l151': 'vleague_m', 'api-vbl-l152': 'vleague_w' };
// 실데이터 레코드 1건 → { match, teams:[...], league:{id,name,sport} }
export function buildAppMatch(r, updatedAt) {
  const sport = r.sport;
  const rawLeagueId = str(r.league_id) || `api-${sport}-l0`;
  const leagueId = CANON_LEAGUE_ID[rawLeagueId] || rawLeagueId;
  const leagueLogo = str(r.league_logo);
  // v3.2.5 — 리그명·국가명·라운드도 한글로(영문 스냅샷이면 여기서 변환)
  const country = koCountryName(r.country || r.country_raw);
  const leagueName = koLeagueName(sport, rawLeagueId, r.league || r.league_raw, r.league_raw || r.league, country);
  const roundName = koRoundName(r.round);
  const league = { id: leagueId, name: leagueName, sport, logo: leagueLogo };
  const homeKo = koTeam(sport, r.home || {}, rawLeagueId);
  const awayKo = koTeam(sport, r.away || {}, rawLeagueId);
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
    // v3.3.17 — 하프타임 표기 통일('하프타임') · 실제 ESPN 경고/퇴장 딱지(없으면 null)
    realClock: koLiveClock(sport, str(r.clock), str(r.status_short)),
    cards: sport === 'football' ? normalizeCards(r.cards) : null,
    realMajor: !!r.major,
    // v3.3.15 — 홈 진행 중 카드 실시간 해설 티커(실제 문자 중계 최신 1줄 · 서버가 붙여 주는 last_cast)
    lastCast: normalizeLastCast(r.last_cast),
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
