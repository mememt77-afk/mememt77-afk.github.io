#!/usr/bin/env python3
"""TEAMLOOK SPORTS v3.2.0 — 두 데이터(API-Sports + SportsAPI Pro) 실데이터 수집 스크립트

v3.2.0 — 농구 주요 리그(NBA·KBL·WKBL)의 첫 득점 · 첫 3점 · 첫 자유투 + 득점 타임라인(incidents)을
         GitHub Actions 러너에서만 추가 수집해 기존 경기 상세(detail:{matchId})의 firsts · scoringLog 로
         병합한다. 스케줄은 날짜별 캐시(오늘 3시간 · 어제 1회) · 이미 firsts 가 있는 종료 경기는 재호출 0회 ·
         회당 신규 incidents 최대 4경기 · 잔여 호출 부족/HTTP 429/403 이면 안전 중단.

v3.1.6 — 농구 주요 리그(NBA·KBL·WKBL) live/finished 경기의 상세 기록(팀 스탯 · 선수 박스스코어 ·
         최다 득점 MVP)을 GitHub Actions 러너에서만 추가 수집한다(경기당 2콜: statistics/teams ·
         statistics/players). 잔여 호출 25회 미만이면 중단 · 회당 최대 3경기 · 이미 finished 로
         캐시된 경기(Worker KV detail_index.json)는 재호출 0회. 결과는 live_matches.json 의
         `details` 맵에 담아 POST /ingest 로 보내면 Worker 가 KV `detail:{matchId}` 로 나눠 저장한다.
         Cloudflare Worker 는 API-Sports 를 직접 호출하지 않는다(공유 IP 정지 위험 차단).

v3.1.3 — 팀 로고 여백 보정 매핑(scripts/logo_overrides.json)을 적용한다. 여백이 크거나 치우친 로고는

v3.1.3 — 팀 로고 여백 보정 매핑(scripts/logo_overrides.json)을 적용한다. 여백이 크거나 치우친 로고는
         정중앙 정사각형 자산(assets/logos/*.png) 경로를 우선 저장한다(추가 API 호출 0).

v3.1.2 — 팀 이름을 team_ko.json 한글 사전으로 변환해 저장한다(name=정식 한글명 · short=짧은 표기,
         영문 원문은 name_raw 에 보관, 사전에 없는 마이너 팀은 영문 원문 유지 — 추가 API 호출 0).
         `--relocalize` 로 기존 live_matches.json 을 API 호출 없이 바로 한글 변환·재생성할 수 있다.

v3.1.1 — 응답에 원래 들어 있는 팀 logo · 리그 logo · 국가 flag URL을 추가 저장한다(추가 API 호출 0).

GitHub Actions(teamlook-sync.yml)에서 하루 12회 실행되어 오늘(KST) 4종목 경기와
진행 중 라이브 스코어를 teamlook/data/live_matches.json 으로 저장한다.

  · 종목당 1콜(오늘 날짜 전체 조회) — 실행당 총 4콜, 하루 48콜 이하
  · 팀 `logo` · 경기 `league_logo` · `country_flag` 는 같은 응답 필드에서 그대로 꺼낸다
    (API-Sports Free 플랜 기준 종목별 일 100회 한도 → 여유 50% 이상)
  · 빈 결과·호출 실패·한도 초과 시 기존 유효 JSON을 덮어쓰지 않는다.
  · 순수 정보 데이터만 저장한다(배당·핸디·언오버·기준점 등 금지 용어 0건 자체 검사).

환경변수:
  API_SPORTS_KEY   API-Sports 키 (절대 출력·파일·로그에 남기지 않는다)

사용법:
  python3 teamlook/scripts/teamlook_sync.py
  python3 teamlook/scripts/teamlook_sync.py --cache-dir work/apiprobe   # 저장된 응답으로 오프라인 생성(QA용)
  python3 teamlook/scripts/teamlook_sync.py --relocalize                 # 기존 JSON을 사전으로 한글 변환(API 호출 0)
"""
import argparse
import html
import json
import os
import re
import unicodedata
import sys
import tempfile
import time
import urllib.error
import urllib.request
import urllib.parse
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
SCHEMA = 'teamlook-live-matches-v1'
SOURCE = 'api-sports'

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # .../teamlook
DEFAULT_OUT = os.path.join(BASE_DIR, 'data', 'live_matches.json')

SPORTS = ['football', 'basketball', 'volleyball', 'baseball']
SPORT_CODE = {'football': 'fbl', 'basketball': 'bkb', 'volleyball': 'vbl', 'baseball': 'bsb'}

# v3.1.3 — 로고 여백 보정 자산 매핑 (scripts/logo_overrides.json · logo_trim.py 가 생성)
LOGO_OVERRIDES_PATH = os.path.join(BASE_DIR, 'scripts', 'logo_overrides.json')
LOGO_OVERRIDES_BY_URL = {}
LOGO_OVERRIDES_BY_TEAM = {}

# 국가/지역 표시 이름 (영문 원문은 country_raw 로 보관)
COUNTRY_KO = {
    'USA': '미국', 'United States': '미국', 'South Korea': '대한민국', 'United-Kingdom': '영국',
    'Puerto-Rico': '푸에르토리코', 'Dominican-Republic': '도미니카 공화국', 'Venezuela': '베네수엘라',
    'Mexico': '멕시코', 'Colombia': '콜롬비아', 'Australia': '호주', 'England': '잉글랜드',
    'Scotland': '스코틀랜드', 'Belgium': '벨기에', 'Italy': '이탈리아', 'Spain': '스페인',
    'Germany': '독일', 'France': '프랑스', 'Portugal': '포르투갈', 'Netherlands': '네덜란드',
    'Turkey': '튀르키예', 'Greece': '그리스', 'Russia': '러시아', 'Poland': '폴란드',
    'Finland': '핀란드', 'China': '중국', 'Croatia': '크로아티아', 'Serbia': '세르비아',
    'Bosnia-and-Herzegovina': '보스니아 헤르체고비나', 'Czech-Republic': '체코', 'Slovakia': '슬로바키아',
    'Sweden': '스웨덴', 'Denmark': '덴마크', 'Austria': '오스트리아', 'Argentina': '아르헨티나',
    'Brazil': '브라질', 'Chile': '칠레', 'Cyprus': '키프로스', 'Latvia': '라트비아',
    'Lithuania': '리투아니아', 'Estonia': '에스토니아', 'Israel': '이스라엘', 'Iran': '이란',
    'Lebanon': '레바논', 'Kosovo': '코소보', 'Montenegro': '몬테네그로', 'Europe': '유럽',
    'World': '월드', 'Saudi-Arabia': '사우디아라비아', 'Saudi Arabia': '사우디아라비아',
    'Egypt': '이집트', 'Morocco': '모로코', 'Indonesia': '인도네시아', 'Japan': '일본',
    'Thailand': '태국', 'Qatar': '카타르', 'Ghana': '가나', 'Jamaica': '자메이카',
    'Senegal': '세네갈', 'Sudan': '수단', 'Syria': '시리아', 'Uganda': '우간다',
    'Rwanda': '르완다', 'Libya': '리비아', 'Mali': '말리', 'Benin': '베냉', 'Cameroon': '카메룬',
    'Congo': '콩고', "Ivory-Coast": '코트디부아르', 'Ethiopia': '에티오피아', 'Gambia': '감비아',
    'Bahrain': '바레인', 'Hong-Kong': '홍콩', 'Albania': '알바니아', 'Antigua-And-Barbuda': '앤티가 바부다',
    'Trinidad-And-Tobago': '트리니다드 토바고', 'Northern-Ireland': '북아일랜드',
    # v3.2.5 — API 가 하이픈으로 주는 표기·오늘 새로 나온 국가
    'South-Korea': '대한민국', 'Bangladesh': '방글라데시', 'South-Africa': '남아프리카공화국',
    'New-Zealand': '뉴질랜드', 'Costa-Rica': '코스타리카', 'El-Salvador': '엘살바도르',
    'Guatemala': '과테말라', 'Honduras': '온두라스', 'Panama': '파나마', 'Peru': '페루',
    'Paraguay': '파라과이', 'Uruguay': '우루과이', 'Ecuador': '에콰도르', 'Bolivia': '볼리비아',
    'Iceland': '아이슬란드', 'Norway': '노르웨이', 'Switzerland': '스위스', 'Hungary': '헝가리',
    'Romania': '루마니아', 'Bulgaria': '불가리아', 'Slovenia': '슬로베니아', 'Georgia': '조지아',
    'Kazakhstan': '카자흐스탄', 'India': '인도', 'Malaysia': '말레이시아', 'Singapore': '싱가포르',
    'Philippines': '필리핀', 'Vietnam': '베트남', 'Uzbekistan': '우즈베키스탄', 'Iraq': '이라크',
    'Jordan': '요르단', 'Kuwait': '쿠웨이트', 'Oman': '오만', "UAE": '아랍에미리트',
}


def country_ko(name):
    nm = str(name or '').strip()
    return COUNTRY_KO.get(nm, nm)


# ── v3.1.2 팀 한글명 사전 (scripts/team_ko.json · build_team_ko.py 가 생성) ──────────────
TEAM_KO = {}
TEAM_KO_VERSION = ''


def norm_team_key(s):
    s = html.unescape(str(s or ''))
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r'\s+', ' ', s).strip().lower()


# v3.2.5 — team_ko.js 의 런타임 teamKo() 와 같은 보조 정규화(구두점·약칭·W/U19 표식)를 쓴다
CLUB_NOISE = {
    'fc', 'sc', 'cf', 'afc', 'ac', 'cd', 'ca', 'bk', 'bc', 'if', 'sk', 'sv', 'ss', 'cs',
    'as', 'us', 'uc', 'rc', 'rcd', 'fk', 'nk', 'hnk', 'gnk', 'ik', 'kv', 'krc', 'rsc', 'kaa',
    'sd', 'ec', 'se', 'aa',
}
MARKER_NOISE = {'w', 'women', 'ladies', 'u16', 'u17', 'u18', 'u19', 'u20', 'u21', 'u23', 'b', 'ii', 'reserves'}
TEAM_KO_LOOSE = {}
TEAM_KO_COMPACT = {}


def loose_team_key(s):
    k = norm_team_key(s)
    k = re.sub(r"[.'\u2019`]", '', k)
    k = re.sub(r'[^a-z0-9\uac00-\ud7a3]+', ' ', k)
    return re.sub(r'\s+', ' ', k).strip()


def compact_team_key(s):
    return re.sub(r'[^a-z0-9\uac00-\ud7a3]', '', loose_team_key(s))


def load_team_ko():
    global TEAM_KO, TEAM_KO_VERSION, TEAM_KO_LOOSE, TEAM_KO_COMPACT
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'team_ko.json')
    try:
        with open(p, encoding='utf-8') as fh:
            d = json.load(fh)
        TEAM_KO = {norm_team_key(k): (str(v[0]), str(v[1] if len(v) > 1 and v[1] else v[0])) for k, v in (d.get('teams') or {}).items()}
        TEAM_KO_LOOSE = {}
        TEAM_KO_COMPACT = {}
        for k2 in TEAM_KO:
            lk = loose_team_key(k2)
            if lk and lk not in TEAM_KO_LOOSE:
                TEAM_KO_LOOSE[lk] = k2
            ck = compact_team_key(k2)
            if ck and ck not in TEAM_KO_COMPACT:
                TEAM_KO_COMPACT[ck] = k2
        TEAM_KO_VERSION = str(d.get('version') or '')
        log(f'[teamlook-sync] team_ko.json loaded: {len(TEAM_KO)} teams (v{TEAM_KO_VERSION})')
    except Exception as e:  # noqa: BLE001
        TEAM_KO = {}
        TEAM_KO_LOOSE = {}
        TEAM_KO_COMPACT = {}
        TEAM_KO_VERSION = ''
        log(f'[teamlook-sync] team_ko.json load failed: {e}')


def has_hangul_str(s):
    return any('\uac00' <= ch <= '\ud7a3' for ch in str(s or ''))


def _team_ko_exact(raw):
    v = TEAM_KO.get(norm_team_key(raw))
    if v:
        return v
    lk = loose_team_key(raw)
    if lk and lk in TEAM_KO_LOOSE:
        return TEAM_KO[TEAM_KO_LOOSE[lk]]
    ck = compact_team_key(raw)
    if ck and ck in TEAM_KO_COMPACT:
        return TEAM_KO[TEAM_KO_COMPACT[ck]]
    if lk:
        uni = re.sub(r'\buniv\b', 'university', lk)
        if uni != lk and uni in TEAM_KO_LOOSE:
            return TEAM_KO[TEAM_KO_LOOSE[uni]]
    return None


def team_ko_lookup(raw_name):
    """영문 원문 → (정식 한글명, 짧은 표기). 사전에 없거나 이미 한글이면 None."""
    if has_hangul_str(raw_name):
        return None
    v = _team_ko_exact(raw_name)
    if v:
        return v
    toks = [t for t in loose_team_key(raw_name).split(' ') if t]
    if not toks:
        return None
    trimmed = [t for i, t in enumerate(toks)
               if not (t in CLUB_NOISE and (i == 0 or i == len(toks) - 1))
               and not (t in MARKER_NOISE and i == len(toks) - 1)]
    if trimmed and len(trimmed) < len(toks):
        v = _team_ko_exact(' '.join(trimmed))
    if not v and len(trimmed) >= 2:
        # "LG Sakers" ↔ "창원 LG 세이커스" 처럼 도시 접두가 붙은 키의 꼬리와 일치(2단어 이상·유일할 때만)
        tail = ' ' + ' '.join(trimmed)
        hits = [k for k in TEAM_KO_LOOSE if len(k) > len(tail) and k.endswith(tail)]
        if len(hits) == 1:
            v = TEAM_KO[TEAM_KO_LOOSE[hits[0]]]
    return v

# 금지 용어 — 저장 전 자체 검사 (Google Play 심사 안전: 배당·토토·핸디·언오버·프로토·기준점)
BANNED_RE = re.compile(r'프로토|토토|배트맨|베트맨|배당|핸디|언오버|기준점|유료픽|리딩방|쪽지|귓말')

# ── 리그 메타: (API 리그 id) → (앱 리그 id 또는 None, 표시 이름, 주요 리그 여부) ─────────
LEAGUES = {
    'football': {
        39: ('epl', 'EPL', True),
        140: ('laliga', '라리가', True),
        78: ('bundesliga', '분데스리가', True),
        135: ('seriea', '세리에A', True),
        61: ('ligue1', '리그1', True),
        292: ('kleague1', 'K리그1', True),
        293: ('kleague2', 'K리그2', True),
        2: (None, 'UEFA 챔피언스리그', True),
        3: (None, 'UEFA 유로파리그', True),
        88: (None, '네덜란드 에레디비시', True),
        94: (None, '포르투갈 프리메이라', True),
        144: (None, '벨기에 주필러', True),
        203: (None, '튀르키예 쉬페르', True),
        71: (None, '브라질 세리에 A', True),
        253: (None, 'MLS', True),
        262: (None, '멕시코 리가 MX', True),
        98: (None, '일본 J1리그', True),
        307: (None, '사우디 프로리그', True),
        17: (None, 'AFC 챔피언스리그', True),
        188: (None, '호주 A-리그', True),
        136: (None, '이탈리아 세리에 B', False),
        274: (None, '인도네시아 리가 1', False),
        233: (None, '이집트 프리미어', False),
        200: (None, '모로코 보톨라 프로', False),
        190: (None, '호주 A-리그 여자', False),
        298: (None, '태국 FA컵', False),
        1048: (None, '앤티가 프리미어', False),
        322: (None, '자메이카 프리미어', False),
        1252: (None, '홍콩 U22 리그', False),
        591: (None, '트리니다드 리그', False),
        570: (None, '가나 프리미어리그', False),
        415: (None, '베냉 내셔널', False),
        731: (None, '스코틀랜드 로우랜드', False),
        308: (None, '사우디 1부 리그', False),
        1196: (None, '가나 1부 리그', False),
        425: (None, '시리아 프리미어', False),
        403: (None, '세네갈 리그 1', False),
        677: (None, '카타르 QSL컵', False),
        # v3.2.5 — 오늘(12-29) 새로 나온 리그
        667: (None, '클럽 친선경기', False),
        811: (None, '방글라데시 페더레이션컵', False),
        290: (None, '이란 프로리그', False),
        309: (None, '사우디 2부 리그', False),
        496: (None, '이스라엘 리가 알레프', False),
        363: (None, '에티오피아 프리미어리그', False),
    },
    'basketball': {
        12: ('nba', 'NBA', True),
        91: ('kbl', 'KBL', True),
        92: ('wkbl', 'WKBL', True),
        117: (None, '스페인 ACB', True),
        52: (None, '이탈리아 레가 A', True),
        40: (None, '독일 BBL', True),
        2: (None, '프랑스 LNB', True),
        31: (None, '중국 CBA', True),
        104: (None, '튀르키예 BSL', True),
        45: (None, '그리스 바스켓 리그', True),
        198: (None, 'ABA 리그', True),
        60: (None, '리투아니아 LKL', False),
        20: (None, 'NBA G리그', False),
        116: (None, '미국 NCAA', False),
        8: (None, '프랑스 프로 B', False),
        42: (None, '독일 프로 A', False),
        95: (None, '스페인 FEB', False),
        # v3.2.5 — 오늘(12-29) 새로 나온 리그
        18: (None, '아르헨티나 리가 A', False),
        423: (None, '미국 NCAA 여자부', False),
        26: (None, '브라질 NBB', False),
        125: (None, '중국 WCBA', False),
    },
    'volleyball': {
        97: (None, '이탈리아 수페르레가', True),
        113: (None, '폴란드 플러스리가', True),
        89: (None, '이탈리아 여자 A1', True),
        66: (None, '독일 분데스리가', True),
        67: (None, '독일 여자 리그', False),
        88: (None, '이탈리아 세리에 A2', False),
        90: (None, '이탈리아 여자 A2', False),
        133: (None, '러시아 여자 리그', False),
        173: (None, '튀르키예 1부 리그', False),
        57: (None, '핀란드 메스타루스리가', False),
        # v3.2.5 — 오늘(12-29) 새로 나온 리그
        38: (None, '체코 엑스트랄리가', False),
        157: (None, '스페인 슈퍼컵', False),
        151: (None, 'V리그 남자부', True),
        152: (None, 'V리그 여자부', True),
    },
    'baseball': {
        6: (None, '호주 야구리그', True),
        11: (None, '도미니카 리그', True),
        22: (None, '멕시코 퍼시픽 리그', True),
        25: (None, '푸에르토리코 리그', True),
        31: (None, '베네수엘라 리그', True),
        49: (None, '콜롬비아 프로야구', False),
    },
}

# 종목별 선택 상한 (홈 피드 성능·가독성)
CAP = {'live': 8, 'upcoming': 10, 'finished': 5}

OK_FINISHED = {'FT', 'AET', 'PEN', 'AOT', 'AW'}
EXCLUDED = {'PST', 'CANC', 'ABD', 'AWD', 'WO', 'POST', 'INTR'}


def log(msg):
    print(msg, flush=True)


# ── 팀 이름 정리 ──────────────────────────────────────────────────────────────
def has_hangul(s):
    return any('\uac00' <= ch <= '\ud7a3' for ch in s)


def team_short(name):
    name = re.sub(r'\s+', ' ', str(name or '').strip())
    if not name:
        return ''
    if has_hangul(name):
        return name if len(name) <= 6 else name[:6]
    toks = [t for t in name.split(' ') if t]
    if len(toks) == 1:
        best = toks[0]
    else:
        # 가장 긴 단어를 줄임말로 (La Horquetta Rangers → Horquetta, Gigantes de Carolina → Gigantes)
        best = max(toks, key=lambda t: (len(t), -toks.index(t)))
    # 'Uralochka-NTMK' · 'Carnbee/Mt.' 처럼 붙은 이름은 앞부분만 쓴다
    if len(best) > 10 and re.search(r'[-/]', best):
        best = re.split(r'[-/]', best)[0]
    return best[:10]


def team_badge(short):
    s = str(short or '')
    if not s:
        return '?'
    if has_hangul(s):
        return s[:2]
    letters = re.sub(r'[^A-Za-z0-9]', '', s).upper()
    return (letters or '?')[:3]


def clean_logo_url(u):
    """API-Sports 응답에 원래 들어 있는 공개 로고·국기 URL만 통과시킨다(추가 호출 0)."""
    s = str(u or '').strip()
    if s.startswith('https://media.api-sports.io/') and len(s) <= 300 and ' ' not in s:
        return s
    return ''


def load_logo_overrides():
    """v3.1.3 — 로고 여백 보정 매핑(URL → 자산 경로, sport_id → 자산 경로)을 읽는다."""
    global LOGO_OVERRIDES_BY_URL, LOGO_OVERRIDES_BY_TEAM
    LOGO_OVERRIDES_BY_URL = {}
    LOGO_OVERRIDES_BY_TEAM = {}
    try:
        with open(LOGO_OVERRIDES_PATH, encoding='utf-8') as fh:
            doc = json.load(fh)
    except Exception as exc:  # noqa: BLE001
        log(f'[teamlook-sync] logo_overrides.json unavailable ({exc}) — 원본 logo URL 사용')
        return 0
    table = doc.get('map') if isinstance(doc, dict) else None
    if not isinstance(table, dict):
        return 0
    for url, entry in table.items():
        if not isinstance(entry, dict):
            continue
        asset = str(entry.get('asset') or '').strip()
        if not asset.startswith('assets/logos/'):
            continue
        key = str(entry.get('key') or '').strip()
        if key:
            LOGO_OVERRIDES_BY_TEAM[key] = asset
        if url:
            LOGO_OVERRIDES_BY_URL[url] = asset
    return len(LOGO_OVERRIDES_BY_URL)


def logo_override_asset(sport, api_team_id, url):
    """여백 보정 자산이 있으면 그 경로(assets/logos/*.png)를 우선 돌려준다."""
    if url and url in LOGO_OVERRIDES_BY_URL:
        return LOGO_OVERRIDES_BY_URL[url]
    tid = str(api_team_id if api_team_id is not None else '').strip()
    if tid:
        key = f"{SPORT_CODE.get(sport, sport)}_{tid}"
        if key in LOGO_OVERRIDES_BY_TEAM:
            return LOGO_OVERRIDES_BY_TEAM[key]
    return ''


def team_logo(sport, team):
    """v3.1.3 — 보정 자산 경로 우선, 없으면 API-Sports 원본 CDN URL."""
    raw = clean_logo_url(team.get('logo'))
    if not raw:
        return ''
    return logo_override_asset(sport, team.get('id'), raw) or raw


def team_obj(sport, t):
    tid = f"api-{SPORT_CODE[sport]}-t{t.get('id')}"
    raw_name = re.sub(r'\s+', ' ', str(t.get('name') or '').strip())
    raw_short = team_short(raw_name)
    ko = team_ko_lookup(raw_name)
    if ko:
        name, short = ko
    else:
        name, short = raw_name, raw_short
    obj = {
        'id': tid,
        'name': name,
        'short': short or name,
        'badge': team_badge(short or name),
        'logo': team_logo(sport, t),
        'name_raw': raw_name,
    }
    if ko and raw_short and raw_short != raw_name:
        obj['short_raw'] = raw_short
    return obj


# ── 공통 ──────────────────────────────────────────────────────────────────────
def league_info(sport, api_league):
    lid = api_league.get('id')
    meta = LEAGUES.get(sport, {}).get(lid)
    if meta:
        app_id, ko, major = meta
    else:
        app_id, ko, major = None, str(api_league.get('name') or ''), False
    league_id = app_id or f"api-{SPORT_CODE[sport]}-l{lid}"
    return league_id, ko, major


def league_logo_of(api_league):
    return clean_logo_url((api_league or {}).get('logo'))


def country_flag_of(obj, api_league=None):
    flag = ''
    if isinstance(obj, dict):
        flag = clean_logo_url(obj.get('flag'))
    if not flag and isinstance(api_league, dict):
        flag = clean_logo_url(api_league.get('flag'))
    return flag


def to_int(v):
    try:
        if v is None or v == '':
            return None
        return int(v)
    except (TypeError, ValueError):
        return None


def norm_round(raw):
    s = str(raw or '').strip()
    if not s:
        return ''
    if s == 'Regular Season':
        return ''
    m = re.match(r'Regular Season - (\d+)', s)
    if m:
        return f"{m.group(1)}라운드"
    if s == 'Round of 16':
        return '16강'
    if s in ('Quarter-finals', 'Quarterfinals'):
        return '8강'
    if s in ('Semi-finals', 'Semifinals'):
        return '4강'
    if s == 'Final':
        return '결승'
    m = re.match(r'Group Stage - (\d+)', s)
    if m:
        return f'조별리그 {m.group(1)}차전'
    # v3.2.5 — 영문 라운드 표기 한글화
    if s in ('Group Stage', 'Group stage'):
        return '조별리그'
    if s in ('Club Friendlies', 'Friendlies'):
        return '클럽 친선경기'
    m = re.match(r'Round of (\d+)', s)
    if m:
        return f'{m.group(1)}강'
    m = re.match(r'^(North|South|East|West)\s*-\s*(\d+)$', s)
    if m:
        region = {'North': '북부', 'South': '남부', 'East': '동부', 'West': '서부'}[m.group(1)]
        return f'{region} {m.group(2)}라운드'
    m = re.match(r'League Phase\s*-\s*(\d+)', s)
    if m:
        return f'리그 페이즈 {m.group(1)}차전'
    return s


# ── 종목별 정규화 ─────────────────────────────────────────────────────────────
def norm_football(x, date_kst):
    fx = x.get('fixture') or {}
    lg = x.get('league') or {}
    teams = x.get('teams') or {}
    st = fx.get('status') or {}
    short = st.get('short') or ''
    if short in EXCLUDED:
        return None
    if short in OK_FINISHED:
        status = 'finished'
    elif short in ('NS', 'TBD'):
        status = 'upcoming'
    else:
        status = 'live'
    goals = x.get('goals') or {}
    sc = x.get('score') or {}
    home = team_obj('football', teams.get('home') or {})
    away = team_obj('football', teams.get('away') or {})
    if not home['name'] or not away['name']:
        return None
    league_id, league_ko, major = league_info('football', lg)
    elapsed = to_int(st.get('elapsed'))
    score = None
    if status != 'upcoming':
        h, a = to_int(goals.get('home')), to_int(goals.get('away'))
        if h is None or a is None:
            ft = sc.get('fulltime') or {}
            h, a = to_int(ft.get('home')), to_int(ft.get('away'))
        if h is None or a is None:
            return None
        score = {'home': h, 'away': a}

    clock = ''
    clock_sec = 0
    if status == 'live':
        if elapsed is not None:
            clock = f"{elapsed}'"
            clock_sec = elapsed * 60
        elif short == 'HT':
            clock = '전반 종료'
            clock_sec = 45 * 60
        elif short in ('ET', 'BT', 'P'):
            clock = '연장'
            clock_sec = 90 * 60
        else:
            clock = 'LIVE'
            clock_sec = 0

    # 구간 점수 — 전반/후반 (halftime·fulltime 스코어에서 계산)
    periods = None
    ht = sc.get('halftime') or {}
    ft = sc.get('fulltime') or {}
    ht_h, ht_a = to_int(ht.get('home')), to_int(ht.get('away'))
    if status == 'finished' and score and ht_h is not None and ht_a is not None and short in ('FT',):
        periods = {'labels': ['전반', '후반'], 'home': [ht_h, score['home'] - ht_h], 'away': [ht_a, score['away'] - ht_a], 'cur': -1}
    elif status == 'live' and score and ht_h is not None and ht_a is not None and short not in ('1H', 'HT'):
        periods = {'labels': ['전반', '후반'], 'home': [ht_h, score['home'] - ht_h], 'away': [ht_a, score['away'] - ht_a], 'cur': 1}
    elif status == 'finished' and score and short == 'FT':
        periods = {'labels': ['전반', '후반'], 'home': [None, score['home']], 'away': [None, score['away']], 'cur': -1}

    venue = ((fx.get('venue') or {}).get('name') or '').strip()
    return {
        'id': f"api-fbl-{fx.get('id')}",
        'sport': 'football',
        'api_id': fx.get('id'),
        'league_id': league_id,
        'league': league_ko,
        'league_raw': lg.get('name') or '',
        'league_logo': league_logo_of(lg),
        'country_flag': country_flag_of(lg),
        'country': country_ko(lg.get('country')),
        'country_raw': lg.get('country') or '',
        'round': norm_round(lg.get('round')),
        'venue': venue,
        'status': status,
        'status_short': short,
        'status_long': st.get('long') or '',
        'kickoff': fx.get('date') or '',
        'home': home,
        'away': away,
        'score': score,
        'elapsed': elapsed,
        'clock': clock,
        'clock_sec': clock_sec,
        'periods': periods,
        'major': major,
    }


def norm_basketball(x, date_kst):
    st = x.get('status') or {}
    short = st.get('short') or ''
    if short in EXCLUDED:
        return None
    if short in OK_FINISHED:
        status = 'finished'
    elif short == 'NS':
        status = 'upcoming'
    elif short == 'INTR':
        status = 'live'
    else:
        status = 'live'
    lg = x.get('league') or {}
    teams = x.get('teams') or {}
    home = team_obj('basketball', teams.get('home') or {})
    away = team_obj('basketball', teams.get('away') or {})
    if not home['name'] or not away['name']:
        return None
    league_id, league_ko, major = league_info('basketball', lg)
    sc = x.get('scores') or {}
    hs = sc.get('home') or {}
    as_ = sc.get('away') or {}
    score = None
    if status != 'upcoming':
        h, a = to_int(hs.get('total')), to_int(as_.get('total'))
        if h is None or a is None:
            return None
        score = {'home': h, 'away': a}

    # 쿼터 점수
    qh = [to_int(hs.get(f'quarter_{i}')) for i in range(1, 5)]
    qa = [to_int(as_.get(f'quarter_{i}')) for i in range(1, 5)]
    oth, ota = to_int(hs.get('over_time')), to_int(as_.get('over_time'))

    # v3.2.9 — 1Q~4Q / HT / OT / BT 전수 점검: BT(Break Time·쿼터 사이 휴식)를 무조건 연장으로 보던 버그 수정.
    #   · Q1~Q4 = 해당 쿼터 · OT(연장)만 연장 · HT(하프타임)는 '하프타임'
    #   · BT 는 끝난 쿼터 수(scores.quarter_N)로 다음 쿼터를 판단하고, 4쿼터까지 값이 차 있고 동점일 때만 연장 전 휴식으로 본다.
    qnow = None
    if short and short[0] == 'Q' and short[1:].isdigit():
        qnow = int(short[1:])
    elif short == 'OT':
        qnow = 5
    elif short == 'HT':
        qnow = 2
    elif short == 'BT':
        done_q = sum(1 for i in range(4) if qh[i] is not None)
        if done_q < 4:
            qnow = done_q + 1
        else:
            sh = sum(qh[i] or 0 for i in range(4))
            sa = sum(qa[i] or 0 for i in range(4))
            tied = bool(score) and score['home'] == score['away']
            qnow = 5 if (tied and score['home'] == sh and score['away'] == sa and oth is None and ota is None) else 4

    def _timer_sec():
        timer = st.get('timer')
        if timer is None:
            return None
        parts = str(timer).split(':')
        try:
            if len(parts) == 2:
                return int(parts[0]) * 60 + int(parts[1])
            return int(float(parts[0])) * 60
        except (ValueError, TypeError):
            return None

    clock = ''
    clock_sec = 0
    if status == 'live':
        tsec = _timer_sec()
        if short == 'HT':
            clock = '하프타임'
            clock_sec = 2 * 720
        elif qnow and qnow <= 4:
            if tsec is None:
                tsec = 720  # 휴식(BT)·타이머 미제공 → 쿼터 시작(12:00)으로 표기
            remain = tsec if 0 <= tsec <= 720 else 720
            clock_sec = (qnow - 1) * 720 + (720 - remain)
            clock = f"{qnow}Q {tsec // 60:02d}:{tsec % 60:02d}"
        elif qnow == 5:
            if tsec is not None and 0 <= tsec <= 720:
                clock_sec = 4 * 720 + (720 - tsec)
                clock = f"연장 {tsec // 60:02d}:{tsec % 60:02d}"
            else:
                clock_sec = 4 * 720
                clock = '연장'
        else:
            clock = 'LIVE'
            clock_sec = 0
    elif status == 'finished' and short in ('AOT',):
        clock = '연장 종료'

    periods = None
    if score:
        labels = ['1Q', '2Q', '3Q', '4Q']
        hh, aa = [], []
        cur = -1
        if status == 'finished':
            for i in range(4):
                hh.append(qh[i] if qh[i] is not None else 0)
                aa.append(qa[i] if qa[i] is not None else 0)
            if oth is not None or ota is not None:
                labels.append('OT')
                hh.append(oth or 0)
                aa.append(ota or 0)
        else:
            curq = qnow or 1
            done = 0
            for i in range(1, 5):
                if i < curq:
                    hh.append(qh[i - 1] if qh[i - 1] is not None else 0)
                    aa.append(qa[i - 1] if qa[i - 1] is not None else 0)
                    done += 1
                elif i == curq:
                    ph = sum((qh[k] or 0) for k in range(i - 1))
                    pa = sum((qa[k] or 0) for k in range(i - 1))
                    hh.append(max(0, score['home'] - ph))
                    aa.append(max(0, score['away'] - pa))
                    cur = i - 1
                else:
                    hh.append(None)
                    aa.append(None)
            if curq >= 5:
                labels.append('OT')
                ph = sum((qh[k] or 0) for k in range(4))
                pa = sum((qa[k] or 0) for k in range(4))
                hh.append(max(0, score['home'] - ph))
                aa.append(max(0, score['away'] - pa))
                cur = 4
        if any(v is not None for v in hh):
            periods = {'labels': labels, 'home': hh, 'away': aa, 'cur': cur}

    return {
        'id': f"api-bkb-{x.get('id')}",
        'sport': 'basketball',
        'api_id': x.get('id'),
        'league_id': league_id,
        'league': league_ko,
        'league_raw': lg.get('name') or '',
        'league_logo': league_logo_of(lg),
        'country_flag': country_flag_of(x.get('country'), lg),
        'country': country_ko((x.get('country') or {}).get('name')),
        'country_raw': (x.get('country') or {}).get('name') or '',
        'round': '',
        'venue': (x.get('venue') or '').strip() if isinstance(x.get('venue'), str) else '',
        'status': status,
        'status_short': short,
        'status_long': st.get('long') or '',
        'kickoff': x.get('date') or '',
        'home': home,
        'away': away,
        'score': score,
        'elapsed': None,
        'clock': clock,
        'clock_sec': clock_sec,
        'periods': periods,
        'major': major,
    }


def norm_volleyball(x, date_kst):
    st = x.get('status') or {}
    short = st.get('short') or ''
    if short in EXCLUDED:
        return None
    if short in OK_FINISHED:
        status = 'finished'
    elif short == 'NS':
        status = 'upcoming'
    elif short == 'INTR':
        status = 'live'
    else:
        status = 'live'
    lg = x.get('league') or {}
    teams = x.get('teams') or {}
    home = team_obj('volleyball', teams.get('home') or {})
    away = team_obj('volleyball', teams.get('away') or {})
    if not home['name'] or not away['name']:
        return None
    league_id, league_ko, major = league_info('volleyball', lg)
    sc = x.get('scores') or {}
    score = None
    if status != 'upcoming':
        h, a = to_int(sc.get('home')), to_int(sc.get('away'))
        if h is None or a is None:
            return None
        score = {'home': h, 'away': a}
    per = x.get('periods') or {}
    keys = ['first', 'second', 'third', 'fourth', 'fifth']
    ph = [to_int((per.get(k) or {}).get('home')) for k in keys]
    pa = [to_int((per.get(k) or {}).get('away')) for k in keys]

    clock = ''
    set_no = 0
    cur_h = cur_a = None
    if status != 'upcoming':
        set_no = (score['home'] + score['away'] + 1) if status == 'live' else None
        if status == 'live' and set_no and set_no <= 5:
            cur_h, cur_a = ph[set_no - 1], pa[set_no - 1]
            if cur_h is None or cur_a is None:
                cur_h, cur_a = 0, 0
            clock = f"{set_no}세트 {cur_h}:{cur_a}"
        elif status == 'live':
            set_no = 5
            cur_h, cur_a = 0, 0
            clock = '5세트'
    periods = None
    if score:
        labels = ['1S', '2S', '3S', '4S', '5S']
        hh, aa = [], []
        cur = -1
        last = 0
        for i in range(5):
            if ph[i] is not None and pa[i] is not None:
                if status == 'live' and set_no and i + 1 == set_no:
                    break  # 진행 중인 세트는 cur 칸에서 한 번만 표시
                hh.append(ph[i]); aa.append(pa[i]); last = i + 1
            else:
                break
        if status == 'live' and set_no and set_no <= 5:
            while len(hh) < set_no - 1:
                hh.append(None); aa.append(None)
            hh.append(cur_h); aa.append(cur_a)
            cur = set_no - 1
            while len(hh) < 5:
                hh.append(None); aa.append(None)
        else:
            while len(hh) < 5:
                hh.append(None); aa.append(None)
        if any(v is not None for v in hh):
            periods = {'labels': labels, 'home': hh, 'away': aa, 'cur': cur}
    return {
        'id': f"api-vbl-{x.get('id')}",
        'sport': 'volleyball',
        'api_id': x.get('id'),
        'league_id': league_id,
        'league': league_ko,
        'league_raw': lg.get('name') or '',
        'league_logo': league_logo_of(lg),
        'country_flag': country_flag_of(x.get('country'), lg),
        'country': country_ko((x.get('country') or {}).get('name')),
        'country_raw': (x.get('country') or {}).get('name') or '',
        'round': '',
        'venue': '',
        'status': status,
        'status_short': short,
        'status_long': st.get('long') or '',
        'kickoff': x.get('date') or '',
        'home': home,
        'away': away,
        'score': score,
        'elapsed': None,
        'clock': clock,
        'clock_sec': 0,
        'clock_anchor_set': {'setNo': set_no or 1, 'home': cur_h or 0, 'away': cur_a or 0} if status == 'live' else None,
        'periods': periods,
        'major': major,
    }


def norm_baseball(x, date_kst):
    st = x.get('status') or {}
    short = st.get('short') or ''
    if short in EXCLUDED:
        return None
    if short in OK_FINISHED:
        status = 'finished'
    elif short == 'NS':
        status = 'upcoming'
    elif short == 'INTR':
        status = 'live'
    else:
        status = 'live'
    lg = x.get('league') or {}
    teams = x.get('teams') or {}
    home = team_obj('baseball', teams.get('home') or {})
    away = team_obj('baseball', teams.get('away') or {})
    if not home['name'] or not away['name']:
        return None
    league_id, league_ko, major = league_info('baseball', lg)
    sc = x.get('scores') or {}
    hs = sc.get('home') or {}
    as_ = sc.get('away') or {}
    score = None
    if status != 'upcoming':
        h, a = to_int(hs.get('total')), to_int(as_.get('total'))
        if h is None or a is None:
            return None
        score = {'home': h, 'away': a}

    inning_now = None
    m = re.match(r'IN(\d+)', short)
    if m:
        inning_now = int(m.group(1))
    clock = ''
    if status == 'live':
        if short == 'INTR':
            clock = '일시 중단'
        elif inning_now:
            clock = f"{inning_now}회"
        else:
            clock = 'LIVE'

    periods = None
    stats = None
    if score:
        h_inn = (hs.get('innings') or {})
        a_inn = (as_.get('innings') or {})
        max_inn = 9
        for k in list(h_inn.keys()) + list(a_inn.keys()):
            if str(k).isdigit():
                max_inn = max(max_inn, int(k))
        if inning_now:
            max_inn = max(max_inn, inning_now)
        labels = [str(i) for i in range(1, max_inn + 1)]
        hh, aa = [], []
        for i in range(1, max_inn + 1):
            vh = to_int(h_inn.get(str(i)))
            va = to_int(a_inn.get(str(i)))
            if status == 'live' and inning_now and i == inning_now:
                # 현재 이닝: API가 비워 두면 지금까지의 합에서 이전 이닝 합을 뺀 값
                ph = sum((to_int(h_inn.get(str(k))) or 0) for k in range(1, i))
                pa = sum((to_int(a_inn.get(str(k))) or 0) for k in range(1, i))
                hh.append(max(0, score['home'] - ph))
                aa.append(max(0, score['away'] - pa))
            elif status == 'finished' and i < max_inn and vh is None and va is None:
                hh.append(0); aa.append(0)
            else:
                hh.append(vh); aa.append(va)
        cur = (inning_now - 1) if (status == 'live' and inning_now) else -1
        hits_h, hits_a = to_int(hs.get('hits')), to_int(as_.get('hits'))
        err_h, err_a = to_int(hs.get('errors')), to_int(as_.get('errors'))
        rhe = None
        if hits_h is not None and hits_a is not None:
            rhe = {'home': [score['home'], hits_h, err_h or 0], 'away': [score['away'], hits_a, err_a or 0]}
            stats = [
                {'name': '안타', 'home': hits_h, 'away': hits_a},
                {'name': '실책', 'home': err_h or 0, 'away': err_a or 0},
            ]
        periods = {'labels': labels, 'home': hh, 'away': aa, 'cur': cur, 'rhe': rhe}

    return {
        'id': f"api-bsb-{x.get('id')}",
        'sport': 'baseball',
        'api_id': x.get('id'),
        'league_id': league_id,
        'league': league_ko,
        'league_raw': lg.get('name') or '',
        'league_logo': league_logo_of(lg),
        'country_flag': country_flag_of(x.get('country'), lg),
        'country': country_ko((x.get('country') or {}).get('name')),
        'country_raw': (x.get('country') or {}).get('name') or '',
        'round': '',
        'venue': (x.get('venue') or '').strip() if isinstance(x.get('venue'), str) else '',
        'status': status,
        'status_short': short,
        'status_long': st.get('long') or '',
        'kickoff': x.get('date') or '',
        'home': home,
        'away': away,
        'score': score,
        'elapsed': None,
        'clock': clock,
        'clock_sec': 0,
        'clock_anchor_inning': clock if status == 'live' else None,
        'periods': periods,
        'stats': stats,
        'major': major,
    }


NORM = {'football': norm_football, 'basketball': norm_basketball, 'volleyball': norm_volleyball, 'baseball': norm_baseball}

URLS = {
    'football': 'https://v3.football.api-sports.io/fixtures?date={date}&timezone=Asia%2FSeoul',
    'basketball': 'https://v1.basketball.api-sports.io/games?date={date}&timezone=Asia%2FSeoul',
    'volleyball': 'https://v1.volleyball.api-sports.io/games?date={date}&timezone=Asia%2FSeoul',
    'baseball': 'https://v1.baseball.api-sports.io/games?date={date}&timezone=Asia%2FSeoul',
}

# ── v3.1.6 경기 상세 수집 설정 (농구 팀 스탯 + 선수 박스스코어 + 최다 득점 MVP) ───────────────
DETAIL_SCHEMA = 'teamlook-match-detail-v1'
DETAIL_BASE = 'https://v1.basketball.api-sports.io'
DETAIL_LEAGUES = {'nba', 'kbl', 'wkbl'}   # 상세를 수집할 농구 주요 리그
DETAIL_MIN_REMAINING = 10                  # v3.2.9 — 농구 잔여 호출이 이 값 이하이면 API-Sports 상세 수집 중단 (쿼터 보호 · 무료 한도 보호)
DETAIL_MAX_GAMES_PER_RUN = 3              # 회당 상세 수집 최대 경기 수 (경기당 2콜 · 종료 경기 중 아직 상세 없는 경기만)
DETAIL_LIVE_REFRESH_SEC = 10 * 60          # 진행 중 경기 상세 재수집 최소 간격
WORKER_URL_DEFAULT = 'https://teamlook-live-sync.mememt77.workers.dev'
WORKER_UA = 'teamlook-sync/3.2.0'

# ── v3.2.0 농구 득점 기록(첫 득점·첫 3점·첫 자유투 + 득점 타임라인) ────────────────────────────
#   GitHub Actions 러너에서만 호출 · Free 100회/일 보호:
#   · 스케줄은 날짜별 캐시(오늘 3시간 간격 · 어제 1회) → KV live_matches.json 의 sportpro 에 실어 나른다
#   · 이미 firsts 가 저장된 종료 경기는 재호출 0회 · 회당 신규 incidents 최대 4경기
#   · 잔여 호출 부족/HTTP 429/403 이면 안전 중단(기존 데이터 유지)
FIRSTS_SCHEMA = 'teamlook-firsts-v1'
SPORTPRO_SCHEMA = 'teamlook-sportpro-cache-v1'
SP_BASE = 'https://v2.basketball.sportsapipro.com'
SP_LEAGUES = {'nba', 'kbl', 'wkbl'}
SP_MIN_REMAINING = 6                      # v3.2.9 — SportsAPI Pro 잔여가 이 값 이하이면 호출 중단 (스케줄 갱신·상세 수집 공통)
SP_MAX_INCIDENTS_PER_RUN = 4
SP_SCHEDULE_REFRESH_SEC = 3 * 60 * 60
SP_LIVE_INCIDENTS_REFRESH_SEC = 10 * 60
# v3.2.9 — LIVE 경기 상세(첫 기록 + 팀 스탯 + 라인업) SportsAPI Pro 수집 설정
SP_DETAIL_COOLDOWN_SEC = 10 * 60          # 진행 중 경기 상세 재수집 최소 간격 (쿨다운 · 중복 폭주 방지)
SP_STATS_REFRESH_SEC = 30 * 60            # 팀 스탯·라인업 재수집 간격 (그 사이엔 incidents 1콜만으로 득점 흐름 갱신)
SP_MAX_DETAIL_MATCHES_PER_RUN = 3         # 회당 상세 수집/갱신 최대 경기 수 (LIVE 우선)
SP_MAX_LOG = 120
SP_CLASS_POINTS = {'onePoint': 1, 'twoPoints': 2, 'threePoints': 3}

# ── v3.3.0 ─ 미래 예정 경기(D+1~D+3) 수집 설정 ─────────────────────────────────────────────
FUTURE_SCHEMA = 'teamlook-future-v1'
FUTURE_DAY_OFFSETS = (1, 2, 3)
FUTURE_REFRESH_SEC = {1: 6 * 3600, 2: 12 * 3600, 3: 24 * 3600}
FUTURE_MIN_REMAINING = 20      # 종목 잔여가 이 값보다 클 때만 추가 날짜를 부른다 (축구·배구·야구 여유 / 농구는 09:00 KST 리셋 뒤 자동)
FUTURE_MAX_CALLS_PER_RUN = 4   # 한 번의 실행에서 추가 날짜에 쓰는 최대 콜 수 (쿼터 폭주 방지)
FUTURE_CAP = 8                 # 날짜·종목당 예정 경기 상한

# ── v3.3.0 ─ 공식 /standings 순위표 ────────────────────────────────────────────────────────
#   API-Sports 무료 키는 시즌 2022~2024 만 개방한다(2026 실측: 'Free plans do not have access to this season').
#   그래서 각 리그의 '무료 키로 조회 가능한 최신 시즌'을 순서대로 시도해 실제 공식 순위표를 저장하고,
#   응답의 season 값을 그대로 화면에 표기한다(가짜 숫자 0건).
STANDINGS_SCHEMA = 'teamlook-standings-v1'
STANDINGS_REFRESH_SEC = 20 * 3600
STANDINGS_MIN_REMAINING = 15
STANDINGS_URLS = {
    'football': 'https://v3.football.api-sports.io/standings?league={league}&season={season}',
    'volleyball': 'https://v1.volleyball.api-sports.io/standings?league={league}&season={season}',
    'baseball': 'https://v1.baseball.api-sports.io/standings?league={league}&season={season}',
    'basketball': 'https://v1.basketball.api-sports.io/standings?league={league}&season={season}',
}
STANDING_LEAGUES = [
    {'id': 'kleague1', 'sport': 'football', 'league': 292, 'seasons': [2024]},
    {'id': 'kleague2', 'sport': 'football', 'league': 293, 'seasons': [2024]},
    {'id': 'epl', 'sport': 'football', 'league': 39, 'seasons': [2024]},
    {'id': 'laliga', 'sport': 'football', 'league': 140, 'seasons': [2024]},
    {'id': 'bundesliga', 'sport': 'football', 'league': 78, 'seasons': [2024]},
    {'id': 'seriea', 'sport': 'football', 'league': 135, 'seasons': [2024]},
    {'id': 'ligue1', 'sport': 'football', 'league': 61, 'seasons': [2024]},
    {'id': 'vleague_m', 'sport': 'volleyball', 'league': 151, 'seasons': [2024]},
    {'id': 'vleague_w', 'sport': 'volleyball', 'league': 152, 'seasons': [2024]},
    {'id': 'kbo', 'sport': 'baseball', 'league': 5, 'seasons': [2024, 2023]},
    {'id': 'mlb', 'sport': 'baseball', 'league': 1, 'seasons': [2024]},
    # 농구(4개 표)는 잔여 <= 15 면 자동 건너뛰고 09:00 KST 리셋 뒤 첫 갱신에서 채운다
    {'id': 'kbl', 'sport': 'basketball', 'league': 91, 'seasons': ['2024-2025']},
    {'id': 'wkbl', 'sport': 'basketball', 'league': 92, 'seasons': ['2024-2025']},
    {'id': 'nba', 'sport': 'basketball', 'league': 12, 'seasons': ['2024-2025']},
]

# ── v3.3.0 ─ SportsAPI Pro 축구 V2 프리뷰(예정 경기 프리뷰 10항목 · 종료 복기용) ──────────────
#   · 문서(docs.sportsapipro.com/api-reference/football-v2/match.md): /api/match/{id}/h2h · /pregame-form (경기 전 전용) ·
#     /predicted-lineups (공식 발표 전 예상 선발) · /ai-insights (종료 후 복기 전용, 경기 전에는 403) · /incidents(득점·경고·퇴장) · /lineups · /missing-players
#   · 잔여 호출 가드: SP_MIN_REMAINING(6) 이하 중단 · 회당 최대 SP_FB_MAX_CALLS_PER_RUN(2)콜 · 같은 경기 6시간 캐시
SP_FB_BASE = 'https://api.sportsapipro.com/v2/football'
PREVIEWS_SCHEMA = 'teamlook-previews-v1'
SP_FB_MAX_CALLS_PER_RUN = 2
SP_FB_REFRESH_SEC = 6 * 3600
SP_FB_MAX_MATCHES = 2


def safe_text(m):
    blob = json.dumps(m, ensure_ascii=False)
    return BANNED_RE.search(blob) is None


def select_matches(items):
    live = [m for m in items if m['status'] == 'live']
    up = [m for m in items if m['status'] == 'upcoming']
    fin = [m for m in items if m['status'] == 'finished']
    live.sort(key=lambda m: (0 if m['major'] else 1, m['kickoff']))
    up.sort(key=lambda m: (0 if m['major'] else 1, m['kickoff']))
    fin.sort(key=lambda m: (0 if m['major'] else 1, m['kickoff']), reverse=False)
    fin.sort(key=lambda m: (0 if m['major'] else 1,))
    fin_major = [m for m in fin if m['major']]
    fin_other = [m for m in fin if not m['major']]
    fin_major.sort(key=lambda m: m['kickoff'], reverse=True)
    fin_other.sort(key=lambda m: m['kickoff'], reverse=True)
    picked = live[:CAP['live']] + up[:CAP['upcoming']] + fin_major[:CAP['finished']]
    if len(picked) < CAP['live'] + CAP['upcoming'] + CAP['finished']:
        picked += fin_other[:CAP['finished'] - min(len(fin_major), CAP['finished'])]
    return picked[: CAP['live'] + CAP['upcoming'] + CAP['finished']]


def fetch_sport(sport, date_kst, key, cache_dir):
    if cache_dir:
        p = os.path.join(cache_dir, f'{sport}.json')
        if not os.path.exists(p):
            return None, None, f'cache missing: {p}'
        with open(p, encoding='utf-8') as fh:
            data = json.load(fh)
        rem = None
        hp = os.path.join(cache_dir, f'{sport}.hdr')
        if os.path.exists(hp):
            with open(hp, encoding='utf-8', errors='ignore') as fh:
                mm = re.search(r'x-ratelimit-requests-remaining:\s*(\d+)', fh.read(), re.I)
                if mm:
                    rem = int(mm.group(1))
        return data, rem, None

    url = URLS[sport].format(date=date_kst)
    req = urllib.request.Request(url, headers={'x-apisports-key': key, 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=25) as res:
            rem = res.headers.get('x-ratelimit-requests-remaining')
            body = res.read().decode('utf-8')
            data = json.loads(body)
            return data, (int(rem) if rem and str(rem).isdigit() else None), None
    except urllib.error.HTTPError as e:
        return None, None, f'http {e.code}'
    except Exception as e:  # noqa: BLE001
        return None, None, f'{type(e).__name__}: {e}'


def load_previous(path):
    try:
        with open(path, encoding='utf-8') as fh:
            d = json.load(fh)
        if isinstance(d, dict) and d.get('source') == SOURCE and isinstance(d.get('matches'), list):
            return d
    except Exception:  # noqa: BLE001
        pass
    return None


# v3.2.5 — 리그 원문(영문) → 한글 표기(리그 id 가 없거나 새 id 일 때의 안전망)
LEAGUE_RAW_KO = {
    'friendlies clubs': '클럽 친선경기',
    'federation cup': '방글라데시 페더레이션컵',
    'persian gulf pro league': '이란 프로리그',
    'division 2': '사우디 2부 리그',
    'liga alef': '이스라엘 리가 알레프',
    'liga a': '아르헨티나 리가 A',
    'ncaa women': '미국 NCAA 여자부',
    'extraliga': '체코 엑스트랄리가',
    'super cup': '스페인 슈퍼컵',
    'volleyball league': 'V리그 남자부',
    'volleyball league women': 'V리그 여자부',
}


def league_ko_for(sport, league_id, raw_league):
    m = re.match(r'^api-[a-z]+-l(\d+)$', str(league_id or ''))
    if m:
        meta = LEAGUES.get(sport, {}).get(int(m.group(1)))
        if meta:
            return meta[1]
    return LEAGUE_RAW_KO.get(str(raw_league or '').strip().lower(), '')


def relocalize_existing(path):
    """기존 live_matches.json 의 팀·리그·국가·라운드 표기를 사전으로 한글 변환한다(API 호출 0)."""
    with open(path, encoding='utf-8') as fh:
        payload = json.load(fh)
    total = converted = changed = 0
    logos = 0
    remain = []
    for m in payload.get('matches') or []:
        sport = m.get('sport') or ''
        # v3.2.5 — 리그명·국가명·라운드도 한글로 재적용
        c_ko = country_ko(m.get('country_raw') or m.get('country'))
        if c_ko and m.get('country') != c_ko:
            m['country'] = c_ko
            changed += 1
        lg_ko = league_ko_for(sport, m.get('league_id'), m.get('league_raw') or m.get('league'))
        if lg_ko and m.get('league') != lg_ko:
            m['league'] = lg_ko
            changed += 1
        r_ko = norm_round(m.get('round'))
        if r_ko and m.get('round') != r_ko:
            m['round'] = r_ko
            changed += 1
        for side in ('home', 'away'):
            t = m.get(side) or {}
            total += 1
            raw = str(t.get('name_raw') or t.get('name') or '').strip()
            ko = team_ko_lookup(raw)
            if ko:
                converted += 1
                want = {'name': ko[0], 'short': ko[1], 'badge': team_badge(ko[1] or ko[0]), 'name_raw': raw}
                for k, v in want.items():
                    if t.get(k) != v:
                        t[k] = v
                        changed += 1
            else:
                if not t.get('name_raw') and raw:
                    t['name_raw'] = raw
                    changed += 1
                remain.append(raw)
            # v3.1.3 — API-Sports CDN 로고 URL 을 여백 보정 자산 경로로 바꾼다(이미 자산이면 그대로)
            cur_logo = str(t.get('logo') or '')
            if not cur_logo.startswith('assets/logos/'):
                tid = str(t.get('id') or '')
                api_id = tid.split('-t')[-1] if '-t' in tid else ''
                asset = logo_override_asset(sport, api_id, cur_logo)
                if asset and cur_logo != asset:
                    t['logo'] = asset
                    changed += 1
                    logos += 1
    payload['team_ko_version'] = TEAM_KO_VERSION
    out_dir = os.path.dirname(os.path.abspath(path))
    fd, tmp = tempfile.mkstemp(prefix='.live_matches_', suffix='.json', dir=out_dir)
    with os.fdopen(fd, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(payload, ensure_ascii=False, separators=(',', ':')))
    os.replace(tmp, path)
    try:
        os.chmod(path, 0o644)
    except OSError:
        pass
    log(f'[teamlook-sync] relocalize {path} · teams={total} koreanized={converted} ({round(converted * 100 / max(total, 1), 1)}%) · logo_assets={logos} · fields_changed={changed} · remain_raw={len(remain)}')
    if remain:
        log('[teamlook-sync] remain raw: ' + ', '.join(sorted(set(remain))[:40]))
    return 0


# ── v3.1.6 경기 상세 (농구 팀 스탯 · 선수 박스스코어 · 최다 득점 MVP) ────────────────────────

def worker_get_json(url, timeout=20):
    """Cloudflare Worker 공개 GET (API-Sports 호출 아님 · 쿼터 소모 0). 실패 시 None."""
    try:
        req = urllib.request.Request(url, headers={'Accept': 'application/json', 'User-Agent': WORKER_UA})
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return json.loads(res.read().decode('utf-8'))
    except Exception as e:  # noqa: BLE001
        log(f'[teamlook-sync] worker GET failed {url}: {type(e).__name__}: {str(e)[:80]}')
        return None


def fetch_detail_index(worker_url):
    if not worker_url:
        return {}
    doc = worker_get_json(f'{worker_url.rstrip("/")}/detail_index.json')
    ids = doc.get('ids') if isinstance(doc, dict) else None
    return ids if isinstance(ids, dict) else {}


def load_prev_payload(out_path, worker_url, cache_dir):
    """직전 스냅샷 — Worker KV(최신) 우선, 실패 시 로컬 파일(GitHub 체크아웃)."""
    if not cache_dir and worker_url:
        doc = worker_get_json(f'{worker_url.rstrip("/")}/live_matches.json')
        if isinstance(doc, dict) and doc.get('source') == SOURCE and isinstance(doc.get('matches'), list):
            return doc
    return load_previous(out_path)


def iso_epoch(iso_str):
    try:
        return datetime.fromisoformat(str(iso_str)).timestamp()
    except (TypeError, ValueError):
        return None


def pct_of(made, att):
    return int(round(made * 100.0 / att)) if att else 0


def minutes_to_sec(s):
    t = str(s or '').strip()
    if not t:
        return 0
    parts = t.split(':')
    try:
        if len(parts) == 2:
            return max(0, int(parts[0]) * 60 + int(parts[1]))
        return max(0, int(float(parts[0])) * 60)
    except ValueError:
        return 0


def norm_detail_team_stats(t):
    if not isinstance(t, dict):
        return None
    fg2 = t.get('field_goals') or {}
    tp = t.get('threepoint_goals') or {}
    ft = t.get('freethrows_goals') or {}
    m2, a2 = to_int(fg2.get('total')) or 0, to_int(fg2.get('attempts')) or 0
    m3, a3 = to_int(tp.get('total')) or 0, to_int(tp.get('attempts')) or 0
    mf, af = to_int(ft.get('total')) or 0, to_int(ft.get('attempts')) or 0
    # API-Sports 농구의 field_goals 는 3점을 뺀 2점 야투다 (2*FG2 + 3*3P + FT = 팀 득점으로 검증됨)
    # → 화면의 '야투 %' 는 2점+3점 합산(FG)으로 계산한다.
    return {
        'fg': {'made': m2 + m3, 'att': a2 + a3, 'pct': pct_of(m2 + m3, a2 + a3)},
        'fg2': {'made': m2, 'att': a2, 'pct': pct_of(m2, a2)},
        'tp': {'made': m3, 'att': a3, 'pct': pct_of(m3, a3)},
        'ft': {'made': mf, 'att': af, 'pct': pct_of(mf, af)},
        'rebounds': to_int((t.get('rebounds') or {}).get('total')) or 0,
        'assists': to_int(t.get('assists')) or 0,
        'steals': to_int(t.get('steals')) or 0,
        'blocks': to_int(t.get('blocks')) or 0,
        'turnovers': to_int(t.get('turnovers')) or 0,
    }


def norm_detail_player(p):
    fg2 = p.get('field_goals') or {}
    tp = p.get('threepoint_goals') or {}
    ft = p.get('freethrows_goals') or {}
    mins = str(p.get('minutes') or '').strip()
    pl = p.get('player') or {}
    return {
        'id': pl.get('id'),
        'name': str(pl.get('name') or '').strip(),
        'minutes': mins,
        'min_sec': minutes_to_sec(mins),
        'points': to_int(p.get('points')) or 0,
        'fg2': {'made': to_int(fg2.get('total')) or 0, 'att': to_int(fg2.get('attempts')) or 0},
        'tp': {'made': to_int(tp.get('total')) or 0, 'att': to_int(tp.get('attempts')) or 0},
        'ft': {'made': to_int(ft.get('total')) or 0, 'att': to_int(ft.get('attempts')) or 0},
        'rebounds': to_int((p.get('rebounds') or {}).get('total')) or 0,
        'assists': to_int(p.get('assists')) or 0,
    }


def build_basketball_detail(match, team_rows, player_rows, now_iso):
    """API-Sports 응답 2개(팀 통계·선수 통계) → 앱용 상세 1건 (실제 값만 · 계산 규칙 명시)."""
    if not isinstance(team_rows, list) or not isinstance(player_rows, list) or not team_rows or not player_rows:
        return None

    def api_tid(app_tid):
        s = str(app_tid or '')
        return to_int(s.split('-t')[-1]) if '-t' in s else None

    htid = api_tid((match.get('home') or {}).get('id'))
    atid = api_tid((match.get('away') or {}).get('id'))
    team_by = {}
    for r in team_rows:
        tid = to_int((r.get('team') or {}).get('id'))
        if tid is not None:
            team_by[tid] = norm_detail_team_stats(r)
    hs, as_ = team_by.get(htid), team_by.get(atid)
    if not hs or not as_:
        return None

    side_players = {'home': {'starters': [], 'bench': []}, 'away': {'starters': [], 'bench': []}}
    tid_to_side = {htid: 'home', atid: 'away'}
    for r in player_rows:
        tid = to_int((r.get('team') or {}).get('id'))
        side = tid_to_side.get(tid)
        if not side:
            continue
        pl = norm_detail_player(r)
        if not pl['name']:
            continue
        kind = 'starters' if str(r.get('type') or '').lower().startswith('start') else 'bench'
        side_players[side][kind].append(pl)
    for side in ('home', 'away'):
        for kind in ('starters', 'bench'):
            side_players[side][kind].sort(key=lambda x: (-x['min_sec'], x['name']))
    return assemble_basketball_detail(match, hs, as_, side_players, now_iso)


def assemble_basketball_detail(match, hs, as_, side_players, now_iso):
    """팀 스탯(hs·as_)·선수 박스스코어(side_players) → 앱용 상세 1건 (리더·MVP 계산 공용 · API-Sports/SportsAPI Pro 공통)."""
    def api_tid(app_tid):
        s = str(app_tid or '')
        return to_int(s.split('-t')[-1]) if '-t' in s else None

    htid = api_tid((match.get('home') or {}).get('id'))
    atid = api_tid((match.get('away') or {}).get('id'))
    all_home = side_players['home']['starters'] + side_players['home']['bench']
    all_away = side_players['away']['starters'] + side_players['away']['bench']
    if not all_home and not all_away:
        return None

    def top_pts(lst):
        return max(lst, key=lambda p: (p['points'], p['rebounds'] + p['assists'], p['min_sec'])) if lst else None

    def top_threes(lst):
        return max(lst, key=lambda p: (p['tp']['made'], p['tp']['att'], p['points'], p['min_sec'])) if lst else None

    def top_rebounds(lst):
        return max(lst, key=lambda p: (p['rebounds'], p['points'], p['min_sec'])) if lst else None

    def top_assists(lst):
        return max(lst, key=lambda p: (p['assists'], p['points'], p['min_sec'])) if lst else None

    def card(p, value, extra=None):
        if not p:
            return None
        out = {'id': p['id'], 'name': p['name'], 'value': value}
        if extra:
            out.update(extra)
        return out

    ph, pa = top_pts(all_home), top_pts(all_away)
    th, ta = top_threes(all_home), top_threes(all_away)
    rh, ra = top_rebounds(all_home), top_rebounds(all_away)
    ah, aa = top_assists(all_home), top_assists(all_away)
    leaders = {
        'points': {
            'home': card(ph, ph['points'], {'rebounds': ph['rebounds'], 'assists': ph['assists'], 'threes': ph['tp']['made']}) if ph else None,
            'away': card(pa, pa['points'], {'rebounds': pa['rebounds'], 'assists': pa['assists'], 'threes': pa['tp']['made']}) if pa else None,
        },
        'threes': {
            'home': card(th, th['tp']['made'], {'att': th['tp']['att']}) if th else None,
            'away': card(ta, ta['tp']['made'], {'att': ta['tp']['att']}) if ta else None,
        },
        'rebounds': {
            'home': card(rh, rh['rebounds'], {'points': rh['points']}) if rh else None,
            'away': card(ra, ra['rebounds'], {'points': ra['points']}) if ra else None,
        },
        'assists': {
            'home': card(ah, ah['assists'], {'points': ah['points']}) if ah else None,
            'away': card(aa, aa['assists'], {'points': aa['points']}) if aa else None,
        },
    }

    # 최다 득점 MVP — 승리팀 선수 중 최다 득점 (무승부로 점수가 같을 때만 양팀 통틀어 최다 득점)
    sc = match.get('score') or {}
    h_sc, a_sc = to_int(sc.get('home')), to_int(sc.get('away'))
    if h_sc is not None and a_sc is not None and h_sc > a_sc:
        mvp_side, mvp_p = 'home', ph
    elif h_sc is not None and a_sc is not None and a_sc > h_sc:
        mvp_side, mvp_p = 'away', pa
    elif ph and (not pa or (ph['points'], ph['rebounds'] + ph['assists']) >= (pa['points'], pa['rebounds'] + pa['assists'])):
        mvp_side, mvp_p = 'home', ph
    else:
        mvp_side, mvp_p = 'away', pa
    mvp = None
    if mvp_p:
        mvp = {
            'team': mvp_side, 'id': mvp_p['id'], 'name': mvp_p['name'], 'points': mvp_p['points'],
            'rebounds': mvp_p['rebounds'], 'assists': mvp_p['assists'], 'threes': mvp_p['tp']['made'],
        }

    detail = {
        'schema': DETAIL_SCHEMA,
        'source': SOURCE,
        'match_id': match.get('id'),
        'sport': 'basketball',
        'status': match.get('status'),
        'updated_at': now_iso,
        'api_game_id': match.get('api_id'),
        'score': {'home': h_sc, 'away': a_sc},
        'home': {'api_team_id': htid, 'name': (match.get('home') or {}).get('name'), 'short': (match.get('home') or {}).get('short')},
        'away': {'api_team_id': atid, 'name': (match.get('away') or {}).get('name'), 'short': (match.get('away') or {}).get('short')},
        'team_stats': {'home': hs, 'away': as_},
        'players': side_players,
        'leaders': leaders,
        'mvp': mvp,
    }
    if BANNED_RE.search(json.dumps(detail, ensure_ascii=False)):
        return None
    return detail


def fetch_detail_api(path, key, cache_dir, cache_name):
    """API-Sports 농구 상세 1콜. 반환 (data, remaining, err)."""
    if cache_dir:
        p = os.path.join(cache_dir, cache_name)
        if not os.path.exists(p):
            return None, None, f'cache missing: {cache_name}'
        with open(p, encoding='utf-8') as fh:
            return json.load(fh), None, None
    url = DETAIL_BASE + path
    req = urllib.request.Request(url, headers={'x-apisports-key': key, 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=25) as res:
            rem = res.headers.get('x-ratelimit-requests-remaining')
            body = res.read().decode('utf-8')
            return json.loads(body), (int(rem) if rem and str(rem).isdigit() else None), None
    except urllib.error.HTTPError as e:
        return None, None, f'http {e.code}'
    except Exception as e:  # noqa: BLE001
        return None, None, f'{type(e).__name__}: {e}'


def api_error_field(d):
    e = d.get('errors') if isinstance(d, dict) else None
    if isinstance(e, dict):
        return len(e) > 0
    if isinstance(e, list):
        return len(e) > 0
    return bool(e)


def collect_basketball_details(matches, remaining, key, cache_dir, index, now, now_iso, have=None):
    """v3.2.9 — API-Sports 농구 주요 리그(NBA·KBL·WKBL) '종료' 경기 보조 상세(팀 스탯·선수 박스스코어·MVP).
    · LIVE 상세는 SportsAPI Pro 가 1순위로 먼저 채운다 → 여기서는 종료 경기 중 아직 상세가 없는 경기만.
    · 잔여 호출이 DETAIL_MIN_REMAINING 이하이면 중단 · 회당 최대 DETAIL_MAX_GAMES_PER_RUN 경기
    · 이미 finished 로 캐시된 경기 재호출 0회 · have(이미 SportsAPI Pro 로 채운 id) 는 건너뛴다
    """
    meta = {'fetched': [], 'skipped': [], 'errors': [], 'calls': 0, 'remaining_after': remaining}
    details = {}
    have = have or set()
    cands = [m for m in matches if m.get('sport') == 'basketball'
             and m.get('league_id') in DETAIL_LEAGUES
             and m.get('status') == 'finished'
             and m.get('api_id') is not None
             and m.get('id') not in have]
    fin_c = sorted(cands, key=lambda m: str(m.get('kickoff') or ''), reverse=True)
    cands = fin_c
    now_ts = now.timestamp()
    fetched = 0
    errors_in_row = 0
    for m in cands:
        mid = m['id']
        entry = index.get(mid) if isinstance(index, dict) else None
        if isinstance(entry, dict):
            st = entry.get('status')
            if st == 'finished':
                meta['skipped'].append({'id': mid, 'why': 'cached-finished'})
                continue
            if m['status'] == 'live' and st == 'live':
                upd = iso_epoch(entry.get('updated_at'))
                if upd is not None and (now_ts - upd) < DETAIL_LIVE_REFRESH_SEC:
                    meta['skipped'].append({'id': mid, 'why': 'fresh-live'})
                    continue
        if fetched >= DETAIL_MAX_GAMES_PER_RUN:
            break
        if remaining is not None and remaining <= DETAIL_MIN_REMAINING:
            meta['errors'].append(f'quota guard: remaining {remaining} <= {DETAIL_MIN_REMAINING}')
            break
        api_id = m['api_id']
        teams, rem1, err1 = fetch_detail_api(f'/games/statistics/teams?id={api_id}', key, cache_dir, f'detail_{api_id}_teams.json')
        if err1:
            meta['errors'].append(f'{mid} teams: {err1}')
            if 'http 429' in err1 or 'http 403' in err1:
                break
            errors_in_row += 1
            if errors_in_row >= 3:
                break
            continue
        meta['calls'] += 1
        if rem1 is not None:
            remaining = rem1
        elif remaining is not None:
            remaining -= 1
        if api_error_field(teams) or not isinstance(teams.get('response'), list) or not teams.get('response'):
            meta['errors'].append(f'{mid} teams: empty')
            errors_in_row += 1
            if errors_in_row >= 3:
                break
            continue
        players, rem2, err2 = fetch_detail_api(f'/games/statistics/players?id={api_id}', key, cache_dir, f'detail_{api_id}_players.json')
        if err2:
            meta['errors'].append(f'{mid} players: {err2}')
            if 'http 429' in err2 or 'http 403' in err2:
                break
            continue
        meta['calls'] += 1
        if rem2 is not None:
            remaining = rem2
        elif remaining is not None:
            remaining -= 1
        if api_error_field(players) or not isinstance(players.get('response'), list) or not players.get('response'):
            meta['errors'].append(f'{mid} players: empty')
            continue
        detail = build_basketball_detail(m, teams.get('response') or [], players.get('response') or [], now_iso)
        if not detail:
            meta['errors'].append(f'{mid}: empty detail')
            continue
        details[mid] = detail
        fetched += 1
        errors_in_row = 0
        meta['fetched'].append(mid)
    meta['remaining_after'] = remaining
    return details, meta


# ── v3.2.0 농구 득점 기록 수집 (SportsAPI Pro · GitHub Actions 러너 전용) ───────────────────

def sp_tokens(name):
    s = unicodedata.normalize('NFKD', str(name or ''))
    s = ''.join(ch for ch in s if not unicodedata.combining(ch)).lower()
    s = re.sub(r'[^a-z0-9가-힣]+', ' ', s)
    stop = {'w', 'women', 'fc', 'club', 'the', 'and', 'of', 'team'}
    return {t for t in s.split() if t and t not in stop}


def sp_name_match(sp_name, api_team):
    """SportsAPI Pro 팀 영문명 ↔ API-Sports 팀(한글명 · 영문 원문) 매칭."""
    a = sp_tokens(sp_name)
    raw = (api_team or {}).get('name_raw') or (api_team or {}).get('name') or ''
    b = sp_tokens(raw)
    if not a or not b:
        return False
    if a == b:
        return True
    inter = len(a & b)
    if inter == 0:
        return False
    if inter == len(a) or inter == len(b):
        return True
    return inter / float(len(a | b)) >= 0.6


_SP_KO_CACHE = {}
_SP_KO_TOKENS = None


def sp_team_ko(name):
    """SportsAPI Pro 팀 영문명 → team_ko.json 한글 정식명 (정확 일치 → 토큰 부분일치 순)."""
    global _SP_KO_TOKENS
    if name in _SP_KO_CACHE:
        return _SP_KO_CACHE[name]
    exact = team_ko_lookup(name)
    out = exact[0] if exact else ''
    if not out and TEAM_KO:
        if _SP_KO_TOKENS is None:
            _SP_KO_TOKENS = [(k, sp_tokens(k)) for k in TEAM_KO.keys()]
        a = sp_tokens(name)
        best = None
        best_score = 0.0
        for k, toks in _SP_KO_TOKENS:
            if not toks or not a:
                continue
            inter = len(a & toks)
            if inter == 0:
                continue
            sub = inter == len(toks) or inter == len(a)
            jac = inter / float(len(a | toks))
            if sub or jac >= 0.6:
                score = (2 if sub else 0) + jac + min(len(toks), len(a)) * 0.01
                if score > best_score:
                    best_score = score
                    best = k
        if best:
            out = TEAM_KO[best][0]
    _SP_KO_CACHE[name] = out
    return out


def sp_period_labels(markers):
    """period 마커(시간순) → 구간 라벨. 예: Q1·Q2·Q3·FT → [Q1, Q2, Q3, Q4]."""
    labels = []
    for _t, txt in markers:
        t = (txt or '').upper().strip()
        if re.match(r'^Q[1-4]$', t):
            labels.append(t)
        elif 'OT' in t:
            labels.append('OT')
        elif t == 'FT' or t == '':
            prev = labels[-1] if labels else ''
            if prev.startswith('Q') and prev[1:].isdigit() and int(prev[1:]) < 4:
                labels.append('Q%d' % (int(prev[1:]) + 1))
            elif prev == 'OT':
                labels.append('OT')
            else:
                labels.append('Q4')
        else:
            labels.append(t[:4])
    return labels


def sp_build_firsts(match, incidents, now_iso):
    """incidents(최신순 배열) → firsts(첫 득점 · 첫 3점 · 첫 자유투) + scoringLog(시간순 압축)."""
    if not isinstance(incidents, list) or not incidents:
        return None, None
    chrono = list(reversed(incidents))
    if any((chrono[i].get('timeSeconds') or 0) > (chrono[i + 1].get('timeSeconds') or 0) for i in range(len(chrono) - 1)):
        chrono = sorted(chrono, key=lambda x: (x.get('timeSeconds') or 0))
    markers = []
    for it in chrono:
        if it.get('incidentType') == 'period':
            markers.append((it.get('timeSeconds') or 0, str(it.get('text') or '')))
    markers.sort(key=lambda m: m[0])
    labels = sp_period_labels(markers)
    marker_rows = [(markers[i][0], labels[i] if i < len(labels) else 'Q') for i in range(len(markers))]

    def label_of(tsec):
        for mt, lab in marker_rows:
            if mt >= tsec:
                return lab
        return marker_rows[-1][1] if marker_rows else 'Q4'

    def entry(g):
        tsec = to_int(g.get('timeSeconds')) or 0
        rem = g.get('reversedPeriodTimeSeconds')
        if rem is None:
            rem = g.get('reversedPeriodTime')
        rem = max(0, to_int(rem) or 0)
        is_home = bool(g.get('isHome'))
        side = 'home' if is_home else 'away'
        pl = g.get('player') or {}
        player = re.sub(r'\s+', ' ', str(pl.get('name') or pl.get('shortName') or '')).strip()
        cls = str(g.get('incidentClass') or '')
        hs = to_int(g.get('homeScore')) or 0
        as_ = to_int(g.get('awayScore')) or 0
        team = match.get(side) or {}
        return {
            'side': side,
            'isHome': is_home,
            'teamName': team.get('name') or '',
            'teamShort': team.get('short') or '',
            'player': player,
            'class': cls,
            'points': SP_CLASS_POINTS.get(cls, 0),
            'period': label_of(tsec),
            'remainingSec': rem,
            'remaining': '%d:%02d' % (rem // 60, rem % 60),
            'homeScore': hs,
            'awayScore': as_,
            'score': '%d:%d' % (hs, as_),
        }

    goals = [it for it in chrono if it.get('incidentType') == 'goal' and it.get('incidentClass') in SP_CLASS_POINTS]
    if not goals:
        return None, None
    entries = [entry(g) for g in goals]
    log_src = entries[-SP_MAX_LOG:] if len(entries) > SP_MAX_LOG else entries
    scoring_log = [
        {
            'p': e['period'],
            'r': e['remainingSec'],
            'h': 1 if e['isHome'] else 0,
            'hs': e['homeScore'],
            'as': e['awayScore'],
            'n': e['player'],
            'c': e['points'],
        }
        for e in log_src
    ]
    firsts = {
        'schema': FIRSTS_SCHEMA,
        'updated_at': now_iso,
        'incident_count': len(entries),
        'scoring_log_count': len(scoring_log),
        'firstScore': entries[0],
        'first3pt': next((e for e in entries if e['points'] == 3), None),
        'firstFt': next((e for e in entries if e['class'] == 'onePoint'), None),
    }
    return firsts, scoring_log


def sp_quota_day_rolled(prev_updated_at, now):
    """v3.3.0 — SportsAPI Pro 무료 한도는 00:00 UTC(09:00 KST) 리셋. 이전 스냅샷의 UTC 날짜가 오늘과 다르면 어제 잔여를 버린다."""
    try:
        pu = datetime.fromisoformat(str(prev_updated_at)).astimezone(timezone.utc).strftime('%Y-%m-%d')
        return pu != now.astimezone(timezone.utc).strftime('%Y-%m-%d')
    except Exception:  # noqa: BLE001
        return False


def sp_api_get(path, key, cache_dir, cache_name):
    """SportsAPI Pro 1콜. 반환 (data, remaining, err)."""
    if cache_dir:
        p = os.path.join(cache_dir, cache_name)
        if not os.path.exists(p):
            return None, None, f'cache missing: {cache_name}'
        with open(p, encoding='utf-8') as fh:
            return json.load(fh), None, None
    url = SP_BASE + path
    req = urllib.request.Request(url, headers={'x-api-key': key, 'Accept': 'application/json', 'User-Agent': WORKER_UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            rem = res.headers.get('x-ratelimit-remaining')
            body = res.read().decode('utf-8')
            return json.loads(body), (int(rem) if rem and str(rem).isdigit() else None), None
    except urllib.error.HTTPError as e:
        return None, None, f'http {e.code}'
    except Exception as e:  # noqa: BLE001
        return None, None, f'{type(e).__name__}: {e}'


def sp_league_of(e):
    t = e.get('tournament') or {}
    ut = t.get('uniqueTournament') or {}
    for s in (str(t.get('slug') or '').strip().lower(), str(ut.get('slug') or '').strip().lower()):
        if s in SP_LEAGUES:
            return s
    return ''


def sp_compress_event(e):
    slug = sp_league_of(e)
    if not slug:
        return None
    st = e.get('status') or {}
    hs = e.get('homeScore') or {}
    as_ = e.get('awayScore') or {}
    hname = str((e.get('homeTeam') or {}).get('name') or '').strip()
    aname = str((e.get('awayTeam') or {}).get('name') or '').strip()
    if not hname or not aname:
        return None

    def qs(sc):
        arr = []
        for i in range(1, 5):
            v = to_int(sc.get(f'period{i}'))
            arr.append(v if v is not None else None)
        ot = to_int(sc.get('overtime'))
        if ot is not None:
            arr.append(ot)
        return arr

    return {
        'id': to_int(e.get('id')),
        'ts': to_int(e.get('startTimestamp')),
        'st': str(st.get('type') or ''),
        'lg': slug,
        'hk': sp_team_ko(hname) or hname,
        'ak': sp_team_ko(aname) or aname,
        'he': hname,
        'ae': aname,
        'hs': to_int(hs.get('current')),
        'as': to_int(as_.get('current')),
        'ph': qs(hs),
        'pa': qs(as_),
    }


def sp_fetch_schedules(cache, date_kst, key, cache_dir, remaining, now):
    """오늘·어제·그제 스케줄 캐시 유지(오늘만 3시간 간격 갱신 · 지난 날짜는 날짜가 바뀔 때 1회)."""
    schedules = {}
    old = (cache or {}).get('schedules') if isinstance(cache, dict) else {}
    if isinstance(old, dict):
        for d, ent in old.items():
            if isinstance(ent, dict) and isinstance(ent.get('events'), list):
                schedules[d] = ent
    base_d = datetime.strptime(date_kst, '%Y-%m-%d')
    dates = [(base_d - timedelta(days=n)).strftime('%Y-%m-%d') for n in range(0, 3)]  # 오늘 · 어제 · 그제(최근 경기·휴식일 계산용)
    meta = {'calls': 0, 'fetched': [], 'errors': []}
    now_ts = now.timestamp()
    for idx, d in enumerate(dates):
        ent = schedules.get(d)
        need = not (isinstance(ent, dict) and isinstance(ent.get('events'), list))
        if not need and idx == 0:
            fa = iso_epoch(ent.get('fetched_at'))
            need = fa is None or (now_ts - fa) >= SP_SCHEDULE_REFRESH_SEC
        if not need:
            continue
        if remaining is not None and remaining <= SP_MIN_REMAINING:
            meta['errors'].append(f'schedule {d}: quota guard remaining {remaining} <= {SP_MIN_REMAINING}')
            break
        doc, rem, err = sp_api_get(f'/api/schedule/{d}', key, cache_dir, f'sp_schedule_{d}.json')
        if err:
            meta['errors'].append(f'schedule {d}: {err}')
            if 'http 429' in err or 'http 403' in err or 'http 401' in err:
                break
            continue
        meta['calls'] += 1
        if rem is not None:
            remaining = rem
        elif remaining is not None:
            remaining -= 1
        raw_events = doc.get('events') if isinstance(doc, dict) else None
        if not isinstance(raw_events, list):
            meta['errors'].append(f'schedule {d}: empty')
            continue
        events = [ce for ce in (sp_compress_event(e) for e in raw_events) if ce]
        events.sort(key=lambda x: (x.get('ts') or 0, x.get('id') or 0))
        schedules[d] = {
            'fetched_at': now.replace(microsecond=0).isoformat(),
            'total_pages': doc.get('totalPages'),
            'events': events,
        }
        meta['fetched'].append(d)
    schedules = {d: schedules[d] for d in dates if d in schedules}
    return schedules, remaining, meta


def sp_detail_stats(doc):
    """SportsAPI Pro `/api/match/{id}/statistics` → 앱 team_stats 모양 {home, away}. 비어 있으면 None."""
    stats = ((doc or {}).get('data') or {}).get('statistics') if isinstance(doc, dict) else None
    if not isinstance(stats, list):
        return None
    block = None
    for blk in stats:
        if isinstance(blk, dict) and str(blk.get('period') or '').upper() == 'ALL':
            block = blk
            break
    if not block:
        return None
    items = {}
    for grp in block.get('groups') or []:
        for it in grp.get('statisticsItems') or []:
            if isinstance(it, dict) and it.get('key'):
                items[it['key']] = it

    def gv(key, side, field):
        it = items.get(key)
        if not isinstance(it, dict):
            return None
        return to_int(it.get(side + field))

    def side_stats(side):
        fg2m, fg2a = gv('twoPointersScored', side, 'Value'), gv('twoPointersScored', side, 'Total')
        tpm, tpa = gv('threePointersScored', side, 'Value'), gv('threePointersScored', side, 'Total')
        ftm, fta = gv('freeThrowsScored', side, 'Value'), gv('freeThrowsScored', side, 'Total')
        fgm, fga = gv('fieldGoalsScored', side, 'Value'), gv('fieldGoalsScored', side, 'Total')
        if fgm is None and fg2m is not None and tpm is not None:
            fgm, fga = (fg2m or 0) + (tpm or 0), (fg2a or 0) + (tpa or 0)
        return {
            'fg': {'made': fgm or 0, 'att': fga or 0, 'pct': pct_of(fgm or 0, fga or 0)},
            'fg2': {'made': fg2m or 0, 'att': fg2a or 0, 'pct': pct_of(fg2m or 0, fg2a or 0)},
            'tp': {'made': tpm or 0, 'att': tpa or 0, 'pct': pct_of(tpm or 0, tpa or 0)},
            'ft': {'made': ftm or 0, 'att': fta or 0, 'pct': pct_of(ftm or 0, fta or 0)},
            'rebounds': gv('rebounds', side, 'Value') or 0,
            'assists': gv('assists', side, 'Value') or 0,
            'steals': gv('steals', side, 'Value') or 0,
            'blocks': gv('blocks', side, 'Value') or 0,
            'turnovers': gv('turnovers', side, 'Value') or 0,
        }

    hs, as_ = side_stats('home'), side_stats('away')
    if not any([hs['fg']['att'], hs['rebounds'], hs['assists'], as_['fg']['att'], as_['rebounds'], as_['assists']]):
        return None
    return {'home': hs, 'away': as_}


def sp_lineups_players(doc):
    """SportsAPI Pro `/api/match/{id}/lineups` → (players{home,away}{starters,bench}, team_stats_from_players)."""
    data = (doc or {}).get('data') if isinstance(doc, dict) else None
    if not isinstance(data, dict):
        return None, None
    out = {'home': {'starters': [], 'bench': []}, 'away': {'starters': [], 'bench': []}}
    agg = {s: {'fg2m': 0, 'fg2a': 0, 'tpm': 0, 'tpa': 0, 'ftm': 0, 'fta': 0, 'reb': 0, 'ast': 0, 'stl': 0, 'blk': 0, 'to': 0}
           for s in ('home', 'away')}
    for side in ('home', 'away'):
        blk = data.get(side)
        players = (blk or {}).get('players') if isinstance(blk, dict) else None
        if not isinstance(players, list):
            continue
        for p in players:
            if not isinstance(p, dict):
                continue
            pl = p.get('player') or {}
            st = p.get('statistics') or {}
            if not isinstance(st, dict):
                st = {}
            sec = to_int(st.get('secondsPlayed')) or 0
            name = str(pl.get('name') or pl.get('shortName') or '').strip()
            if not name:
                continue
            fg2m, fg2a = to_int(st.get('twoPointsMade')) or 0, to_int(st.get('twoPointAttempts')) or 0
            tpm, tpa = to_int(st.get('threePointsMade')) or 0, to_int(st.get('threePointAttempts')) or 0
            ftm, fta = to_int(st.get('freeThrowsMade')) or 0, to_int(st.get('freeThrowAttempts')) or 0
            reb, ast = to_int(st.get('rebounds')) or 0, to_int(st.get('assists')) or 0
            stl, blk_ = to_int(st.get('steals')) or 0, to_int(st.get('blocks')) or 0
            tov = to_int(st.get('turnovers')) or 0
            a = agg[side]
            a['fg2m'] += fg2m; a['fg2a'] += fg2a; a['tpm'] += tpm; a['tpa'] += tpa
            a['ftm'] += ftm; a['fta'] += fta; a['reb'] += reb; a['ast'] += ast
            a['stl'] += stl; a['blk'] += blk_; a['to'] += tov
            row = {
                'id': pl.get('id'),
                'name': name,
                'minutes': (f"{sec // 60}:{sec % 60:02d}" if sec else ''),
                'min_sec': sec,
                'points': to_int(st.get('points')) or 0,
                'fg2': {'made': fg2m, 'att': fg2a},
                'tp': {'made': tpm, 'att': tpa},
                'ft': {'made': ftm, 'att': fta},
                'rebounds': reb,
                'assists': ast,
            }
            kind = 'bench' if p.get('substitute') else 'starters'
            out[side][kind].append(row)
        for kind in ('starters', 'bench'):
            out[side][kind].sort(key=lambda x: (-x['min_sec'], x['name']))
    if not sum(len(out[s][k]) for s in ('home', 'away') for k in ('starters', 'bench')):
        return None, None
    team = {}
    for side in ('home', 'away'):
        a = agg[side]
        fgm, fga = a['fg2m'] + a['tpm'], a['fg2a'] + a['tpa']
        team[side] = {
            'fg': {'made': fgm, 'att': fga, 'pct': pct_of(fgm, fga)},
            'fg2': {'made': a['fg2m'], 'att': a['fg2a'], 'pct': pct_of(a['fg2m'], a['fg2a'])},
            'tp': {'made': a['tpm'], 'att': a['tpa'], 'pct': pct_of(a['tpm'], a['tpa'])},
            'ft': {'made': a['ftm'], 'att': a['fta'], 'pct': pct_of(a['ftm'], a['fta'])},
            'rebounds': a['reb'], 'assists': a['ast'], 'steals': a['stl'], 'blocks': a['blk'], 'turnovers': a['to'],
        }
    return out, team


def collect_basketball_sp_details(matches, details, prev_payload, worker_url, key, cache_dir, date_kst, now, now_iso, index=None):
    """v3.2.9 — SportsAPI Pro 1순위 농구 상세: incidents(첫 득점·첫 3점·첫 자유투 + 득점 흐름) +
    statistics(팀 스탯) + lineups(선발·벤치·선수 박스스코어) 를 합쳐 상세(detail:{matchId})를 만든다.
    · LIVE 경기도 수집(대상: NBA·KBL·WKBL) — 진행 중이면 SP_DETAIL_COOLDOWN_SEC(10분) 쿨다운
    · 팀 스탯·라인업은 SP_STATS_REFRESH_SEC(30분) 간격으로만 다시 받는다(그 사이엔 incidents 1콜만으로 득점 흐름 갱신)
    · 종료 경기: 이미 status finished + firsts 가 저장된 상세는 재호출 0회 · live→finished 로 바뀔 때 최종 1회 갱신
    · 남은 호출(remaining) <= SP_MIN_REMAINING 이면 중단 · 3콜(상세 전체)은 잔여가 넉넉할 때만, 부족하면 incidents 1콜만
    """
    meta = {'fetched': [], 'skipped': [], 'errors': [], 'calls': 0, 'matched': 0, 'unmatched': [],
            'remaining_after': None, 'schedules': {}, 'schedule_meta': {}}
    cache = (prev_payload or {}).get('sportpro') if isinstance(prev_payload, dict) else None
    remaining = to_int((cache or {}).get('remaining')) if isinstance(cache, dict) else None
    if isinstance(prev_payload, dict) and sp_quota_day_rolled(prev_payload.get('updated_at'), now):
        remaining = None  # 09:00 KST 리셋 뒤에는 어제 잔여로 막지 않는다 (첫 응답 헤더로 다시 잡힘)
    schedules, remaining, smeta = sp_fetch_schedules(cache, date_kst, key, cache_dir, remaining, now)
    meta['schedules'] = schedules
    meta['schedule_meta'] = smeta
    meta['calls'] += smeta.get('calls', 0)
    all_events = []
    seen = set()
    for d in schedules:
        for ev in schedules[d].get('events') or []:
            if ev.get('id') not in seen:
                seen.add(ev.get('id'))
                all_events.append(ev)

    cands = [m for m in matches if m.get('sport') == 'basketball' and m.get('league_id') in DETAIL_LEAGUES
             and m.get('status') in ('live', 'finished') and m.get('api_id') is not None]
    live_c = sorted([m for m in cands if m['status'] == 'live'], key=lambda m: str(m.get('kickoff') or ''), reverse=True)
    fin_c = sorted([m for m in cands if m['status'] == 'finished'], key=lambda m: str(m.get('kickoff') or ''), reverse=True)
    cands = live_c + fin_c
    now_ts = now.timestamp()
    touched = 0
    errors_in_row = 0
    worker_detail_cache = {}
    idx = index if isinstance(index, dict) else {}

    def fetch_worker_detail(mid):
        if mid in worker_detail_cache:
            return worker_detail_cache[mid]
        d = None
        if worker_url and not cache_dir and (not idx or mid in idx):
            d = worker_get_json(f'{worker_url.rstrip("/")}/detail/{mid}')
        if not (isinstance(d, dict) and d.get('schema') == DETAIL_SCHEMA and d.get('match_id') == mid):
            d = None
        worker_detail_cache[mid] = d
        return d

    for m in cands:
        mid = m['id']
        lg = str(m.get('league_id') or '')
        ko_ts = iso_epoch(m.get('kickoff'))
        ev = None
        for e in all_events:
            if e.get('lg') != lg:
                continue
            ets = e.get('ts')
            if ko_ts is not None and ets and abs(ets - ko_ts) > 36 * 3600:
                continue
            if sp_name_match(e.get('he'), m.get('home')) and sp_name_match(e.get('ae'), m.get('away')):
                ev = e
                break
        if not ev:
            meta['unmatched'].append(mid)
            continue
        meta['matched'] += 1
        if ev.get('st') in ('postponed', 'cancelled', 'canceled', 'abandoned', 'interrupted'):
            meta['skipped'].append({'id': mid, 'why': ev.get('st')})
            continue

        detail = details.get(mid)
        if detail is None:
            detail = fetch_worker_detail(mid)
        e_idx = idx.get(mid) if isinstance(idx, dict) else None
        cur_firsts = detail.get('firsts') if isinstance(detail, dict) and isinstance(detail.get('firsts'), dict) else None
        has_firsts = bool(cur_firsts and cur_firsts.get('firstScore'))
        has_stats = bool(isinstance(detail, dict) and isinstance(detail.get('team_stats'), dict)
                         and detail['team_stats'].get('home') and detail['team_stats'].get('away'))
        has_players = bool(isinstance(detail, dict) and isinstance(detail.get('players'), dict)
                           and detail['players'].get('home') and detail['players'].get('away'))
        updated_ts = iso_epoch(detail.get('updated_at')) if isinstance(detail, dict) else None
        transition = bool(isinstance(detail, dict) and detail.get('status') == 'live' and m['status'] == 'finished')

        if m['status'] == 'finished':
            if isinstance(detail, dict) and detail.get('status') == 'finished' and has_firsts and has_stats and has_players:
                meta['skipped'].append({'id': mid, 'why': 'cached-finished'})
                continue
            if not isinstance(detail, dict) and isinstance(e_idx, dict) and e_idx.get('status') == 'finished' and e_idx.get('firsts'):
                meta['skipped'].append({'id': mid, 'why': 'cached-finished'})
                continue
        else:  # live
            if updated_ts is not None and (now_ts - updated_ts) < SP_DETAIL_COOLDOWN_SEC:
                meta['skipped'].append({'id': mid, 'why': 'fresh-live'})
                continue

        if touched >= SP_MAX_DETAIL_MATCHES_PER_RUN:
            break

        need_inc = True
        if m['status'] == 'finished' and has_firsts and isinstance(detail, dict) and detail.get('status') == 'finished':
            need_inc = False
        stats_ts = iso_epoch(detail.get('stats_updated_at')) if isinstance(detail, dict) and detail.get('stats_updated_at') else None
        stats_fresh = bool(has_stats and has_players and stats_ts is not None and (now_ts - stats_ts) < SP_STATS_REFRESH_SEC)
        if m['status'] == 'finished' and has_stats and has_players:
            # 종료 경기(진행 중 스냅샷으로 만든 상세 포함)의 팀 스탯·라인업은 재호출하지 않는다(쿼터 보호).
            # 단 live→finished 로 바뀌는 순간, 잔여가 넉넉(>18)할 때만 최종 라인업 1회 갱신.
            stats_fresh = not (transition and (remaining is None or remaining > 18))
        need_stats = not stats_fresh
        calls_needed = (1 if need_inc else 0) + (2 if need_stats else 0)
        if calls_needed == 0:
            meta['skipped'].append({'id': mid, 'why': 'nothing-to-fetch'})
            continue
        if remaining is not None and remaining <= SP_MIN_REMAINING:
            meta['errors'].append(f'quota guard: remaining {remaining} <= {SP_MIN_REMAINING}')
            break
        if need_stats and remaining is not None and (remaining - calls_needed) <= SP_MIN_REMAINING:
            need_stats = False  # 잔여 부족 → incidents 1콜만으로 득점 기록 갱신
            calls_needed = 1 if need_inc else 0
            if calls_needed == 0:
                meta['skipped'].append({'id': mid, 'why': 'quota-stats-skip'})
                continue

        got_firsts = None
        got_log = None
        if need_inc:
            doc, rem, err = sp_api_get(f'/api/match/{ev["id"]}/incidents', key, cache_dir, f'sp_inc_{ev["id"]}.json')
            if err:
                meta['errors'].append(f'{mid} incidents: {err}')
                if 'http 429' in err or 'http 403' in err or 'http 401' in err:
                    break
                errors_in_row += 1
                if errors_in_row >= 3:
                    break
                continue
            meta['calls'] += 1
            if rem is not None:
                remaining = rem
            elif remaining is not None:
                remaining -= 1
            incs = ((doc or {}).get('data') or {}).get('incidents') if isinstance(doc, dict) else None
            got_firsts, got_log = sp_build_firsts(m, incs, now_iso)
            if not got_firsts:
                meta['errors'].append(f'{mid}: no incidents')

        new_stats = None
        new_players = None
        team_from_players = None
        if need_stats:
            sdoc, rem, err = sp_api_get(f'/api/match/{ev["id"]}/statistics', key, cache_dir, f'sp_stats_{ev["id"]}.json')
            if err:
                meta['errors'].append(f'{mid} statistics: {err}')
                if 'http 429' in err or 'http 403' in err or 'http 401' in err:
                    break
            else:
                meta['calls'] += 1
                if rem is not None:
                    remaining = rem
                elif remaining is not None:
                    remaining -= 1
                new_stats = sp_detail_stats(sdoc)
            ldoc, rem, err = sp_api_get(f'/api/match/{ev["id"]}/lineups', key, cache_dir, f'sp_lineups_{ev["id"]}.json')
            if err:
                meta['errors'].append(f'{mid} lineups: {err}')
                if 'http 429' in err or 'http 403' in err or 'http 401' in err:
                    break
            else:
                meta['calls'] += 1
                if rem is not None:
                    remaining = rem
                elif remaining is not None:
                    remaining -= 1
                new_players, team_from_players = sp_lineups_players(ldoc)
            if not new_stats and team_from_players:
                new_stats = team_from_players

        hs = as_ = None
        if isinstance(new_stats, dict):
            hs, as_ = new_stats.get('home'), new_stats.get('away')
        elif isinstance(detail, dict) and isinstance(detail.get('team_stats'), dict):
            hs, as_ = detail['team_stats'].get('home'), detail['team_stats'].get('away')
        side_players = new_players
        if side_players is None and isinstance(detail, dict) and isinstance(detail.get('players'), dict):
            pl = detail['players']
            if pl.get('home') and pl.get('away'):
                side_players = pl

        if not hs or not as_ or not isinstance(side_players, dict) or not side_players.get('home') or not side_players.get('away'):
            meta['errors'].append(f'{mid}: insufficient detail data')
            errors_in_row += 1
            if errors_in_row >= 3:
                break
            continue

        built = assemble_basketball_detail(m, hs, as_, side_players, now_iso)
        if not built:
            meta['errors'].append(f'{mid}: empty detail')
            errors_in_row += 1
            if errors_in_row >= 3:
                break
            continue
        if got_firsts:
            built['firsts'] = got_firsts
            built['scoringLog'] = got_log or []
        elif isinstance(detail, dict) and has_firsts:
            built['firsts'] = detail.get('firsts')
            if isinstance(detail.get('scoringLog'), list):
                built['scoringLog'] = detail['scoringLog']
        if new_stats is not None or new_players is not None:
            built['stats_updated_at'] = now_iso
        elif isinstance(detail, dict) and detail.get('stats_updated_at'):
            built['stats_updated_at'] = detail['stats_updated_at']
        if BANNED_RE.search(json.dumps(built, ensure_ascii=False)):
            meta['errors'].append(f'{mid}: banned term — skip')
            continue
        details[mid] = built
        touched += 1
        errors_in_row = 0
        meta['fetched'].append(mid)
    meta['remaining_after'] = remaining
    return details, meta



# ════════════════════════════════════════════════════════════════════════════
#  v3.3.0 — 미래 예정 경기(D+1~D+3) · 공식 순위표(/standings) · SportsAPI Pro 축구 프리뷰
# ════════════════════════════════════════════════════════════════════════════
def shift_date_kst(date_kst, days):
    try:
        d = datetime.strptime(date_kst, '%Y-%m-%d') + timedelta(days=days)
        return d.strftime('%Y-%m-%d')
    except ValueError:
        return date_kst


def http_json(url, key, timeout=25):
    """API-Sports 1콜 (GET JSON). 반환 (data, remaining, err)."""
    req = urllib.request.Request(url, headers={'x-apisports-key': key, 'Accept': 'application/json', 'User-Agent': WORKER_UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            rem = res.headers.get('x-ratelimit-requests-remaining')
            return json.loads(res.read().decode('utf-8')), (int(rem) if rem and str(rem).isdigit() else None), None
    except urllib.error.HTTPError as e:
        return None, None, f'http {e.code}'
    except Exception as e:  # noqa: BLE001
        return None, None, f'{type(e).__name__}: {e}'


def collect_future_matches(date_kst, key, cache_dir, quota, prev_future, now, have_ids=None):
    """v3.3.0 — D+1·D+2·D+3 예정 경기 수집. 결과 {dates:{date:{sport:{fetched_at, ok, season?, matches:[...]}}}, meta}
    · 날짜·종목별 캐시(6h/12h/24h) · 종목 잔여 > FUTURE_MIN_REMAINING 일 때만 · 회당 최대 4콜
    · 잔여가 부족한 종목(농구 등)은 건너뛰고 다음 실행에서 자동 수집한다.
    """
    out = {'schema': FUTURE_SCHEMA, 'updated_at': now.replace(microsecond=0).isoformat(), 'dates': {}, 'meta': {'calls': [], 'skipped': [], 'errors': [], 'fetched': []}}
    prev_future = prev_future if isinstance(prev_future, dict) else {}
    prev_dates = prev_future.get('dates') if isinstance(prev_future.get('dates'), dict) else {}
    now_ts = now.timestamp()
    have_ids = have_ids if isinstance(have_ids, set) else set()
    budget = FUTURE_MAX_CALLS_PER_RUN
    for off in FUTURE_DAY_OFFSETS:
        d = shift_date_kst(date_kst, off)
        out['dates'][d] = {}
        prev_d = prev_dates.get(d) if isinstance(prev_dates.get(d), dict) else {}
        for sport in SPORTS:
            if cache_dir:
                continue  # 테스트 캐시 모드에서는 미래 날짜를 부르지 않는다(고정 픽스처)
            old = prev_d.get(sport) if isinstance(prev_d.get(sport), dict) else None
            fresh = False
            if old is not None:
                fa = iso_epoch(old.get('fetched_at'))
                if fa is not None:
                    if old.get('ok') is True:
                        fresh = (now_ts - fa) < FUTURE_REFRESH_SEC.get(off, 12 * 3600)
                    else:
                        # 실패·플랜 제한 결과도 캐시: 플랜 날짜 제한은 12h, 그 외 오류는 30분 뒤 재시도
                        fresh = (now_ts - fa) < (12 * 3600 if old.get('plan_limited') else 1800)
            if fresh:
                out['dates'][d][sport] = old
                continue
            rem = (quota.get(sport) or {}).get('remaining')
            if rem is None or rem <= FUTURE_MIN_REMAINING:
                out['meta']['skipped'].append({'date': d, 'sport': sport, 'why': f'quota {rem}'})
                if old is not None:
                    out['dates'][d][sport] = old
                continue
            if budget <= 0:
                out['meta']['skipped'].append({'date': d, 'sport': sport, 'why': 'run budget'})
                if old is not None:
                    out['dates'][d][sport] = old
                continue
            data, rem2, err = fetch_sport(sport, d, key, cache_dir)
            budget -= 1
            quota.setdefault(sport, {})['remaining'] = rem2 if rem2 is not None else max(0, rem - 1)
            quota.setdefault(sport, {})['calls_this_run'] = (quota.get(sport, {}).get('calls_this_run') or 0) + 1
            out['meta']['calls'].append({'date': d, 'sport': sport, 'remaining': quota[sport]['remaining']})
            picked = []
            ok = False
            if data is not None and isinstance(data.get('response'), list):
                errors = data.get('errors')
                if not (errors and (isinstance(errors, dict) and len(errors) > 0 or isinstance(errors, list) and len(errors) > 0)):
                    ok = True
                    norm = NORM[sport]
                    ups = []
                    for x in data.get('response') or []:
                        try:
                            m = norm(x, d)
                        except Exception:  # noqa: BLE001
                            m = None
                        if not m or not m.get('kickoff'):
                            continue
                        if str(m.get('kickoff'))[:10] != d:
                            continue
                        if m.get('status') != 'upcoming':
                            continue
                        if not safe_text(m):
                            continue
                        if m['id'] in have_ids:
                            continue
                        ups.append(m)
                    ups.sort(key=lambda m: (0 if m.get('major') else 1, m.get('kickoff') or ''))
                    picked = ups[:FUTURE_CAP]
                    for m in picked:
                        have_ids.add(m['id'])
                else:
                    out['meta']['errors'].append({'date': d, 'sport': sport, 'error': json.dumps(errors, ensure_ascii=False)[:160]})
            elif err:
                out['meta']['errors'].append({'date': d, 'sport': sport, 'error': err})
            if ok:
                ent = {'fetched_at': now.replace(microsecond=0).isoformat(), 'ok': True, 'selected': len(picked), 'matches': picked}
                out['dates'][d][sport] = ent
                out['meta']['fetched'].append(f'{d}:{sport}')
                log(f"[teamlook-sync] future {d} {sport}: upcoming={len(picked)} remaining={quota[sport]['remaining']}")
            else:
                # 실패·플랜 제한 결과를 캐시해 매 실행마다 같은 날짜를 다시 부르지 않는다
                #   (API-Sports 무료 플랜은 어제~내일(오늘±1일)만 개방 → D+2·D+3 은 'plan_limited' 로 표시)
                err_txt = err or ''
                plan_limited = False
                if isinstance(data, dict):
                    er = data.get('errors')
                    if isinstance(er, dict) and er:
                        plan_limited = any('plan' in str(k).lower() for k in er.keys())
                        err_txt = json.dumps(er, ensure_ascii=False)[:160]
                    elif isinstance(er, list) and er:
                        err_txt = json.dumps(er, ensure_ascii=False)[:160]
                out['dates'][d][sport] = {'fetched_at': now.replace(microsecond=0).isoformat(), 'ok': False, 'plan_limited': plan_limited, 'error': err_txt[:200], 'selected': 0, 'matches': []}
                out['meta']['errors'].append({'date': d, 'sport': sport, 'error': err_txt[:160], 'plan_limited': plan_limited})
    return out


def _standings_rows(sport, resp):
    """API-Sports /standings 응답 → 앱 순위표 행 모양(rank · teamId=api-{sport}-t{id} · 한글명)."""
    pref = SPORT_CODE[sport]

    def nm_short(api_id, raw):
        # team_ko_lookup → (정식 한글명, 짧은 표기) 튜플 또는 None
        v = team_ko_lookup(raw)
        name = short = ''
        if isinstance(v, (tuple, list)) and len(v) >= 2:
            name, short = str(v[0] or '').strip(), str(v[1] or '').strip()
        elif isinstance(v, dict):
            name, short = str(v.get('name') or '').strip(), str(v.get('short') or '').strip()
        if not name:
            # 사전에 없는 팀은 원문 이름을 그대로 둔다(추후 team_ko 사전에 추가되면 한글명으로 자동 대체)
            name = str(raw or f'팀 {api_id}').strip()
        return name, (short or name)

    rows = {}
    if sport == 'football':
        groups = []
        for blk in resp or []:
            lg = (blk or {}).get('league') or {}
            for g in lg.get('standings') or []:
                if isinstance(g, list):
                    groups.append(g)
        for g in groups:
            for r in g:
                t = r.get('team') or {}
                tid = t.get('id')
                if tid is None or tid in rows:
                    continue
                all_ = r.get('all') or {}
                gf = to_int((all_.get('goals') or {}).get('for'))
                ga = to_int((all_.get('goals') or {}).get('against'))
                nm, sh = nm_short(tid, str(t.get('name') or ''))
                rows[tid] = {
                    'rank': to_int(r.get('rank')) or 0, 'teamId': f'api-{pref}-t{tid}', 'apiTeamId': tid,
                    'name': nm, 'short': sh, 'logo': clean_logo_url(str(t.get('logo') or '')),
                    'p': to_int(all_.get('played')), 'w': to_int(all_.get('win')), 'd': to_int(all_.get('draw')), 'l': to_int(all_.get('lose')),
                    'gf': gf, 'ga': ga,
                    'gd': (gf - ga) if gf is not None and ga is not None else to_int(r.get('goalsDiff')),
                    'pts': to_int(r.get('points')), 'group': str(r.get('group') or ''),
                }
        return sorted(rows.values(), key=lambda x: (x['rank'] or 999))
    # API-Sports 배구·야구·농구 standings 응답은 response: [[ {...}, {...} ] ] 처럼 한 겹 더 감싸져 온다 → 평탄화
    flat = []
    for r in resp or []:
        if isinstance(r, list):
            flat.extend(r)
        elif isinstance(r, dict):
            flat.append(r)
    for r in flat:
        if not isinstance(r, dict):
            continue
        t = r.get('team') or {}
        tid = t.get('id')
        if tid is None or tid in rows:
            continue
        g = r.get('games') or {}
        win = g.get('win')
        lose = g.get('lose')
        draw = g.get('draw')
        w = to_int(win.get('total')) if isinstance(win, dict) else to_int(win)
        l = to_int(lose.get('total')) if isinstance(lose, dict) else to_int(lose)
        dr = to_int(draw.get('total')) if isinstance(draw, dict) else to_int(draw)
        p = to_int(g.get('played'))
        pts_raw = r.get('points')
        pts = to_int(pts_raw) if not isinstance(pts_raw, dict) else None
        goals = r.get('goals') if isinstance(r.get('goals'), dict) else (pts_raw if isinstance(pts_raw, dict) else {})
        gf = to_int(goals.get('for'))
        ga = to_int(goals.get('against'))
        pct = None
        if isinstance(win, dict) and win.get('percentage') is not None:
            try:
                pct = float(win.get('percentage'))
            except (TypeError, ValueError):
                pct = None
        if pct is None and w is not None and l is not None and (w + l) > 0:
            pct = round(w / (w + l), 3)
        if pct is not None and pct > 1.0:
            pct = round(pct / 100.0, 3)
        nm, sh = nm_short(tid, str(t.get('name') or ''))
        grp = str(((r.get('group') or {}).get('name')) or '')
        rows[tid] = {
            'rank': to_int(r.get('position')) or to_int(r.get('rank')) or 0, 'teamId': f'api-{pref}-t{tid}', 'apiTeamId': tid,
            'name': nm, 'short': sh, 'logo': clean_logo_url(str(t.get('logo') or '')), 'group': grp,
            'p': p, 'w': w, 'd': dr, 'l': l, 'pts': pts, 'gf': gf, 'ga': ga,
            'gd': (gf - ga) if gf is not None and ga is not None else None,
            'sd': (gf - ga) if gf is not None and ga is not None else None,
            'sr': round(gf / ga, 3) if gf and ga else None,
            'pct': pct,
        }
    return sorted(rows.values(), key=lambda x: (x['rank'] or 999))


def collect_standings(prev_standings, quota, key, cache_dir, date_kst, now, now_iso):
    """v3.3.0 — 공식 /standings 순위표. 하루 1회(20h 캐시) · 종목 잔여 > 15 일 때만 · 리그별 무료 키 최신 시즌 순차 시도."""
    out = {'schema': STANDINGS_SCHEMA, 'source': SOURCE, 'updated_at': now_iso, 'season_note': '', 'leagues': {}, 'meta': {'fetched': [], 'skipped': [], 'errors': [], 'calls': 0}}
    prev = prev_standings if isinstance(prev_standings, dict) and prev_standings.get('schema') == STANDINGS_SCHEMA else None
    prev_leagues = (prev or {}).get('leagues') if isinstance((prev or {}).get('leagues'), dict) else {}
    prev_meta = (prev or {}).get('meta') if isinstance((prev or {}).get('meta'), dict) else {}
    prev_at = iso_epoch((prev or {}).get('updated_at'))
    fresh = prev_at is not None and (now.timestamp() - prev_at) < STANDINGS_REFRESH_SEC
    # 무료 키로 조회 가능한 시즌 밖이면 같은 리그를 매 실행마다 다시 부르지 않는다(실패 결과도 20h 캐시)
    prev_failed = prev_meta.get('failed') if isinstance(prev_meta.get('failed'), dict) else {}
    out['meta']['failed'] = {}
    for cfg in STANDING_LEAGUES:
        lid = cfg['id']
        sport = cfg['sport']
        old = prev_leagues.get(lid) if isinstance(prev_leagues.get(lid), dict) else None
        if cache_dir:
            if old:
                out['leagues'][lid] = old
            continue
        if fresh and old:
            out['leagues'][lid] = old
            continue
        fail_at = iso_epoch(prev_failed.get(lid)) if prev_failed.get(lid) else None
        if fail_at is not None and (now.timestamp() - fail_at) < STANDINGS_REFRESH_SEC:
            out['meta']['failed'][lid] = prev_failed.get(lid)
            if old:
                out['leagues'][lid] = old
            continue
        rem = (quota.get(sport) or {}).get('remaining')
        if rem is None or rem <= STANDINGS_MIN_REMAINING:
            out['meta']['skipped'].append({'league': lid, 'why': f'quota {rem}'})
            if old:
                out['leagues'][lid] = old
            continue
        rows = []
        season_used = None
        last_err = ''
        for season in cfg['seasons']:
            url = STANDINGS_URLS[sport].format(league=cfg['league'], season=urllib.parse.quote(str(season)))
            data, rem2, err = http_json(url, key)
            out['meta']['calls'] += 1
            quota[sport]['remaining'] = rem2 if rem2 is not None else max(0, (quota[sport].get('remaining') or 1) - 1)
            quota[sport]['calls_this_run'] = (quota[sport].get('calls_this_run') or 0) + 1
            if err:
                last_err = err
                if 'http 429' in err or 'http 401' in err or 'http 403' in err:
                    break
                continue
            errors = data.get('errors') if isinstance(data, dict) else None
            if errors and (isinstance(errors, dict) and len(errors) > 0 or isinstance(errors, list) and len(errors) > 0):
                last_err = json.dumps(errors, ensure_ascii=False)[:160]
                break  # 플랜 제한 등 → 다음 시즌 시도도 의미 없음
            resp = data.get('response') if isinstance(data, dict) else None
            if isinstance(resp, list) and resp:
                rows = _standings_rows(sport, resp)
                if rows:
                    season_used = season
                    break
        if not rows:
            out['meta']['failed'][lid] = now_iso
            out['meta']['errors'].append({'league': lid, 'error': last_err or 'empty'})
            if old:
                out['leagues'][lid] = old
            continue
        season_label = f'{season_used} 시즌' if season_used is not None else ''
        if lid == 'mlb':
            # MLB 응답은 6개 디비전 묶음(position 1~5) → 단일 MLB 표는 리그 전체 승률 순으로 다시 매긴다
            rows = sorted(rows, key=lambda x: (-(x.get('pct') or 0), -(x.get('w') or 0)))
            rows = [dict(r, rank=i + 1) for i, r in enumerate(rows)]
        if sport in ('baseball', 'basketball') and rows:
            lead = rows[0]
            for r in rows:
                if r.get('w') is not None and r.get('l') is not None and lead.get('w') is not None and lead.get('l') is not None:
                    r['gb'] = round(((lead['w'] - r['w']) + (r['l'] - lead['l'])) / 2, 1)
        entry = {'leagueId': lid, 'sport': sport, 'api_league': cfg['league'], 'season': season_used, 'season_label': season_label,
                 'updated_at': now_iso, 'rows': rows, 'n': len(rows)}
        if lid == 'nba':
            east = [r for r in rows if 'east' in str(r.get('group') or '').lower()]
            west = [r for r in rows if 'west' in str(r.get('group') or '').lower()]
            if east and west:
                for sub, subrows in (('nba_east', east), ('nba_west', west)):
                    e2 = dict(entry); e2['leagueId'] = sub; e2['rows'] = [dict(r, rank=i + 1) for i, r in enumerate(sorted(subrows, key=lambda x: (x.get('rank') or 999)))]
                    out['leagues'][sub] = e2
                out['meta']['fetched'].append(lid)
                continue
        out['leagues'][lid] = entry
        out['meta']['fetched'].append(lid)
    out['season_note'] = '무료 API 키 제공 최신 시즌 기준 · 시즌 표기는 각 표에 그대로 표시'
    log(f"[teamlook-sync] standings: fetched={out['meta']['fetched']} skipped={len(out['meta']['skipped'])} errors={out['meta']['errors'][:3]} calls={out['meta']['calls']}")
    return out


def sp_fb_get(path, key, cache_dir, cache_name):
    """SportsAPI Pro 축구 V2 1콜. 반환 (data, remaining, err)."""
    if cache_dir:
        p = os.path.join(cache_dir, cache_name)
        if not os.path.exists(p):
            return None, None, f'cache missing: {cache_name}'
        with open(p, encoding='utf-8') as fh:
            return json.load(fh), None, None
    url = SP_FB_BASE + path
    req = urllib.request.Request(url, headers={'x-api-key': key, 'Accept': 'application/json', 'User-Agent': WORKER_UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            rem = res.headers.get('x-ratelimit-remaining') or res.headers.get('x-ratelimit-requests-remaining')
            return json.loads(res.read().decode('utf-8')), (int(rem) if rem and str(rem).isdigit() else None), None
    except urllib.error.HTTPError as e:
        return None, None, f'http {e.code}'
    except Exception as e:  # noqa: BLE001
        return None, None, f'{type(e).__name__}: {e}'


def collect_football_sp_previews(matches, prev_payload, key, cache_dir, date_kst, now, now_iso):
    """v3.3.0 (14) — SportsAPI Pro 축구 V2 예정 경기 프리뷰.
    · /api/schedule/{date} 1콜로 오늘 예정 축구의 SP 경기 id 를 찾고(캐시 3시간)
      → /api/match/{id}/h2h · /pregame-form (경기 전 전용) 을 회당 최대 2콜 · 잔여 <= 6 중단
    · /predicted-lineups(예상 선발) 는 잔여가 넉넉할 때만(가드 통과 + 남은 예산) 추가로 부른다
    · ai-insights 는 종료 후 복기 전용(경기 전 403) → 종료 경기에서만 부른다(예산 남을 때)
    · 결과는 payload.previews[matchId] = {h2h:{home,away,draw}, form:{home:[W/D/L],away:[...],homePos,awayPos}, lineups:{home:[..],away:[..]}, source:'sportsapipro'}
    """
    meta = {'schema': PREVIEWS_SCHEMA, 'updated_at': now_iso, 'remaining': None, 'meta': {'calls': [], 'skipped': [], 'errors': [], 'fetched': []}, 'items': {}}
    prev = (prev_payload or {}).get('previews') if isinstance(prev_payload, dict) else None
    prev_items = (prev or {}).get('items') if isinstance((prev or {}).get('items'), dict) else {}
    prev_meta = (prev or {}).get('meta') if isinstance((prev or {}).get('meta'), dict) else {}
    prev_sched = prev_meta.get('schedule') if isinstance(prev_meta.get('schedule'), dict) else None
    remaining = to_int((prev or {}).get('remaining')) if isinstance(prev, dict) else None
    if remaining is None:
        sp_cache = (prev_payload or {}).get('sportpro') if isinstance(prev_payload, dict) else None
        remaining = to_int((sp_cache or {}).get('remaining')) if isinstance(sp_cache, dict) else None
    if isinstance(prev_payload, dict) and sp_quota_day_rolled(prev_payload.get('updated_at'), now):
        remaining = None  # 09:00 KST 리셋 뒤에는 어제 잔여를 버리고 첫 응답 헤더로 다시 계산
    items = {k: v for k, v in prev_items.items() if isinstance(v, dict)}
    meta['items'] = items
    now_ts = now.timestamp()
    if cache_dir or not key:
        return {'schema': PREVIEWS_SCHEMA, 'updated_at': now_iso, 'remaining': remaining, 'meta': meta['meta'], 'items': items}

    # 대상: 오늘·내일 예정 축구 주요 리그(우선) — SP 스케줄에서 경기 id 를 찾는다
    cands = [m for m in matches if m.get('sport') == 'football' and m.get('status') == 'upcoming' and m.get('api_id') is not None]
    cands.sort(key=lambda m: (0 if m.get('major') else 1, str(m.get('kickoff') or '')))
    cands = cands[:SP_FB_MAX_MATCHES]
    if not cands:
        return {'schema': PREVIEWS_SCHEMA, 'updated_at': now_iso, 'remaining': remaining, 'meta': meta['meta'], 'items': items}

    # 1) 스케줄 1콜 (3시간 캐시)
    sched_events = []
    need_sched = True
    if prev_sched and iso_epoch(prev_sched.get('fetched_at')) and (now_ts - iso_epoch(prev_sched.get('fetched_at'))) < 3 * 3600 and str(prev_sched.get('date')) == date_kst:
        sched_events = prev_sched.get('events') if isinstance(prev_sched.get('events'), list) else []
        need_sched = False
    if need_sched:
        if remaining is not None and remaining <= SP_MIN_REMAINING:
            meta['meta']['skipped'].append({'why': f'schedule quota guard remaining {remaining} <= {SP_MIN_REMAINING}'})
            return {'schema': PREVIEWS_SCHEMA, 'updated_at': now_iso, 'remaining': remaining, 'meta': meta['meta'], 'items': items}
        doc, rem, err = sp_fb_get(f'/api/schedule/{date_kst}', key, cache_dir, f'sp_fb_schedule_{date_kst}.json')
        meta['meta']['calls'].append({'path': f'schedule/{date_kst}', 'remaining': rem})
        if rem is not None:
            remaining = rem
        elif remaining is not None:
            remaining -= 1
        if err:
            meta['meta']['errors'].append({'path': 'schedule', 'error': err})
            return {'schema': PREVIEWS_SCHEMA, 'updated_at': now_iso, 'remaining': remaining, 'meta': meta['meta'], 'items': items}
        evs = doc.get('events') if isinstance(doc, dict) else None
        for e in evs or []:
            if not isinstance(e, dict):
                continue
            st = e.get('status') or {}
            sched_events.append({
                'id': to_int(e.get('id')), 'ts': to_int(e.get('startTimestamp')), 'st': str(st.get('type') or ''),
                'hk': str(((e.get('homeTeam') or {}).get('name')) or ''), 'ak': str(((e.get('awayTeam') or {}).get('name')) or ''),
            })
        prev_sched = {'date': date_kst, 'fetched_at': now.replace(microsecond=0).isoformat(), 'events': sched_events}

    call_budget = SP_FB_MAX_CALLS_PER_RUN
    for m in cands:
        mid = m['id']
        ko_ts = iso_epoch(m.get('kickoff'))
        sp_ev = None
        for e in sched_events:
            if e.get('st') not in ('notstarted', 'scheduled', ''):
                continue
            if ko_ts and e.get('ts') and abs(e['ts'] - ko_ts) > 36 * 3600:
                continue
            if sp_name_match(e.get('hk'), m.get('home')) and sp_name_match(e.get('ak'), m.get('away')):
                sp_ev = e
                break
        if not sp_ev or not sp_ev.get('id'):
            meta['meta']['skipped'].append({'id': mid, 'why': 'sp match not found'})
            continue
        old = items.get(mid)
        if old and iso_epoch(old.get('updated_at')) and (now_ts - iso_epoch(old.get('updated_at'))) < SP_FB_REFRESH_SEC:
            continue
        if call_budget <= 0 or (remaining is not None and remaining <= SP_MIN_REMAINING):
            meta['meta']['skipped'].append({'id': mid, 'why': f'quota/budget remaining {remaining}'})
            continue
        item = {'updated_at': now_iso, 'source': 'sportsapipro', 'sp_id': sp_ev['id']}
        # h2h
        doc, rem, err = sp_fb_get(f"/api/match/{sp_ev['id']}/h2h", key, cache_dir, f"sp_fb_h2h_{sp_ev['id']}.json")
        call_budget -= 1
        meta['meta']['calls'].append({'path': f"match/{sp_ev['id']}/h2h", 'remaining': rem})
        if rem is not None:
            remaining = rem
        elif remaining is not None:
            remaining -= 1
        if err:
            meta['meta']['errors'].append({'id': mid, 'path': 'h2h', 'error': err})
        else:
            duel = ((doc or {}).get('data') or {}).get('teamDuel') if isinstance(doc, dict) else None
            if isinstance(duel, dict):
                item['h2h'] = {'home': to_int(duel.get('homeWins')), 'away': to_int(duel.get('awayWins')), 'draw': to_int(duel.get('draws'))}
        # pregame-form
        if call_budget > 0 and not (remaining is not None and remaining <= SP_MIN_REMAINING):
            doc, rem, err = sp_fb_get(f"/api/match/{sp_ev['id']}/pregame-form", key, cache_dir, f"sp_fb_pregame_{sp_ev['id']}.json")
            call_budget -= 1
            meta['meta']['calls'].append({'path': f"match/{sp_ev['id']}/pregame-form", 'remaining': rem})
            if rem is not None:
                remaining = rem
            elif remaining is not None:
                remaining -= 1
            if err:
                meta['meta']['errors'].append({'id': mid, 'path': 'pregame-form', 'error': err})
            else:
                d2 = (doc or {}).get('data') if isinstance(doc, dict) else None
                if isinstance(d2, dict):
                    form = {}
                    for side in ('home', 'away'):
                        sd = d2.get(f'{side}Team') or {}
                        form[side] = [str(x).upper() for x in (sd.get('form') or []) if str(x).strip()][:10]
                        form[f'{side}Pos'] = to_int(sd.get('position'))
                        form[f'{side}Pts'] = str(sd.get('value') or '')
                    item['form'] = form
        # predicted-lineups — 공식 발표 전 예상 선발(예산 남을 때만)
        if call_budget > 0 and not (remaining is not None and remaining <= SP_MIN_REMAINING):
            doc, rem, err = sp_fb_get(f"/api/match/{sp_ev['id']}/predicted-lineups", key, cache_dir, f"sp_fb_lineups_{sp_ev['id']}.json")
            call_budget -= 1
            meta['meta']['calls'].append({'path': f"match/{sp_ev['id']}/predicted-lineups", 'remaining': rem})
            if rem is not None:
                remaining = rem
            elif remaining is not None:
                remaining -= 1
            if not err:
                d3 = (doc or {}).get('data') if isinstance(doc, dict) else None
                if isinstance(d3, dict):
                    lu = {}
                    for side in ('home', 'away'):
                        plist = ((d3.get(side) or {}).get('players')) or []
                        names = []
                        for p in plist[:11]:
                            nm = ((p or {}).get('player') or {}).get('shortName') or ((p or {}).get('player') or {}).get('name') or ''
                            if nm:
                                names.append(str(nm))
                        lu[side] = names
                    item['lineups'] = lu
                    item['lineups_confirmed'] = bool(d3.get('confirmed'))
        if item.get('h2h') or item.get('form') or item.get('lineups'):
            items[mid] = item
            meta['meta']['fetched'].append(mid)
            log(f"[teamlook-sync] sp football preview {mid}: h2h={'h2h' in item} form={'form' in item} lineups={'lineups' in item} remaining={remaining}")
        if remaining is not None and remaining <= SP_MIN_REMAINING:
            break
    out_meta = dict(meta['meta'])
    out_meta['schedule'] = prev_sched
    return {'schema': PREVIEWS_SCHEMA, 'updated_at': now_iso, 'remaining': remaining, 'meta': out_meta, 'items': items}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache-dir', default='')
    ap.add_argument('--out', default=DEFAULT_OUT)
    ap.add_argument('--date', default='')
    ap.add_argument('--force-write', action='store_true')
    ap.add_argument('--relocalize', action='store_true', help='기존 live_matches.json 을 팀 한글 사전으로 변환만 한다(API 호출 0)')
    ap.add_argument('--worker-url', default=WORKER_URL_DEFAULT, help='Cloudflare Worker URL (detail_index·직전 스냅샷 조회 · API-Sports 호출 아님)')
    ap.add_argument('--no-details', action='store_true', help='농구 상세(팀·선수 통계) 수집 건너뛰기')
    ap.add_argument('--no-firsts', action='store_true', help='농구 득점 기록(첫 득점·첫 3점·첫 자유투) 수집 건너뛰기')
    args = ap.parse_args()

    load_team_ko()
    logo_n = load_logo_overrides()
    log(f'[teamlook-sync] logo overrides loaded: {logo_n} (scripts/logo_overrides.json)')
    if args.relocalize:
        return relocalize_existing(args.out)

    now = datetime.now(KST)
    date_kst = args.date or now.strftime('%Y-%m-%d')
    key = os.environ.get('API_SPORTS_KEY', '')
    if not args.cache_dir and not key:
        log('[teamlook-sync] API_SPORTS_KEY missing — 기존 JSON 유지')
        return 1

    prev = load_prev_payload(args.out, args.worker_url, args.cache_dir)
    prev_same_day = prev if (prev and prev.get('date_kst') == date_kst) else None
    prev_future = (prev or {}).get('future') if isinstance(prev, dict) else None
    prev_standings = (prev or {}).get('standings') if isinstance(prev, dict) else None

    all_matches = []
    per_sport = {}
    quota = {}
    calls_ok = 0
    # v3.3.0 — Worker v1.5.0 종목별 독립 쿼터 가드와 짝: 같은 UTC 날짜 안에서 잔여 <= 6 인 종목은 이번 실행에서 호출하지 않는다
    #   (농구 잔여 6 이어도 축구·배구·야구는 계속 갱신 · 09:00 KST(00:00 UTC) 리셋으로 UTC 날짜가 바뀌면 자동 재개)
    STOP_REMAINING = 6
    prev_quota = (prev or {}).get('quota') if isinstance((prev or {}).get('quota'), dict) else {}
    prev_utc = None
    if prev and prev.get('updated_at'):
        try:
            prev_utc = datetime.fromisoformat(str(prev['updated_at'])).astimezone(timezone.utc).strftime('%Y-%m-%d')
        except ValueError:
            prev_utc = None
    now_utc = now.astimezone(timezone.utc).strftime('%Y-%m-%d')
    quota_guided = prev_utc == now_utc
    for sport in SPORTS:
        prev_rem = to_int((prev_quota.get(sport) or {}).get('remaining')) if isinstance(prev_quota.get(sport), dict) else None
        if quota_guided and prev_rem is not None and prev_rem <= STOP_REMAINING:
            info = {'ok': False, 'selected': 0, 'results': 0, 'remaining': prev_rem,
                    'error': f'quota guard: remaining {prev_rem} <= {STOP_REMAINING} → 이번 실행 건너뜀', 'skipped_quota': True}
            kept = [m for m in (prev_same_day.get('matches', []) if prev_same_day else []) if m.get('sport') == sport]
            all_matches.extend(kept)
            info['kept_previous'] = len(kept)
            per_sport[sport] = info
            quota[sport] = {'remaining': prev_rem, 'limit': 100, 'calls_this_run': 0}
            log(f"[teamlook-sync] {sport}: quota guard skip (remaining {prev_rem} <= {STOP_REMAINING}) — kept {len(kept)}")
            continue
        data, rem, err = fetch_sport(sport, date_kst, key, args.cache_dir)
        info = {'ok': False, 'selected': 0, 'results': 0, 'remaining': rem, 'error': err or ''}
        matches = []
        if data is not None and isinstance(data.get('response'), list):
            errors = data.get('errors')
            if errors and (isinstance(errors, dict) and len(errors) > 0 or isinstance(errors, list) and len(errors) > 0):
                info['error'] = json.dumps(errors, ensure_ascii=False)[:200]
            else:
                calls_ok += 1
                norm = NORM[sport]
                raw = data.get('response') or []
                info['results'] = len(raw)
                for x in raw:
                    try:
                        m = norm(x, date_kst)
                    except Exception as e:  # noqa: BLE001
                        log(f'[teamlook-sync] {sport} normalize error: {e}')
                        m = None
                    if not m or not m.get('kickoff'):
                        continue
                    if not safe_text(m):
                        continue
                    if m['status'] == 'upcoming':
                        # 시각 미정(00:00) 등 이미 3시간 이상 지난 '예정' 경기는 버린다
                        try:
                            ko = datetime.fromisoformat(m['kickoff'])
                            if (now - ko).total_seconds() > 3 * 3600:
                                continue
                        except ValueError:
                            pass
                    matches.append(m)
                picked = select_matches(matches)
                info['ok'] = True
                info['selected'] = len(picked)
                all_matches.extend(picked)
        if not info['ok'] and prev_same_day:
            # 실패한 종목은오늘 자 기존 유효 데이터 유지
            kept = [m for m in prev_same_day.get('matches', []) if m.get('sport') == sport]
            all_matches.extend(kept)
            info['kept_previous'] = len(kept)
        per_sport[sport] = info
        quota[sport] = {'remaining': rem, 'limit': 100, 'calls_this_run': 0 if args.cache_dir else 1}
        log(f"[teamlook-sync] {sport}: ok={info['ok']} results={info['results']} selected={info['selected']} remaining={rem} err={info['error'] or '-'}")

    # v3.3.0 — (5) 내일(D+1)·다가오는 날짜(D+2~D+3) 예정 경기 수집 (여유 잔여 가드 · 날짜별 캐시 · 회당 4콜 상한)
    #   · 오늘 matches 와 분리해 payload.matches_future 로 싣는다 (아카이브·푸시·오늘 피드는 오늘 경기만)
    future_block = collect_future_matches(date_kst, key, args.cache_dir, quota, prev_future, now, have_ids={m['id'] for m in all_matches})
    future_matches = []
    for _d in (future_block.get('dates') or {}).values():
        for _ent in (_d or {}).values():
            for _m in (_ent or {}).get('matches') or []:
                future_matches.append(_m)
    log(f"[teamlook-sync] future dates: added={len(future_matches)} calls={len(future_block['meta']['calls'])} skipped={len(future_block['meta']['skipped'])}")
    counts = {s: sum(1 for m in all_matches if m['sport'] == s) for s in SPORTS}
    counts['total'] = len(all_matches)
    counts['future'] = len(future_matches)

    if not all_matches:
        log('[teamlook-sync] 수집 결과 0경기 — 기존 JSON 유지 (덮어쓰지 않음)')
        return 0 if prev else 1

    now_iso = now.replace(microsecond=0).isoformat()

    # v3.2.9 — 농구 주요 리그 상세 수집 (LIVE 포함 전면 개방 · SportsAPI Pro 1순위 → API-Sports 보조)
    #   1) SportsAPI Pro: incidents(첫 득점·첫 3점·첫 자유투 + 득점 흐름) + statistics(팀 스탯) + lineups(선발·벤치 박스스코어)
    #      → LIVE·종료 모두 상세(detail:{matchId})를 만든다(0원 · 진행 중 10분 쿨다운 · 팀 스탯/라인업 30분 간격).
    #   2) API-Sports(유료·무료 쿼터 소모): 종료 경기 중 위에서 아직 상세를 못 채운 경기만, 잔여 > DETAIL_MIN_REMAINING(10) 일 때.
    #   GitHub Actions 러너에서만 API-Sports 를 호출한다(Cloudflare Worker 직접 호출 금지).
    details = {}
    detail_meta = {'fetched': [], 'skipped': [], 'errors': [], 'calls': 0, 'remaining_after': None, 'index_size': 0}
    firsts_meta = None
    if not args.no_details:
        worker_url = '' if args.cache_dir else args.worker_url
        index = fetch_detail_index(worker_url)
        detail_meta['index_size'] = len(index) if isinstance(index, dict) else 0
        sp_key = os.environ.get('SPORTSAPIPRO_KEY', '')
        if not args.no_firsts:
            if not sp_key:
                log('[teamlook-sync] SPORTSAPIPRO_KEY missing — SportsAPI Pro 상세 수집 건너뜀(기존 데이터 유지)')
            else:
                details, firsts_meta = collect_basketball_sp_details(all_matches, details, prev, worker_url, sp_key, args.cache_dir, date_kst, now, now_iso, index)
                log(f"[teamlook-sync] sp detail: matched={firsts_meta['matched']} fetched={firsts_meta['fetched']} calls={firsts_meta['calls']} "
                    f"remaining_after={firsts_meta['remaining_after']} skipped={len(firsts_meta['skipped'])} unmatched={len(firsts_meta['unmatched'])} errors={firsts_meta['errors'][:3]}")
                per_sport.setdefault('basketball', {})['sp_detail_calls'] = firsts_meta.get('calls', 0)
                per_sport.setdefault('basketball', {})['sp_detail_fetched'] = len(firsts_meta.get('fetched') or [])
        bb_remaining = (quota.get('basketball') or {}).get('remaining')
        api_details, detail_meta = collect_basketball_details(all_matches, bb_remaining, key, args.cache_dir, index, now, now_iso, have=set(details.keys()))
        if api_details:
            details.update(api_details)
        actual = detail_meta.get('remaining_after')
        if actual is not None:
            quota.setdefault('basketball', {})['remaining'] = actual
            per_sport.setdefault('basketball', {})['remaining'] = actual
        per_sport.setdefault('basketball', {})['detail_calls'] = detail_meta.get('calls', 0)
        per_sport.setdefault('basketball', {})['detail_fetched'] = len(details)
        quota.setdefault('basketball', {})['calls_this_run'] = (quota.get('basketball', {}).get('calls_this_run') or 0) + detail_meta.get('calls', 0)
        log(f"[teamlook-sync] details: fetched={detail_meta['fetched']} calls={detail_meta['calls']} skipped={len(detail_meta['skipped'])} remaining_after={actual} errors={detail_meta['errors'][:3]}")

    # v3.3.0 — (8) 공식 /standings 순위표 + (14) SportsAPI Pro 축구 V2 프리뷰
    standings_block = collect_standings(prev_standings, quota, key, args.cache_dir, date_kst, now, now_iso)
    previews_block = collect_football_sp_previews(all_matches, prev, os.environ.get('SPORTSAPIPRO_KEY', ''), args.cache_dir, date_kst, now, now_iso)
    payload = {
        'schema': SCHEMA,
        'source': SOURCE,
        'is_real': True,
        'date_kst': date_kst,
        'updated_at': now_iso,
        'counts': counts,
        'quota': quota,
        'sports': per_sport,
        'team_ko_version': TEAM_KO_VERSION,
        'detail_meta': detail_meta,
        'future': future_block,
        'standings': standings_block,
        'previews': previews_block,
        'matches': all_matches,
        'matches_future': future_matches,
    }
    if details:
        payload['details'] = details
    if firsts_meta is not None:
        payload['sportpro'] = {
            'schema': SPORTPRO_SCHEMA,
            'updated_at': now_iso,
            'remaining': firsts_meta.get('remaining_after'),
            'schedules': firsts_meta.get('schedules') or {},
            'meta': {
                'fetched': firsts_meta.get('fetched') or [],
                'matched': firsts_meta.get('matched') or 0,
                'unmatched': firsts_meta.get('unmatched') or [],
                'calls': firsts_meta.get('calls') or 0,
                'errors': (firsts_meta.get('errors') or [])[:5],
                'skipped': (firsts_meta.get('skipped') or [])[:16],
                'schedule_fetched': (firsts_meta.get('schedule_meta') or {}).get('fetched') or [],
                'schedule_calls': (firsts_meta.get('schedule_meta') or {}).get('calls') or 0,
            },
        }
    if BANNED_RE.search(json.dumps({k: v for k, v in payload.items() if k not in ('matches', 'matches_future', 'details')}, ensure_ascii=False)):
        log('[teamlook-sync] 금지 용어 감지 — 저장 중단')
        return 1
    text = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    # v3.1.6 — updated_at 은 '이번 수집 시각'이어야 한다(Worker 스마트 갱신 간격 판단 기준).
    #   GitHub Actions 는 더 이상 커밋하지 않으므로 변경 없음 생략 없이 항상 새 updated_at 으로 저장한다.
    out_dir = os.path.dirname(os.path.abspath(args.out))
    os.makedirs(out_dir, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.live_matches_', suffix='.json', dir=out_dir)
    with os.fdopen(fd, 'w', encoding='utf-8') as fh:
        fh.write(text)
    os.replace(tmp, args.out)
    try:
        os.chmod(args.out, 0o644)
    except OSError:
        pass
    log(f"[teamlook-sync] saved {args.out} · total={counts['total']} ({', '.join(f'{s}={counts[s]}' for s in SPORTS)}) · updated_at={payload['updated_at']}")
    return 0


if __name__ == '__main__':
    sys.exit(main())
