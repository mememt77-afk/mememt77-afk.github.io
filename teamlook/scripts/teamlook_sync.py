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
import subprocess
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

SPORTS = ['football', 'basketball', 'volleyball', 'baseball', 'hockey']
SPORT_CODE = {'football': 'fbl', 'basketball': 'bkb', 'volleyball': 'vbl', 'baseball': 'bsb', 'hockey': 'hky'}


# ── v3.4.0 (2026-12-30) 유료 API 게이트 — 기본 OFF(0원 소스만 사용) ─────────────────────────
#   · API_SPORTS_ENABLED=true 일 때만 API-Sports 4종목 호출 (기본 false → 호출 0회 · 정지 재시도 0회)
#   · SPORTSAPIPRO_LIVE_ENABLED=true 일 때만 SportsAPI Pro 호출 (출시/유료 전환용 플러그 · 기본 false)
#   · --cache-dir 오프라인 픽스처(로컬 테스트)는 API-Sports 응답이 입력이므로 예외로 동작한다

def env_flag(name, default=False):
    v = str(os.environ.get(name, '')).strip().lower()
    if not v:
        return default
    return v in ('1', 'true', 'yes', 'on')


def api_sports_enabled():
    return env_flag('API_SPORTS_ENABLED', False)


def sportspipro_enabled():
    return env_flag('SPORTSAPIPRO_LIVE_ENABLED', False)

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
TEAM_KO_LEAGUE = {}   # v3.3.4 — 리그 조건 분기(league_id → {정규화 원문: (정식명, 짧은표기)}) · 예: 배구 남자부 'KB Stars' = 의정부 KB손해보험 스타즈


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
    global TEAM_KO, TEAM_KO_VERSION, TEAM_KO_LOOSE, TEAM_KO_COMPACT, TEAM_KO_LEAGUE
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'team_ko.json')
    try:
        with open(p, encoding='utf-8') as fh:
            d = json.load(fh)
        TEAM_KO = {norm_team_key(k): (str(v[0]), str(v[1] if len(v) > 1 and v[1] else v[0])) for k, v in (d.get('teams') or {}).items()}
        TEAM_KO_LEAGUE = {}
        for lid, kv in (d.get('league_overrides') or {}).items():
            if isinstance(kv, dict):
                TEAM_KO_LEAGUE[str(lid)] = {norm_team_key(k): (str(v[0]), str(v[1] if len(v) > 1 and v[1] else v[0])) for k, v in kv.items()}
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
        TEAM_KO_LEAGUE = {}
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


def team_ko_league(raw_name, league_id):
    """v3.3.4 — 리그 조건 분기 사전(league_overrides) 우선 조회. 없으면 None."""
    if not league_id:
        return None
    kv = TEAM_KO_LEAGUE.get(str(league_id))
    if not kv:
        return None
    v = kv.get(norm_team_key(raw_name))
    if v:
        return v
    lk = loose_team_key(raw_name)
    for k in kv:
        if loose_team_key(k) == lk and lk:
            return kv[k]
    return None


def team_ko_lookup(raw_name, league_id=None):
    """영문 원문 → (정식 한글명, 짧은 표기). 사전에 없거나 이미 한글이면 None."""
    if has_hangul_str(raw_name):
        return None
    if league_id:
        ov = team_ko_league(raw_name, league_id)
        if ov:
            return ov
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

def apply_team_ko_to_match(m):
    """v3.3.4 — 저장된 경기의 팀 한글명을 현재 사전(리그 조건 분기 포함)으로 다시 적용한다(API 호출 0).
    예: 배구 남자부 'KB Stars'(api-vbl-l151) → 의정부 KB손해보험 스타즈 (WKBL 'KB Stars' → 청주 KB 스타즈는 그대로)."""
    if not isinstance(m, dict):
        return False
    lid = str(m.get('league_id') or '')
    changed = False
    for side in ('home', 'away'):
        t = m.get(side)
        if not isinstance(t, dict):
            continue
        raw = str(t.get('name_raw') or '').strip()
        if not raw:
            continue
        ko = team_ko_lookup(raw, lid)
        if not ko:
            continue
        if t.get('name') != ko[0] or t.get('short') != ko[1]:
            t['name'] = ko[0]
            t['short'] = ko[1]
            t['badge'] = team_badge(ko[1] or ko[0])
            changed = True
    return changed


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
        1: ('mlb', 'MLB', True),
        2: ('npb', 'NPB', True),
        5: ('kbo', 'KBO', True),
        6: (None, '호주 야구리그', True),
        11: (None, '도미니카 리그', True),
        22: (None, '멕시코 퍼시픽 리그', True),
        25: (None, '푸에르토리코 리그', True),
        31: (None, '베네수엘라 리그', True),
        49: (None, '콜롬비아 프로야구', False),
    },
}

# v3.3.8 — 허용 리그 Allowlist: 국내 정규 4대 리그 + 세계 최상위 메이저만 수집·노출한다.
#   · 축구 K리그1·2 · EPL · 라리가 · 분데스리가 · 세리에A · 리그1 · UEFA 챔피언스리그 · UEFA 유로파리그
#   · 농구 KBL · WKBL · NBA / 배구 V리그 남자부 · 여자부 / 야구 KBO · MLB · NPB
#   · 그 밖의 잡리그·2부·컵대회·윈터리그는 수집 단계에서 버린다 (API 호출 0 추가 · 저장 용량 절감)
ALLOWED_LEAGUE_IDS = {
    'football': {'kleague1', 'kleague2', 'epl', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'api-fbl-l2', 'api-fbl-l3'},
    'basketball': {'kbl', 'wkbl', 'nba'},
    'volleyball': {'api-vbl-l151', 'api-vbl-l152'},
    'baseball': {'kbo', 'mlb', 'npb', 'api-bsb-l1', 'api-bsb-l2', 'api-bsb-l5'},
    # v3.3.26 — 아이스하키는 NHL 하나만 (SHL·Liiga·KHL·AHL·Asia League 등 다른 나라 하키 전부 제외)
    'hockey': {'nhl'},
}
ALLOWED_LEAGUE_NAMES = {
    'football': {'k리그1', 'k리그2', 'epl', '라리가', '분데스리가', '세리에a', '리그1', 'uefa 챔피언스리그', 'uefa 유로파리그'},
    'basketball': {'kbl', 'wkbl', 'nba'},
    'volleyball': {'v리그 남자부', 'v리그 여자부'},
    'baseball': {'kbo', 'mlb', 'npb', 'kbo 리그'},
    'hockey': {'nhl'},
}


def is_allowed_league(sport, league_id, league_name=''):
    """v3.3.8 — 허용 리그(Allowlist)만 통과. 잡리그·2부·컵대회·윈터리그는 제외."""
    lid = str(league_id or '').strip()
    if lid in ALLOWED_LEAGUE_IDS.get(sport, ()):
        return True
    nm = re.sub(r'\s+', ' ', str(league_name or '')).strip().lower()
    return bool(nm) and nm in ALLOWED_LEAGUE_NAMES.get(sport, ())


def is_allowed_match(m):
    if not isinstance(m, dict):
        return False
    return is_allowed_league(m.get('sport'), m.get('league_id'), m.get('league') or m.get('league_raw'))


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


def team_obj(sport, t, league_id=None):
    tid = f"api-{SPORT_CODE[sport]}-t{t.get('id')}"
    raw_name = re.sub(r'\s+', ' ', str(t.get('name') or '').strip())
    raw_short = team_short(raw_name)
    ko = team_ko_lookup(raw_name, league_id)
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
    league_id, league_ko, major = league_info('basketball', lg)
    home = team_obj('basketball', teams.get('home') or {}, league_id)
    away = team_obj('basketball', teams.get('away') or {}, league_id)
    if not home['name'] or not away['name']:
        return None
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
    league_id, league_ko, major = league_info('volleyball', lg)
    home = team_obj('volleyball', teams.get('home') or {}, league_id)
    away = team_obj('volleyball', teams.get('away') or {}, league_id)
    if not home['name'] or not away['name']:
        return None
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

# ── v3.3.2 ─ 리그 공식 순위표 15개 표 — 0원 공개 데이터 전용 (API-Sports / SportsAPI Pro 호출 0회) ──
#   · ESPN 공개 순위 JSON (EPL·라리가·분데스리가·세리에A·리그1·NBA 동/서부·MLB) → 2026 / 2026-27 시즌
#   · K리그 공식 팀순위 JSON (K리그1·2) · KBO 공식 팀순위 · KBL 공식 API · WKBL 공식 AJAX · KOVO 공식 API (V리그 남·여)
#   · 경기 종료(upcoming/live → finished) 가 감지되면 그 리그 표만 TTL(20h)을 무시하고 즉시 0원 재수집한다.
STANDINGS_SCHEMA = 'teamlook-standings-v1'
STANDINGS_GENERATOR = 'teamlook-public-standings-v332'
STANDINGS_REFRESH_SEC = 20 * 3600
STANDINGS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
ESPN_STANDINGS_BASE = 'https://site.api.espn.com/apis/v2/sports/'
ESPN_SCOREBOARD_BASE = 'https://site.api.espn.com/apis/site/v2/sports/'
KLEAGUE_RANK_URL = 'https://www.kleague.com/record/teamRank.do?leagueId={lid}'
KBO_RANK_URL = 'https://www.koreabaseball.com/Record/TeamRank/TeamRank.aspx'
KBL_RANK_URL = 'https://api.kbl.or.kr/league/rank/team'
KBL_SEASON_URL = 'https://api.kbl.or.kr/season/list'
WKBL_RANK_URL = 'https://www.wkbl.or.kr/game/team_rank.asp'
WKBL_AJAX_URL = 'https://www.wkbl.or.kr/game/ajax/ajax_team_rank.asp'
KOVO_SEASON_URL = 'https://user-api.kovo.co.kr/main/game/season'
KOVO_SEASON_LIST_URL = 'https://user-api.kovo.co.kr/stat/season-list?gcode={gcode}'
KOVO_RANK_URL = 'https://user-api.kovo.co.kr/stat/league/team-rank'

# ESPN 순위표 설정 (표 id → ESPN 경로·시즌). NBA 는 동부·서부 2개 표(nba_east / nba_west), MLB 는 AL·NL 30팀을 합산 정렬한 1개 표.
ESPN_STANDINGS = {
    'epl': {'sport': 'football', 'path': 'soccer/eng.1', 'season': '2026-27', 'label': '2026-27 시즌'},
    'laliga': {'sport': 'football', 'path': 'soccer/esp.1', 'season': '2026-27', 'label': '2026-27 시즌'},
    'bundesliga': {'sport': 'football', 'path': 'soccer/ger.1', 'season': '2026-27', 'label': '2026-27 시즌'},
    'seriea': {'sport': 'football', 'path': 'soccer/ita.1', 'season': '2026-27', 'label': '2026-27 시즌'},
    'ligue1': {'sport': 'football', 'path': 'soccer/fra.1', 'season': '2026-27', 'label': '2026-27 시즌'},
    'nba': {'sport': 'basketball', 'path': 'basketball/nba', 'season': '2026-27', 'label': '2026-27 시즌'},
    'mlb': {'sport': 'baseball', 'path': 'baseball/mlb', 'season': '2026', 'label': '2026 시즌'},
    # v3.3.26 — NHL 동부·서부 콘퍼런스 (ESPN hockey/nhl children · 경기·승·패·연장패·승점)
    'nhl': {'sport': 'hockey', 'path': 'hockey/nhl', 'season': '2026-27', 'label': '2026-27 시즌'},
}

STANDINGS_TABLES = ['kleague1', 'kleague2', 'epl', 'laliga', 'bundesliga', 'seriea', 'ligue1',
                    'kbl', 'wkbl', 'nba_east', 'nba_west', 'vleague_m', 'vleague_w', 'kbo', 'mlb', 'nhl_east', 'nhl_west']
STANDINGS_SPORT_OF_TABLE = {
    'kleague1': 'football', 'kleague2': 'football', 'epl': 'football', 'laliga': 'football', 'bundesliga': 'football',
    'seriea': 'football', 'ligue1': 'football', 'kbl': 'basketball', 'wkbl': 'basketball', 'nba_east': 'basketball',
    'nba_west': 'basketball', 'vleague_m': 'volleyball', 'vleague_w': 'volleyball', 'kbo': 'baseball', 'mlb': 'baseball',
    'nhl_east': 'hockey', 'nhl_west': 'hockey',
}
# 앱 league_id → 순위표 표 id (경기 종료 트리거에서 "그 리그 표만 즉시 재수집" 매핑)
STANDINGS_TABLES_BY_LEAGUE = {
    'kleague1': ['kleague1'], 'kleague2': ['kleague2'], 'epl': ['epl'], 'laliga': ['laliga'], 'bundesliga': ['bundesliga'],
    'seriea': ['seriea'], 'ligue1': ['ligue1'], 'kbl': ['kbl'], 'wkbl': ['wkbl'], 'nba': ['nba_east', 'nba_west'],
    'vleague_m': ['vleague_m'], 'vleague_w': ['vleague_w'], 'kbo': ['kbo'], 'mlb': ['mlb'],
    'nhl': ['nhl_east', 'nhl_west'],
}

# K리그 공식 팀순위 JSON teamId → (정식 한글명, 짧은 표기)
KLEAGUE_LEAGUES = {
    'kleague1': {'lid': 1, 'season': '2026', 'label': '2026 시즌'},
    'kleague2': {'lid': 2, 'season': '2026', 'label': '2026 시즌'},
}
KLEAGUE_TEAM_META = {
    'K09': ('FC서울', 'FC서울'), 'K10': ('대전 하나시티즌', '대전'), 'K01': ('울산 HD', '울산'), 'K21': ('강원 FC', '강원'),
    'K05': ('전북 현대', '전북'), 'K18': ('인천 유나이티드', '인천'), 'K04': ('제주 SK', '제주'), 'K27': ('안양', '안양'),
    'K03': ('포항 스틸러스', '포항'), 'K35': ('김천 상무', '김천'), 'K26': ('부천 FC 1995', '부천'), 'K22': ('광주 FC', '광주'),
    'K02': ('수원 삼성', '수원삼성'), 'K29': ('수원 FC', '수원FC'), 'K31': ('서울 이랜드', '서울E'), 'K17': ('대구 FC', '대구'),
    'K39': ('화성 FC', '화성'), 'K06': ('부산 아이파크', '부산'), 'K34': ('충남 아산', '충남아산'), 'K36': ('김포 FC', '김포'),
    'K08': ('성남 FC', '성남'), 'K20': ('경남 FC', '경남'), 'K40': ('파주 시민축구단', '파주'), 'K38': ('천안 시티', '천안'),
    'K37': ('충북 청주', '충북청주'), 'K42': ('용인 FC', '용인'), 'K32': ('안산 그리너스', '안산'),
    'K07': ('전남 드래곤즈', '전남'), 'K41': ('김해 FC', '김해'),
}
# K리그 공식 팀순위 teamId → 기존 한글 표기 후보(이전 순위표·경기 기록에서 teamId·로고를 이어받기 위한 별칭)
KLEAGUE_TEAM_ALIASES = {
    'K10': ('대전 하나 시티즌',), 'K04': ('제주 유나이티드',), 'K34': ('아산 무궁화',), 'K37': ('청주 FC',),
}
# KBO 공식 팀순위 팀명(약칭) → (정식 한글명, 짧은 표기)
KBO_TEAM_META = {
    '삼성': ('삼성 라이온즈', '삼성'), 'KT': ('KT 위즈', 'KT'), 'KIA': ('KIA 타이거즈', 'KIA'), 'LG': ('LG 트윈스', 'LG'),
    '두산': ('두산 베어스', '두산'), 'SSG': ('SSG 랜더스', 'SSG'), '롯데': ('롯데 자이언츠', '롯데'),
    'NC': ('NC 다이노스', 'NC'), '한화': ('한화 이글스', '한화'), '키움': ('키움 히어로즈', '키움'),
}
# KBL 공식 API tcode → (정식 한글명, 짧은 표기)
KBL_TEAM_META = {
    '70': ('안양 정관장 레드부스터스', '안양 정관장'), '35': ('서울 삼성 썬더스', '서울 삼성'),
    '64': ('대구 한국가스공사 페가수스', '한국가스공사'), '55': ('서울 SK 나이츠', '서울 SK'),
    '50': ('창원 LG 세이커스', '창원 LG'), '66': ('고양 소노 스카이거너스', '고양 소노'),
    '16': ('원주 DB 프로미', '원주 DB'), '06': ('수원 KT 소닉붐', '수원 KT'),
    '60': ('부산 KCC 이지스', '부산 KCC'), '10': ('울산 현대모비스 피버스', '현대모비스'),
}
# v3.3.10 — KBL 10개 구단 공식 엠블럼(KBL 공식 홈페이지 ico.css 자산 · 2026-12-30 HTTP 200 실측)
KBL_TEAM_LOGOS = {
    '70': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-kgc.svg',
    '35': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-ss.svg',
    '64': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-pega.svg',
    '55': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-sk.svg',
    '50': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-lg.svg',
    '66': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-sono.svg',
    '16': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-db.svg',
    '06': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-kt.svg',
    '60': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-kcc.svg',
    '10': 'https://www.kbl.or.kr/assets/img/ico/logo/ic-hd.svg',
}
# v3.3.10 — KOVO 14개 구단 공식 엠블럼(KOVO 공식 CDN · 2026-12-30 HTTP 200 실측)
KOVO_TEAM_LOGOS = {
    '1001': 'https://cdn.kovo.co.kr/emblems/jumbos.svg',
    '1002': 'https://cdn.kovo.co.kr/emblems/bluefangs.svg',
    '1004': 'https://cdn.kovo.co.kr/emblems/stars.svg',
    '1005': 'https://cdn.kovo.co.kr/emblems/skywalkers.svg',
    '1006': 'https://cdn.kovo.co.kr/emblems/vixtorm.svg',
    '1008': 'https://cdn.kovo.co.kr/emblems/okman.svg',
    '1009': 'https://cdn.kovo.co.kr/emblems/wooriwon.svg',
    '2001': 'https://cdn.kovo.co.kr/emblems/hillstate.svg',
    '2002': 'https://cdn.kovo.co.kr/emblems/hipass.svg',
    '2003': 'https://cdn.kovo.co.kr/emblems/redsparks.svg',
    '2004': 'https://cdn.kovo.co.kr/emblems/pinkspiders.svg',
    '2005': 'https://cdn.kovo.co.kr/emblems/kixx.svg',
    '2006': 'https://cdn.kovo.co.kr/emblems/altos.svg',
    '2008': 'https://cdn.kovo.co.kr/emblems/soopers.svg',
}
# WKBL 팀 코드(teamlogo_XX.png) → (정식 한글명, 짧은 표기)
WKBL_TEAM_META = {
    '01': ('청주 KB 스타즈', '청주 KB'), '03': ('용인 삼성생명 블루밍스', '삼성생명'), '07': ('인천 신한은행 에스버드', '신한은행'),
    '05': ('아산 우리은행', '우리은행'), '11': ('부산 BNK 썸', '부산 BNK'), '09': ('부천 하나은행', '하나은행'),
}
# KOVO 공식 API tcode → (정식 한글명, 짧은 표기)
KOVO_TEAM_META = {
    '1006': ('한국전력', '한국전력'), '1001': ('인천 대한항공 점보스', '대한항공'), '1002': ('대전 삼성화재', '삼성화재'),
    '1005': ('현대캐피탈 스카이워커스', '현대캐피탈'), '1009': ('서울 우리카드 위비', '우리카드'),
    '1008': ('안산 OK저축은행', 'OK저축은행'), '1004': ('의정부 KB손해보험 스타즈', 'KB손해보험'),
    '2002': ('김천 한국도로공사', '도로공사'), '2005': ('서울 GS칼텍스', 'GS칼텍스'), '2006': ('IBK기업은행', 'IBK기업은행'),
    '2001': ('수원 현대건설 힐스테이트', '현대건설'), '2004': ('인천 흥국생명', '흥국생명'), '2003': ('대전 정관장', '정관장'),
    '2008': ('SOOP 수퍼스', 'SOOP'),
}
KOVO_TEAM_ALIASES = {
    '1004': ('청주 KB 스타즈',), '2002': ('한국도로공사',), '2001': ('수원 현대건설',), '2003': ('대전 정관장 레드스파크스',),
}
# 한도 정지 종목 0원 보완용 ESPN 공개 스코어보드 (API-Sports / SportsAPI Pro 호출 0회)
ESPN_SCOREBOARD = {
    'basketball': [
        {'league_id': 'nba', 'path': 'basketball/nba', 'league': 'NBA', 'league_raw': 'NBA', 'country': '미국', 'country_raw': 'USA'},
    ],
    'football': [
        {'league_id': 'epl', 'path': 'soccer/eng.1', 'league': 'EPL', 'league_raw': 'English Premier League', 'country': '잉글랜드', 'country_raw': 'England'},
        {'league_id': 'laliga', 'path': 'soccer/esp.1', 'league': '라리가', 'league_raw': 'Spanish LALIGA', 'country': '스페인', 'country_raw': 'Spain'},
        {'league_id': 'bundesliga', 'path': 'soccer/ger.1', 'league': '분데스리가', 'league_raw': 'German Bundesliga', 'country': '독일', 'country_raw': 'Germany'},
        {'league_id': 'seriea', 'path': 'soccer/ita.1', 'league': '세리에A', 'league_raw': 'Italian Serie A', 'country': '이탈리아', 'country_raw': 'Italy'},
        {'league_id': 'ligue1', 'path': 'soccer/fra.1', 'league': '리그1', 'league_raw': 'French Ligue 1', 'country': '프랑스', 'country_raw': 'France'},
    ],
    'baseball': [
        {'league_id': 'mlb', 'path': 'baseball/mlb', 'league': 'MLB', 'league_raw': 'Major League Baseball', 'country': '미국', 'country_raw': 'USA'},
    ],
    # v3.3.26 — NHL 아이스하키만 (ESPN 공개 0원)
    'hockey': [
        {'league_id': 'nhl', 'path': 'hockey/nhl', 'league': 'NHL', 'league_raw': 'National Hockey League', 'country': '북미', 'country_raw': 'North America'},
    ],
}

# ── v3.3.3 ─ KBL·WKBL 공식 API(0원) 스코어·상태 보완 — 한도 정지 종목 pausedSports 보완 파이프 전용 ──────
#   · KBL : api.kbl.or.kr /match/list(일자별 목록·스코어·isEnded) + /match/{gmkey}(쿼터 점수) — 정규리그 두 팀 모두 KBL_TEAM_META 에 있는 경기만
#   · WKBL: www.wkbl.or.kr/m/game/schedule.asp?sch_ym=YYYYMM (월별 일정·결과 · teamlogo_XX 코드 · 결과 페이지 링크만 종료로 인정)
#   · 실제 응답의 스코어·상태만 반영(가짜 값 0건) · API-Sports / SportsAPI Pro 호출 0회 · 실패/불일치 시 기존 값 유지
KBL_MATCH_LIST_URL = 'https://api.kbl.or.kr/match/list'
KBL_MATCH_DETAIL_URL = 'https://api.kbl.or.kr/match/{gmkey}'
WKBL_MOBILE_SCHEDULE_URL = 'https://www.wkbl.or.kr/m/game/schedule.asp'
KBL_PUBLIC_HEADERS = {'Accept': 'application/json', 'Channel': 'WEB', 'TeamCode': 'XX',
                      'X-Requested-With': 'XMLHttpRequest', 'lang': 'ko',
                      'Referer': 'https://www.kbl.or.kr/', 'Origin': 'https://www.kbl.or.kr'}
WKBL_PUBLIC_HEADERS = {'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
                       'Referer': 'https://www.wkbl.or.kr/m/game/schedule.asp'}
WKBL_SCHEDULE_ALIASES = {
    '01': ('KB스타즈', 'KB 스타즈', '청주 KB'), '03': ('삼성생명', '용인 삼성생명'), '07': ('신한은행', '인천 신한은행'),
    '09': ('하나은행', '부천 하나은행'), '11': ('BNK 썸', 'BNK썸', '부산 BNK'), '05': ('우리은행', '아산 우리은행'),
}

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
                        if not is_allowed_match(m):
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


# ════════════════════════════════════════════════════════════════════════════
#  v3.3.2 — 리그 공식 순위표 15개 표 · 0원 공개 데이터 수집 (API-Sports / SportsAPI Pro 호출 0회)
# ════════════════════════════════════════════════════════════════════════════
def _to_float(v):
    try:
        if v is None or v == '':
            return None
        return float(v)
    except (TypeError, ValueError):
        return None


def _ko_key(s):
    return re.sub(r'\s+', '', str(s or '')).lower()


def public_logo(u):
    """공개 순위표에 실려 오는 공식 로고 URL만 통과시킨다(추가 호출 0)."""
    s = str(u or '').strip()
    if not s or len(s) > 300 or ' ' in s:
        return ''
    if (s.startswith('assets/logos/') or s.startswith('https://media.api-sports.io/')
            or s.startswith('https://a.espncdn.com/') or s.startswith('https://cdn.kovo.co.kr/')
            or s.startswith('https://www.wkbl.or.kr/')):
        return s
    return ''


def public_get_text(url, headers=None, data=None, timeout=20):
    """0원 공개 페이지/JSON GET(또는 form POST). 반환 (text, err). API-Sports 키 없음."""
    h = {'Accept': 'application/json, text/html;q=0.9, */*;q=0.8', 'User-Agent': STANDINGS_UA}
    if headers:
        h.update(headers)
    body = None
    if data is not None:
        body = urllib.parse.urlencode(data).encode('utf-8')
        h.setdefault('Content-Type', 'application/x-www-form-urlencoded')
    req = urllib.request.Request(url, data=body, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.read().decode('utf-8', errors='replace'), None
    except Exception as e:  # noqa: BLE001
        return None, f'{type(e).__name__}: {e}'


def public_get_json(url, headers=None, data=None, timeout=20):
    txt, err = public_get_text(url, headers=headers, data=data, timeout=timeout)
    if err:
        return None, err
    try:
        return json.loads(txt), None
    except Exception as e:  # noqa: BLE001
        return None, f'json: {e}'


def build_standings_registry(prev):
    """직전 스냅샷(순위표 행 + 오늘/다음 경기 팀)에서 '한글 팀명 → teamId·짧은 이름·로고' 색인을 만든다.
    새 순위표가 기존 경기·팀과 같은 teamId(로고·이름)를 이어받도록 하기 위함(추가 호출 0)."""
    reg = {}

    def add(name, tid, short='', logo='', sport=''):
        k = _ko_key(name)
        if not k or not tid:
            return
        key = f'{sport or ""}|{k}'  # 종목까지 키에 포함 — 다른 종목의 동명/오역 팀과 섞이지 않게
        cur = reg.get(key)
        if not cur:
            reg[key] = {'name': name, 'teamId': tid, 'short': short or name, 'logo': logo or '', 'sport': sport or ''}
        elif not cur.get('logo') and logo:
            cur['logo'] = logo

    p = prev if isinstance(prev, dict) else {}
    st = p.get('standings') if isinstance(p.get('standings'), dict) else {}
    for _lid, lg in (st.get('leagues') or {}).items():
        if not isinstance(lg, dict):
            continue
        _sp = str(lg.get('sport') or STANDINGS_SPORT_OF_TABLE.get(_lid) or '')
        for r in lg.get('rows') or []:
            if isinstance(r, dict):
                add(r.get('name'), r.get('teamId'), r.get('short'), r.get('logo'), _sp)
    for m in list(p.get('matches') or []) + list(p.get('matches_future') or []):
        if not isinstance(m, dict):
            continue
        _sp = str(m.get('sport') or '')
        for side in ('home', 'away'):
            t = m.get(side) or {}
            if isinstance(t, dict):
                add(t.get('name'), t.get('id'), t.get('short'), t.get('logo'), _sp)
    return reg


def _reg_lookup(reg, names, sport=''):
    for n in names or []:
        k = _ko_key(n)
        if not k:
            continue
        if sport:
            hit = reg.get(f'{sport}|{k}')
            if hit:
                return hit
        else:
            for key, v in reg.items():
                if key.endswith('|' + k):
                    return v
    return None


def _renumber_rows(rows):
    return [dict(r, rank=i + 1) for i, r in enumerate(rows or [])]


def _espn_entries_list(doc):
    """ESPN 순위 JSON → [(그룹명, entries)] — 최상위 standings 또는 children(동·서부 / AL·NL)"""
    st = doc.get('standings') if isinstance(doc, dict) else None
    if isinstance(st, dict) and isinstance(st.get('entries'), list) and st['entries']:
        return [('', st['entries'])]
    out = []
    for c in (doc.get('children') or []) if isinstance(doc, dict) else []:
        cst = (c or {}).get('standings')
        if isinstance(cst, dict) and isinstance(cst.get('entries'), list) and cst['entries']:
            out.append((str((c or {}).get('name') or ''), cst['entries']))
    return out


def _espn_stat(entry, name):
    for s in entry.get('stats') or []:
        if isinstance(s, dict) and s.get('name') == name:
            return s.get('value')
    return None


def _espn_resolve_team(reg, sport, team):
    """ESPN team → (teamId, 한글 정식명, 짧은 이름, 로고). 사전에 없으면 원문 그대로(가짜 번역 금지)."""
    raw = str((team or {}).get('displayName') or (team or {}).get('name') or '').strip()
    ko = team_ko_lookup(raw)
    name = ko[0] if ko else raw
    short = ko[1] if ko else team_short(name)
    eid = (team or {}).get('id')
    logo = str((team or {}).get('logo') or '')
    if not logo:
        logos = (team or {}).get('logos') or []
        if logos and isinstance(logos[0], dict):
            logo = str(logos[0].get('href') or '')
    hit = _reg_lookup(reg, (name,), sport)
    if hit:
        return hit['teamId'], name, (hit.get('short') or short or name), (public_logo(hit.get('logo')) or public_logo(logo))
    return f'espn-{SPORT_CODE.get(sport, sport)}-t{eid}', name, (short or name), public_logo(logo)


def _espn_soccer_rows(entries, reg):
    rows = []
    for e in entries or []:
        t = (e or {}).get('team') or {}
        rank = to_int(_espn_stat(e, 'rank'))
        if rank is None:
            continue
        tid, name, short, logo = _espn_resolve_team(reg, 'football', t)
        gf = to_int(_espn_stat(e, 'pointsFor'))
        ga = to_int(_espn_stat(e, 'pointsAgainst'))
        rows.append({
            'rank': rank, 'teamId': tid, 'name': name, 'short': short, 'logo': logo,
            'p': to_int(_espn_stat(e, 'gamesPlayed')), 'w': to_int(_espn_stat(e, 'wins')),
            'd': to_int(_espn_stat(e, 'ties')), 'l': to_int(_espn_stat(e, 'losses')),
            'gf': gf, 'ga': ga, 'gd': (gf - ga) if (gf is not None and ga is not None) else None,
            'pts': to_int(_espn_stat(e, 'points')),
        })
    rows.sort(key=lambda r: (r['rank'] or 999))
    return _renumber_rows(rows)


def _espn_basketball_rows(entries, reg):
    rows = []
    for e in entries or []:
        t = (e or {}).get('team') or {}
        w = to_int(_espn_stat(e, 'wins'))
        l = to_int(_espn_stat(e, 'losses'))
        pct = _to_float(_espn_stat(e, 'winPercent'))
        if pct is None and w is not None and l is not None and (w + l) > 0:
            pct = round(w / (w + l), 3)
        if pct is not None and pct > 1.0:
            pct = round(pct / 100.0, 3)
        if pct is not None:
            pct = round(pct, 3)
        gf = to_int(_espn_stat(e, 'pointsFor'))
        ga = to_int(_espn_stat(e, 'pointsAgainst'))
        pdiff = _to_float(_espn_stat(e, 'pointDifferential'))
        gd = int(round(pdiff)) if pdiff is not None else ((gf - ga) if gf is not None and ga is not None else None)
        gp = to_int(_espn_stat(e, 'gamesPlayed'))
        if gp is None and w is not None and l is not None:
            gp = w + l
        tid, name, short, logo = _espn_resolve_team(reg, 'basketball', t)
        rows.append({
            'rank': 0, 'teamId': tid, 'name': name, 'short': short, 'logo': logo,
            'p': gp, 'w': w, 'l': l, 'pct': pct,
            'gf': gf, 'ga': ga, 'gd': gd, 'gb': None,
        })
    rows.sort(key=lambda r: (-(r.get('pct') or 0), -(r.get('w') or 0), -(r.get('gd') or 0)))
    lead = rows[0] if rows else None
    for i, r in enumerate(rows):
        r['rank'] = i + 1
        if lead and r.get('w') is not None and r.get('l') is not None and lead.get('w') is not None and lead.get('l') is not None:
            r['gb'] = round(((lead['w'] - r['w']) + (r['l'] - lead['l'])) / 2, 1)
    return rows


def _espn_mlb_rows(entries, reg):
    rows = []
    for e in entries or []:
        t = (e or {}).get('team') or {}
        w = to_int(_espn_stat(e, 'wins'))
        l = to_int(_espn_stat(e, 'losses'))
        pct = _to_float(_espn_stat(e, 'winPercent'))
        if pct is None and w is not None and l is not None and (w + l) > 0:
            pct = round(w / (w + l), 3)
        if pct is not None and pct > 1.0:
            pct = round(pct / 100.0, 3)
        if pct is not None:
            pct = round(pct, 3)
        tid, name, short, logo = _espn_resolve_team(reg, 'baseball', t)
        rows.append({
            'rank': 0, 'teamId': tid, 'name': name, 'short': short, 'logo': logo,
            'p': to_int(_espn_stat(e, 'gamesPlayed')), 'w': w, 'l': l, 'pct': pct,
            'gf': to_int(_espn_stat(e, 'pointsFor')), 'ga': to_int(_espn_stat(e, 'pointsAgainst')), 'gb': None,
        })
    rows.sort(key=lambda r: (-(r.get('pct') or 0), -(r.get('w') or 0)))
    lead = rows[0] if rows else None
    for i, r in enumerate(rows):
        r['rank'] = i + 1
        if lead and r.get('w') is not None and r.get('l') is not None and lead.get('w') is not None and lead.get('l') is not None:
            r['gb'] = round(((lead['w'] - r['w']) + (r['l'] - lead['l'])) / 2, 1)
    return rows


def _espn_hockey_rows(entries, reg):
    """v3.3.26 — ESPN hockey/nhl 순위 entry → 경기·승·패·연장패·승점 (동부/서부 콘퍼런스 표)."""
    rows = []
    for e in entries or []:
        t = (e or {}).get('team') or {}
        w = to_int(_espn_stat(e, 'wins'))
        l = to_int(_espn_stat(e, 'losses'))
        otl = to_int(_espn_stat(e, 'otLosses'))
        if otl is None:
            otl = to_int(_espn_stat(e, 'overtimeLosses'))
        pts = to_int(_espn_stat(e, 'points'))
        gp = to_int(_espn_stat(e, 'gamesPlayed'))
        if gp is None and w is not None and l is not None and otl is not None:
            gp = w + l + otl
        tid, name, short, logo = _espn_resolve_team(reg, 'hockey', t)
        gf = to_int(_espn_stat(e, 'pointsFor'))
        ga = to_int(_espn_stat(e, 'pointsAgainst'))
        rows.append({
            'rank': 0, 'teamId': tid, 'name': name, 'short': short, 'logo': logo,
            'p': gp, 'w': w, 'l': l, 'otl': otl, 'pts': pts,
            'gf': gf, 'ga': ga, 'gd': (gf - ga) if (gf is not None and ga is not None) else None,
        })
    rows.sort(key=lambda r: (-(r.get('pts') or 0), -(r.get('w') or 0), -(r.get('gd') or 0)))
    return _renumber_rows(rows)


def _fetch_kleague(reg, lid):
    """K리그 공식 팀순위 JSON (2026 시즌 · 0원)."""
    cfg = KLEAGUE_LEAGUES[lid]
    doc, err = public_get_json(KLEAGUE_RANK_URL.format(lid=cfg['lid']), headers={'Accept': 'application/json'})
    if err or not isinstance(doc, dict):
        return None, err or 'empty'
    tr = (doc.get('data') or {}).get('teamRank') if isinstance(doc.get('data'), dict) else None
    if not isinstance(tr, list) or not tr:
        return None, 'empty teamRank'
    year = to_int(tr[0].get('year')) or 2026
    rows = []
    for x in tr:
        if not isinstance(x, dict):
            continue
        code = str(x.get('teamId') or '')
        official = str(x.get('teamName') or '').strip()
        meta = KLEAGUE_TEAM_META.get(code)
        name, short = meta if meta else (official, official)
        hit = _reg_lookup(reg, [name, official] + list(KLEAGUE_TEAM_ALIASES.get(code, ())), 'football')
        team_id = hit['teamId'] if hit else f'kl-{code or len(rows)}'
        logo = hit['logo'] if hit else ''
        w = to_int(x.get('winCnt')); d = to_int(x.get('tieCnt')); l = to_int(x.get('lossCnt'))
        gf = to_int(x.get('gainGoal')); ga = to_int(x.get('lossGoal'))
        rows.append({
            'rank': to_int(x.get('rank')) or (len(rows) + 1), 'teamId': team_id, 'name': name, 'short': short or name, 'logo': logo,
            'p': to_int(x.get('gameCount')), 'w': w, 'd': d, 'l': l, 'gf': gf, 'ga': ga,
            'gd': (gf - ga) if (gf is not None and ga is not None) else None, 'pts': to_int(x.get('gainPoint')),
        })
    rows.sort(key=lambda r: (r['rank'] or 999))
    return {'season': str(year), 'season_label': f'{year} 시즌', 'rows': _renumber_rows(rows)}, None


def _fetch_kbo(reg):
    """KBO 공식 팀순위 페이지 (2026 최종 순위 · 0원 HTML)."""
    txt, err = public_get_text(KBO_RANK_URL)
    if err or not txt:
        return None, err or 'empty'
    m = re.search(r'<table summary="순위[^"]*"[^>]*>(.*?)</table>', txt, re.S)
    if not m:
        return None, 'table missing'
    ym = re.search(r'DateTitle[^>]*>\s*(20\d\d)', txt) or re.search(r'(20\d\d)\s*년', txt)
    year = int(ym.group(1)) if ym else 2026
    rows = []
    for rhtml in re.findall(r'<tr[^>]*>(.*?)</tr>', m.group(1), re.S):
        cells = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', c))).strip()
                 for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', rhtml, re.S)]
        if len(cells) < 8 or not cells[0].isdigit():
            continue
        short_o = cells[1]
        meta = KBO_TEAM_META.get(short_o) or KBO_TEAM_META.get(short_o.replace(' ', ''))
        if not meta:
            continue
        name, short = meta
        w = to_int(cells[3]); l = to_int(cells[4]); d = to_int(cells[5])
        pct = _to_float(cells[6])
        if pct is not None and pct > 1.0:
            pct = round(pct / 100.0, 3)
        if pct is None and w is not None and l is not None and (w + l) > 0:
            pct = round(w / (w + l), 3)
        hit = _reg_lookup(reg, (name, short_o), 'baseball')
        rows.append({
            'rank': to_int(cells[0]) or (len(rows) + 1), 'teamId': (hit['teamId'] if hit else f'kbo-{short_o}'),
            'name': name, 'short': short, 'logo': (hit['logo'] if hit else ''),
            'p': to_int(cells[2]), 'w': w, 'd': d, 'l': l, 'pct': pct, 'gb': _to_float(cells[7]),
            'gf': None, 'ga': None,
        })
    if not rows:
        return None, 'empty'
    rows.sort(key=lambda r: (r['rank'] or 999))
    return {'season': str(year), 'season_label': f'{year} 시즌', 'rows': _renumber_rows(rows)}, None


def _fetch_kbl(reg):
    """KBL 공식 API 팀순위 (현재 2026-2027 시즌 · 0원)."""
    hdr = {'Channel': 'WEB', 'TeamCode': 'XX', 'X-Requested-With': 'XMLHttpRequest', 'lang': 'ko', 'Referer': 'https://www.kbl.or.kr/'}
    doc, err = public_get_json(KBL_RANK_URL, headers=hdr)
    if err or not isinstance(doc, list) or not doc:
        return None, err or 'empty'
    season_name = ''
    sdoc, _serr = public_get_json(KBL_SEASON_URL, headers=hdr)
    if isinstance(sdoc, list):
        for s in sdoc:
            if isinstance(s, dict) and s.get('seasonGrade') == 1 and s.get('seasonCategory') == 'R' and s.get('seasonName'):
                season_name = str(s.get('seasonName'))
                break
    rows = []
    for x in doc:
        if not isinstance(x, dict):
            continue
        code = str(x.get('tcode') or '')
        meta = KBL_TEAM_META.get(code)
        tname = str(x.get('tname') or '').strip()
        tnameF = str(x.get('tnameF') or '').strip()
        name, short = meta if meta else ((tnameF or tname), (tname or tnameF))
        hit = _reg_lookup(reg, (name, tnameF, tname), 'basketball')
        w = to_int(x.get('win')); l = to_int(x.get('loss'))
        p = (w + l) if (w is not None and l is not None) else None
        rows.append({
            'rank': to_int(x.get('rank')) or (len(rows) + 1), 'teamId': (hit['teamId'] if hit else f'kbl-{code}'),
            'name': name, 'short': short or name, 'logo': ((hit['logo'] if hit else '') or KBL_TEAM_LOGOS.get(code, '')),
            'p': p, 'w': w, 'l': l,
            'pct': round(w / (w + l), 3) if (w is not None and l is not None and (w + l) > 0) else None,
            'gb': None, 'gf': None, 'ga': None, 'gd': None,
        })
    if not rows:
        return None, 'empty'
    rows.sort(key=lambda r: (r['rank'] or 999, -(r.get('pct') or 0), -(r.get('w') or 0)))
    lead = rows[0]
    for r in rows:
        if r.get('w') is not None and r.get('l') is not None and lead.get('w') is not None and lead.get('l') is not None:
            r['gb'] = round(((lead['w'] - r['w']) + (r['l'] - lead['l'])) / 2, 1)
    season = season_name or '2026-2027'
    return {'season': season, 'season_label': f'{season} 시즌', 'rows': _renumber_rows(rows)}, None


def _fetch_wkbl(reg):
    """WKBL 공식 팀순위 AJAX (2026-2027 시즌 · 0원)."""
    page, err = public_get_text(WKBL_RANK_URL)
    if err or not page:
        return None, err or 'empty'
    m = re.search(r"fnTeamRank\(\s*'([^']+)'\s*,\s*'([^']+)'", page)
    season_gu, season_name = (m.group(1), m.group(2)) if m else ('047', '2026-2027')
    frag, err2 = public_get_text(WKBL_AJAX_URL, headers={'X-Requested-With': 'XMLHttpRequest', 'Referer': WKBL_RANK_URL},
                                 data={'season_gu': season_gu, 'gun': '1'})
    if err2 or not frag:
        return None, err2 or 'empty'
    rows = []
    for rhtml in re.findall(r'<tr[^>]*class="[^"]*team_rnak_table[^"]*"[^>]*>(.*?)</tr>', frag, re.S):
        tds = re.findall(r'<td[^>]*>(.*?)</td>', rhtml, re.S)
        if len(tds) < 6:
            continue
        rank = to_int(re.sub(r'<[^>]+>', '', tds[0]))
        km = re.search(r'data-kr="([^"]+)"', tds[1])
        name_o = html.unescape(km.group(1)).strip() if km else html.unescape(re.sub(r'<[^>]+>', '', tds[1])).strip()
        cm = re.search(r'teamlogo_(\d+)\.png', tds[1])
        code = cm.group(1) if cm else ''
        meta = WKBL_TEAM_META.get(code)
        name, short = meta if meta else (name_o, name_o)
        hit = _reg_lookup(reg, (name, name_o), 'basketball')
        logo = (hit['logo'] if hit else '') or public_logo(f'https://www.wkbl.or.kr/static/images/team/teamlogo_{code}.png' if code else '')
        rec_txt = html.unescape(re.sub(r'<[^>]+>', '', tds[3]))
        wm = re.search(r'(\d+)승', rec_txt); lm = re.search(r'(\d+)패', rec_txt)
        w = int(wm.group(1)) if wm else None; l = int(lm.group(1)) if lm else None
        pct_raw = _to_float(re.sub(r'<[^>]+>', '', tds[4]))
        if pct_raw is not None and pct_raw > 1.0:
            pct = round(pct_raw / 100.0, 3)
        elif pct_raw is not None:
            pct = pct_raw
        else:
            pct = round(w / (w + l), 3) if (w is not None and l is not None and (w + l) > 0) else None
        rows.append({
            'rank': rank or (len(rows) + 1), 'teamId': (hit['teamId'] if hit else f'wkbl-{code}'),
            'name': name, 'short': short or name, 'logo': logo,
            'p': to_int(re.sub(r'<[^>]+>', '', tds[2])), 'w': w, 'l': l, 'pct': pct,
            'gb': _to_float(re.sub(r'<[^>]+>', '', tds[5])), 'gf': None, 'ga': None, 'gd': None,
        })
    if not rows:
        return None, 'empty'
    rows.sort(key=lambda r: (r['rank'] or 999, -(r.get('pct') or 0), -(r.get('w') or 0)))
    return {'season': season_name, 'season_label': f'{season_name} 시즌', 'rows': _renumber_rows(rows)}, None


def _fetch_kovo(reg):
    """KOVO 공식 API 팀순위 (V리그 남·여 2026-2027 시즌 · 0원 · 1회 호출로 남녀 모두)."""
    hdr = {'Accept-Language': 'ko'}
    sdoc, err = public_get_json(KOVO_SEASON_URL, headers=hdr)
    if err or not isinstance(sdoc, dict):
        return None, err or 'empty'
    pl = sdoc.get('payload') or {}
    season_code = str(pl.get('seasonCode') or '023')
    gcode = str(pl.get('gcode') or '001')
    ryear = '2026-2027'
    ldoc, _lerr = public_get_json(KOVO_SEASON_LIST_URL.format(gcode=urllib.parse.quote(gcode)), headers=hdr)
    if isinstance(ldoc, dict) and isinstance(ldoc.get('payload'), list):
        for s in ldoc['payload']:
            if isinstance(s, dict) and str(s.get('seasonCode')) == season_code and s.get('ryear'):
                ryear = str(s.get('ryear'))
                break
    q = urllib.parse.urlencode({'seasonCode': season_code, 'leagueCode': '201', 'round': 0, 'page': 0, 'size': 30})
    doc, err2 = public_get_json(KOVO_RANK_URL + '?' + q, headers=hdr)
    payload = (doc or {}).get('payload') if isinstance(doc, dict) else None
    if err2 or not isinstance(payload, list) or not payload:
        return None, err2 or 'empty'
    tabs = {'1': 'vleague_m', '2': 'vleague_w'}
    out = {}
    for spart, lid in tabs.items():
        rows = []
        for x in payload:
            if not isinstance(x, dict) or str(x.get('spart')) != spart:
                continue
            code = str(x.get('tcode') or '')
            ts = str(x.get('tsname') or '').strip()
            meta = KOVO_TEAM_META.get(code)
            name, short = meta if meta else (ts, ts)
            hit = _reg_lookup(reg, [name, ts] + list(KOVO_TEAM_ALIASES.get(code, ())), 'volleyball')
            w = to_int(x.get('win')); l = to_int(x.get('lost'))
            sw = to_int(x.get('swin')); sl = to_int(x.get('slost'))
            p = (w + l) if (w is not None and l is not None) else None
            rows.append({
                'rank': to_int(x.get('rank')) or (len(rows) + 1),
                'teamId': (hit['teamId'] if hit else f'kovo-{code}'), 'name': name, 'short': short or name,
                'logo': ((hit['logo'] if hit else '') or KOVO_TEAM_LOGOS.get(code, '') or public_logo(x.get('emblemUrl'))),
                'p': p, 'w': w, 'l': l,
                'pct': round(w / (w + l), 3) if (w is not None and l is not None and (w + l) > 0) else None,
                'pts': to_int(x.get('winp')),
                'sr': round(sw / sl, 3) if (sw and sl) else None,
                'sd': (sw - sl) if (sw is not None and sl is not None) else None,
                'gf': sw, 'ga': sl,
            })
        if rows:
            rows.sort(key=lambda r: (r['rank'] or 999))
            out[lid] = {'season': ryear, 'season_label': f'{ryear} 시즌', 'rows': _renumber_rows(rows)}
    if len(out) < 2:
        return None, 'empty'
    return out, None


def _standings_entry(lid, sport, season, label, rows, now_iso):
    rows = [r for r in (rows or []) if isinstance(r, dict) and r.get('teamId') and r.get('name')]
    return {'leagueId': lid, 'sport': sport, 'season': season, 'season_label': label, 'updated_at': now_iso,
            'rows': rows, 'n': len(rows), 'public_source': True}


def newly_finished_transitions(prev, matches):
    """직전 스냅샷 대비 upcoming/live → finished 로 새로 바뀐 경기 목록 (경기 종료 트리거)."""
    prev_by_id = {}
    for m in (prev or {}).get('matches') or [] if isinstance(prev, dict) else []:
        if isinstance(m, dict) and m.get('id'):
            prev_by_id[m['id']] = m
    out = []
    for m in matches or []:
        if not isinstance(m, dict):
            continue
        pm = prev_by_id.get(m.get('id'))
        if pm and m.get('status') == 'finished' and pm.get('status') in ('upcoming', 'live'):
            out.append(m)
    return out


def finish_trigger_tables(finished):
    """새로 끝난 경기 → 즉시 재수집할 순위표 id 목록(같은 표는 한 번만 · 여러 경기 1회 묶음)."""
    tables = []
    for m in finished or []:
        for tab in STANDINGS_TABLES_BY_LEAGUE.get(str(m.get('league_id') or ''), ()):
            if tab not in tables:
                tables.append(tab)
    return {'tables': tables}


def collect_standings(prev_standings, prev, cache_dir, date_kst, now, now_iso, force_tables=None, trigger=None):
    """v3.3.2 — 15개 리그 공식 순위표를 0원 공개 출처에서 수집한다 (API-Sports / SportsAPI Pro 호출 0회).
    · 20h 캐시 · 경기 종료 트리거(force_tables)가 오면 그 표만 TTL 무시하고 즉시 재수집.
    · 어떤 출처든 실패하면 그 표는 기존 값 유지(가짜 숫자 0건).
    """
    out = {'schema': STANDINGS_SCHEMA, 'generator': STANDINGS_GENERATOR, 'updated_at': now_iso,
           'season_note': '리그 공식 순위표 기준 · 시즌 표기는 각 표에 그대로 표시',
           'leagues': {}, 'meta': {'fetched': [], 'kept': [], 'errors': [], 'calls': 0, 'api_calls': 0,
                                   'finish_trigger': trigger if trigger else None}}
    prev_payload = prev if isinstance(prev, dict) else None
    prev_st = prev_standings if isinstance(prev_standings, dict) and isinstance(prev_standings.get('leagues'), dict) else None
    prev_leagues = (prev_st or {}).get('leagues') or {}
    prev_gen = (prev_st or {}).get('generator')
    prev_at = iso_epoch((prev_st or {}).get('updated_at'))
    now_ts = now.timestamp()
    force_tables = set(force_tables or ())

    if cache_dir:
        out['leagues'] = dict(prev_leagues)
        out['meta']['kept'] = [t for t in STANDINGS_TABLES if t in prev_leagues]
        if prev_gen:
            out['generator'] = prev_gen
        return out

    def is_fresh(lid, old):
        if not isinstance(old, dict) or not old.get('rows'):
            return False
        if prev_gen != STANDINGS_GENERATOR:
            return False
        if lid in force_tables:
            return False
        if '2026' not in str(old.get('season') or ''):
            return False
        oa = iso_epoch(old.get('updated_at')) or prev_at
        return oa is not None and (now_ts - oa) < STANDINGS_REFRESH_SEC

    need = set()
    for lid in STANDINGS_TABLES:
        old = prev_leagues.get(lid)
        if is_fresh(lid, old):
            out['leagues'][lid] = old
            out['meta']['kept'].append(lid)
        else:
            need.add(lid)

    def put(lid, entry, err=None):
        if entry and entry.get('rows'):
            out['leagues'][lid] = entry
            out['meta']['fetched'].append(lid)
            return True
        if err:
            out['meta']['errors'].append({'league': lid, 'error': str(err)[:160]})
        old = prev_leagues.get(lid)
        if isinstance(old, dict) and old.get('rows'):
            out['leagues'][lid] = old
            if lid not in out['meta']['kept']:
                out['meta']['kept'].append(lid)
        return False

    reg = build_standings_registry(prev_payload)

    # 1) ESPN 공개 순위 JSON — 유럽 5개 축구 리그
    for lid in ('epl', 'laliga', 'bundesliga', 'seriea', 'ligue1'):
        if lid not in need:
            continue
        cfg = ESPN_STANDINGS[lid]
        doc, err = public_get_json(ESPN_STANDINGS_BASE + cfg['path'] + '/standings')
        out['meta']['calls'] += 1
        if err or not isinstance(doc, dict):
            put(lid, None, err or 'empty')
            continue
        entries = []
        for _nm, es in _espn_entries_list(doc):
            entries.extend(es)
        rows = _espn_soccer_rows(entries, reg)
        put(lid, _standings_entry(lid, 'football', cfg['season'], cfg['label'], rows, now_iso) if rows else None, None if rows else 'empty rows')

    # 2) NBA 동·서부 (ESPN basketball/nba children: Eastern/Western Conference)
    if 'nba_east' in need or 'nba_west' in need:
        cfg = ESPN_STANDINGS['nba']
        doc, err = public_get_json(ESPN_STANDINGS_BASE + cfg['path'] + '/standings')
        out['meta']['calls'] += 1
        got = set()
        if err or not isinstance(doc, dict):
            for lid in ('nba_east', 'nba_west'):
                if lid in need:
                    put(lid, None, err or 'empty')
        else:
            for nm, es in _espn_entries_list(doc):
                low = nm.lower()
                lid = 'nba_east' if 'east' in low else ('nba_west' if 'west' in low else '')
                if not lid or lid not in need:
                    continue
                rows = _espn_basketball_rows(es, reg)
                if rows:
                    put(lid, _standings_entry(lid, 'basketball', cfg['season'], cfg['label'], rows, now_iso))
                    got.add(lid)
            for lid in ('nba_east', 'nba_west'):
                if lid in need and lid not in got:
                    put(lid, None, 'conference missing')

    # 3) MLB (AL·NL 30팀 합산 승률 순)
    if 'mlb' in need:
        cfg = ESPN_STANDINGS['mlb']
        doc, err = public_get_json(ESPN_STANDINGS_BASE + cfg['path'] + '/standings')
        out['meta']['calls'] += 1
        if err or not isinstance(doc, dict):
            put('mlb', None, err or 'empty')
        else:
            entries = []
            for _nm, es in _espn_entries_list(doc):
                entries.extend(es)
            rows = _espn_mlb_rows(entries, reg)
            put('mlb', _standings_entry('mlb', 'baseball', cfg['season'], cfg['label'], rows, now_iso) if rows else None, None if rows else 'empty rows')

    # 3-b) v3.3.26 — NHL 동·서부 (ESPN hockey/nhl children: Eastern/Western Conference · 경기·승·패·연장패·승점)
    if 'nhl_east' in need or 'nhl_west' in need:
        cfg = ESPN_STANDINGS['nhl']
        doc, err = public_get_json(ESPN_STANDINGS_BASE + cfg['path'] + '/standings')
        out['meta']['calls'] += 1
        got = set()
        if err or not isinstance(doc, dict):
            for lid in ('nhl_east', 'nhl_west'):
                if lid in need:
                    put(lid, None, err or 'empty')
        else:
            for nm, es in _espn_entries_list(doc):
                low = nm.lower()
                lid = 'nhl_east' if 'east' in low else ('nhl_west' if 'west' in low else '')
                if not lid or lid not in need:
                    continue
                rows = _espn_hockey_rows(es, reg)
                if rows:
                    put(lid, _standings_entry(lid, 'hockey', cfg['season'], cfg['label'], rows, now_iso))
                    got.add(lid)
            for lid in ('nhl_east', 'nhl_west'):
                if lid in need and lid not in got:
                    put(lid, None, 'conference missing')

    # 4) K리그1·2 공식 JSON
    for lid in ('kleague1', 'kleague2'):
        if lid not in need:
            continue
        res, err = _fetch_kleague(reg, lid)
        out['meta']['calls'] += 1
        put(lid, _standings_entry(lid, 'football', res['season'], res['season_label'], res['rows'], now_iso) if res else None, err)

    # 5) KBO 공식 페이지
    if 'kbo' in need:
        res, err = _fetch_kbo(reg)
        out['meta']['calls'] += 1
        put('kbo', _standings_entry('kbo', 'baseball', res['season'], res['season_label'], res['rows'], now_iso) if res else None, err)

    # 6) KBL 공식 API
    if 'kbl' in need:
        res, err = _fetch_kbl(reg)
        out['meta']['calls'] += 1
        put('kbl', _standings_entry('kbl', 'basketball', res['season'], res['season_label'], res['rows'], now_iso) if res else None, err)

    # 7) WKBL 공식 AJAX
    if 'wkbl' in need:
        res, err = _fetch_wkbl(reg)
        out['meta']['calls'] += 1
        put('wkbl', _standings_entry('wkbl', 'basketball', res['season'], res['season_label'], res['rows'], now_iso) if res else None, err)

    # 8) V리그 남·여 (KOVO 공식 API 1회 호출)
    if 'vleague_m' in need or 'vleague_w' in need:
        res, err = _fetch_kovo(reg)
        out['meta']['calls'] += 1
        if res:
            for lid in ('vleague_m', 'vleague_w'):
                if lid in need:
                    ent = res.get(lid)
                    put(lid, _standings_entry(lid, 'volleyball', ent['season'], ent['season_label'], ent['rows'], now_iso) if ent else None, None if ent else 'empty')
        else:
            for lid in ('vleague_m', 'vleague_w'):
                if lid in need:
                    put(lid, None, err or 'empty')

    # 15개 표 순서 고정(누락은 기존 값 유지)
    ordered = {}
    for lid in STANDINGS_TABLES:
        if lid in out['leagues']:
            ordered[lid] = out['leagues'][lid]
        elif isinstance(prev_leagues.get(lid), dict) and prev_leagues[lid].get('rows'):
            ordered[lid] = prev_leagues[lid]
            out['meta']['kept'].append(lid)
    out['leagues'] = ordered
    log(f"[teamlook-sync] standings(public): fetched={out['meta']['fetched']} kept={out['meta']['kept']} "
        f"errors={out['meta']['errors'][:3]} calls={out['meta']['calls']} api_calls=0 force={sorted(force_tables)}")
    return out


# ════════════════════════════════════════════════════════════════════════════
#  v3.3.2 — 한도 정지 종목 0원 보완: ESPN 공개 스코어보드 (실제 스코어·상태만 · API 호출 0회)
# ════════════════════════════════════════════════════════════════════════════
def _kst_iso_from_espn_date(s):
    try:
        dt = datetime.fromisoformat(str(s).replace('Z', '+00:00'))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(KST).replace(microsecond=0).isoformat()
    except Exception:  # noqa: BLE001
        return ''


def _espn_event_to_match(cfg, ev, reg, sport, hints):
    comps = ev.get('competitions') or []
    comp = comps[0] if comps and isinstance(comps[0], dict) else {}
    st = comp.get('status') or {}
    stt = st.get('type') or {}
    state = str(stt.get('state') or '').lower()
    if state == 'post':
        status = 'finished'
    elif state == 'in':
        status = 'live'
    elif state == 'pre':
        status = 'upcoming'
    else:
        return None
    by_side = {}
    for c in comp.get('competitors') or []:
        if isinstance(c, dict) and c.get('homeAway') in ('home', 'away'):
            by_side[c['homeAway']] = c
    hc, ac = by_side.get('home'), by_side.get('away')
    if not hc or not ac:
        return None
    hid, hname, hshort, hlogo = _espn_resolve_team(reg, sport, hc.get('team') or {})
    aid, aname, ashort, alogo = _espn_resolve_team(reg, sport, ac.get('team') or {})
    if not hname or not aname or not hid or not aid:
        return None
    score = None
    if status != 'upcoming':
        hs, as_ = to_int(hc.get('score')), to_int(ac.get('score'))
        if hs is None or as_ is None:
            return None
        score = {'home': hs, 'away': as_}
    kickoff = _kst_iso_from_espn_date(ev.get('date'))
    if not kickoff:
        return None
    period = to_int(st.get('period'))
    dclock = str(st.get('displayClock') or '').strip()
    clock = ''
    clock_sec = 0
    elapsed = None
    if status == 'live':
        if sport == 'basketball':
            if period and period <= 4:
                clock = f'{period}Q {dclock}'.strip()
                sec = minutes_to_sec(dclock) if ':' in dclock else None
                clock_sec = (period - 1) * 720 + (720 - sec if sec is not None else 0)
            elif period and period > 4:
                clock = f'연장 {dclock}'.strip()
                sec = minutes_to_sec(dclock) if ':' in dclock else None
                clock_sec = 4 * 720 + (720 - sec if sec is not None else 0)
            else:
                clock = 'LIVE'
        elif sport == 'football':
            elapsed = to_int(str(dclock).replace("'", ''))
            clock = f"{elapsed}'" if elapsed is not None else (dclock or 'LIVE')
            clock_sec = (elapsed or 0) * 60
        elif sport == 'hockey':
            # v3.3.26 — NHL: 1P/2P/3P + 남은 시간 · 연장(OT) · 승부차기(SO)
            sec = minutes_to_sec(dclock) if ':' in dclock else None
            if period and 1 <= period <= 3:
                clock = f'{period}P {dclock}'.strip()
                clock_sec = (period - 1) * 1200 + (1200 - sec if sec is not None else 0)
            elif period == 4:
                clock = f'OT {dclock}'.strip()
                clock_sec = 3 * 1200 + (300 - sec if sec is not None else 0)
            elif period and period > 4:
                clock = '승부차기'
                clock_sec = 3 * 1200 + 300
            else:
                clock = 'LIVE'
        else:
            clock = dclock or 'LIVE'
    elif status == 'finished':
        if sport == 'basketball' and period and period > 4:
            clock = '연장 종료'
        elif sport == 'hockey' and period and period > 4:
            clock = '승부차기 종료'
        elif sport == 'hockey' and period == 4:
            clock = '연장 종료'
        else:
            clock = '종료'
    periods = None
    if status != 'upcoming':
        hls = [to_int(x.get('value')) for x in (hc.get('linescores') or []) if isinstance(x, dict)]
        als = [to_int(x.get('value')) for x in (ac.get('linescores') or []) if isinstance(x, dict)]
        if hls and als and len(hls) == len(als) and all(v is not None for v in hls + als):
            if sport == 'basketball':
                labels = ['1Q', '2Q', '3Q', '4Q']
                while len(labels) < len(hls):
                    labels.append('연장' if len(labels) == 4 else f'연장{len(labels) - 3}')
                cur = -1 if status == 'finished' else max(0, (period or 1) - 1)
                periods = {'labels': labels[:len(hls)], 'home': hls, 'away': als, 'cur': cur}
            elif sport == 'baseball':
                labels = [f'{i + 1}회' for i in range(len(hls))]
                periods = {'labels': labels, 'home': hls, 'away': als, 'cur': (-1 if status == 'finished' else max(0, len(hls) - 1))}
            elif sport == 'hockey':
                labels = ['1P', '2P', '3P', 'OT', 'SO']
                cur = -1 if status == 'finished' else max(0, (period or 1) - 1)
                periods = {'labels': labels[:len(hls)], 'home': hls, 'away': als, 'cur': cur}
    status_short = 'NS'
    status_long = '예정'
    if status == 'live':
        status_long = '진행 중'
        if sport == 'basketball' and period:
            status_short = 'OT' if period > 4 else f'Q{period}'
        elif sport == 'hockey' and period:
            status_short = f'{period}P' if period <= 3 else ('OT' if period == 4 else 'SO')
        else:
            status_short = 'LIVE'
    elif status == 'finished':
        status_long = '종료'
        if sport == 'basketball' and (period or 0) > 4:
            status_short = 'AOT'
        elif sport == 'hockey' and (period or 0) > 3:
            status_short = 'OT'
        else:
            status_short = 'FT'
    league_logo = (hints or {}).get('league_logo') or ''
    country_flag = (hints or {}).get('country_flag') or ''
    venue = str((comp.get('venue') or {}).get('fullName') or '').strip() if isinstance(comp.get('venue'), dict) else ''
    return {
        'id': f"espn-{SPORT_CODE.get(sport, sport)}-{ev.get('id')}",
        'sport': sport,
        'api_id': None,
        'league_id': cfg['league_id'],
        'league': cfg['league'],
        'league_raw': cfg['league_raw'],
        'league_logo': league_logo,
        'country_flag': country_flag,
        'country': cfg['country'],
        'country_raw': cfg['country_raw'],
        'round': '',
        'venue': venue,
        'status': status,
        'status_short': status_short,
        'status_long': status_long,
        'kickoff': kickoff,
        'home': {'id': hid, 'name': hname, 'short': hshort or hname, 'badge': team_badge(hshort or hname), 'logo': hlogo,
                 'name_raw': str((hc.get('team') or {}).get('displayName') or '')},
        'away': {'id': aid, 'name': aname, 'short': ashort or aname, 'badge': team_badge(ashort or aname), 'logo': alogo,
                 'name_raw': str((ac.get('team') or {}).get('displayName') or '')},
        'score': score,
        'elapsed': elapsed,
        'clock': clock,
        'clock_sec': clock_sec,
        'periods': periods,
        'major': True,
    }


def collect_espn_supplement(sport, date_kst, prev, matches, now, now_iso):
    """v3.3.2 — API-Sports 한도 정지(잔여 <= 6) 종목을 ESPN 공개 스코어보드로 0원 보완한다.
    · 실제 응답의 스코어·상태(live/finished)만 반영(가짜 값 0건) · API-Sports / SportsAPI Pro 호출 0회.
    · 같은 팀 조합의 기존 경기는 id·팀 정보를 유지한 채 상태·스코어·쿼터점수만 덮어쓴다.
    · 오늘(KST) 날짜 경기만 반영한다.
    """
    cfgs = ESPN_SCOREBOARD.get(sport) or []
    meta = {'source': 'espn-public', 'events': 0, 'updated': 0, 'added': 0, 'matched_ids': [], 'added_ids': [], 'errors': [], 'requests': 0}
    merged = [dict(m) for m in (matches or []) if isinstance(m, dict)]
    if not cfgs:
        return merged, meta
    reg = build_standings_registry(prev)
    hints_by_league = {}
    for m in merged:
        lid = str(m.get('league_id') or '')
        if lid and lid not in hints_by_league:
            hints_by_league[lid] = {'league_logo': m.get('league_logo') or '', 'country_flag': m.get('country_flag') or ''}
    idx = {}
    for i, m in enumerate(merged):
        if m.get('sport') != sport:
            continue
        key = (_ko_key((m.get('home') or {}).get('name')), _ko_key((m.get('away') or {}).get('name')))
        if key[0] and key[1]:
            idx.setdefault(key, i)
    seen_events = set()
    for cfg in cfgs:
        for off in (-1, 0):
            d = shift_date_kst(date_kst, off).replace('-', '')
            url = f"{ESPN_SCOREBOARD_BASE}{cfg['path']}/scoreboard?dates={d}"
            doc, err = public_get_json(url)
            meta['requests'] += 1
            if err or not isinstance(doc, dict):
                meta['errors'].append({'league': cfg['league_id'], 'date': d, 'error': str(err or 'empty')[:120]})
                continue
            for ev in doc.get('events') or []:
                if not isinstance(ev, dict):
                    continue
                eid = str(ev.get('id') or '')
                if not eid or eid in seen_events:
                    continue
                evm = _espn_event_to_match(cfg, ev, reg, sport, hints_by_league.get(cfg['league_id']) or {})
                if not evm:
                    continue
                if str(evm.get('kickoff') or '')[:10] != date_kst:
                    continue
                if not safe_text(evm):
                    continue
                seen_events.add(eid)
                meta['events'] += 1
                key = (_ko_key(evm['home']['name']), _ko_key(evm['away']['name']))
                j = idx.get(key)
                if j is not None and j < len(merged) and merged[j].get('sport') == sport:
                    cur = merged[j]
                    if evm['status'] != 'upcoming' or cur.get('status') == 'upcoming':
                        for f in ('status', 'status_short', 'status_long', 'score', 'clock', 'clock_sec', 'periods', 'elapsed'):
                            cur[f] = evm.get(f)
                        meta['updated'] += 1
                        meta['matched_ids'].append(cur.get('id'))
                else:
                    merged.append(evm)
                    idx[key] = len(merged) - 1
                    meta['added'] += 1
                    meta['added_ids'].append(evm['id'])
    return merged, meta


# ════════════════════════════════════════════════════════════════════════════
#  v3.3.3 — KBL·WKBL 공식 API(0원) 스코어·상태 보완 (pausedSports 보완 파이프 전용)
#    · API-Sports / SportsAPI Pro 호출 0회 · 실제 공식 응답의 스코어·상태만 반영
#    · 실패·형식 불일치·합계 불일치 시 기존 데이터 그대로 유지(가짜 값 0건)
# ════════════════════════════════════════════════════════════════════════════
def _kbl_public_games(date_kst):
    """KBL 공식 API 경기 목록(0원). 반환 (games, err, requests)."""
    d = str(date_kst or '').replace('-', '')
    q = urllib.parse.urlencode({'fromDate': d, 'toDate': d, 'tcodeList': 'all'})
    doc, err = public_get_json(f'{KBL_MATCH_LIST_URL}?{q}', headers=KBL_PUBLIC_HEADERS)
    if err or not isinstance(doc, list):
        return [], err or 'empty', 1
    out = []
    for x in doc:
        if not isinstance(x, dict):
            continue
        if str(x.get('gameDate') or '') != d:
            continue
        hcode, acode = str(x.get('tcodeH') or ''), str(x.get('tcodeA') or '')
        # KBL 리그 두 팀이 모두 KBL_TEAM_META 에 있는 경기만 (EASL 등 타 대회·외부 팀 경기 제외)
        if hcode not in KBL_TEAM_META or acode not in KBL_TEAM_META:
            continue
        hs, as_ = to_int(x.get('scoreH')), to_int(x.get('scoreA'))
        ended = to_int(x.get('isEnded')) == 1
        started = to_int(x.get('isStarted')) == 1
        quarter = str(x.get('playingQuarter') or '').strip()
        status = 'upcoming'
        if ended and hs is not None and as_ is not None:
            status = 'finished'
        elif started and hs is not None and as_ is not None and quarter and quarter.upper() != 'X':
            status = 'live'
        out.append({'league_id': 'kbl', 'gmkey': str(x.get('gmkey') or ''), 'home_code': hcode, 'away_code': acode,
                    'home_name': KBL_TEAM_META[hcode][0], 'home_short': KBL_TEAM_META[hcode][1],
                    'away_name': KBL_TEAM_META[acode][0], 'away_short': KBL_TEAM_META[acode][1],
                    'home_raw': str(x.get('tnameH') or ''), 'away_raw': str(x.get('tnameA') or ''),
                    'kickoff': _hhmm_kickoff_iso(date_kst, x.get('gameStart')),
                    'venue': str(x.get('stadiumname') or ''), 'round': str(x.get('seasonCategoryName') or ''),
                    'score': {'home': hs, 'away': as_} if (status != 'upcoming' and hs is not None and as_ is not None) else None,
                    'status': status, 'quarter': quarter, 'periods': None})
    return out, None, 1


def _basketball_quarter_info(q):
    """v3.5.0 — 'Q1'~'Q4'·'EQ1'/'OT' → (period, is_ot, 한글 라벨 '1쿼터'/'연장'). 알 수 없으면 (0, False, '')."""
    u = str(q or '').strip().upper()
    if not u or u == 'X':
        return 0, False, ''
    m = re.match(r'^(?:Q|QUARTER)?\s*(\d+)$', u)
    if m:
        n = int(m.group(1))
        return n, n > 4, f'{n}쿼터'
    m = re.match(r'^(?:EQ|OT|EXTRA)(\d*)$', u)
    if m:
        n = int(m.group(1) or '1') or 1
        return 4 + n, True, ('연장' if n <= 1 else f'연장{n}')
    return 0, False, ''


def _hhmm_kickoff_iso(date_kst, hhmm):
    """'YYYY-MM-DD' + '1900' → '2026-12-30T19:00:00+09:00' (형식이 어긋나면 '')."""
    ds = str(date_kst or '')
    s = re.sub(r'\D', '', str(hhmm or ''))
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', ds) or len(s) not in (3, 4):
        return ''
    s = s.zfill(4)
    hh, mm = int(s[:2]), int(s[2:])
    if hh > 23 or mm > 59:
        return ''
    return f'{ds}T{hh:02d}:{mm:02d}:00+09:00'


def _kbl_public_periods(gmkey, score):
    """KBL 공식 경기 상세(/match/{gmkey})의 쿼터 점수 → teamlook periods. 반환 (periods|None, err, requests)."""
    key = str(gmkey or '').strip()
    if not key:
        return None, 'no gmkey', 0
    doc, err = public_get_json(KBL_MATCH_DETAIL_URL.format(gmkey=urllib.parse.quote(key, safe='')), headers=KBL_PUBLIC_HEADERS)
    if err or not isinstance(doc, dict):
        return None, err or 'empty', 1
    tr = doc.get('teamrecords') if isinstance(doc.get('teamrecords'), dict) else {}
    h, a = (tr.get('home') or {}), (tr.get('away') or {})
    hq = [to_int(h.get(f'scoreq{i}')) for i in range(1, 5)]
    aq = [to_int(a.get(f'scoreq{i}')) for i in range(1, 5)]
    heq = h.get('scoreeq') if isinstance(h.get('scoreeq'), list) else []
    aeq = a.get('scoreeq') if isinstance(a.get('scoreeq'), list) else []
    if any(v is None for v in hq + aq) or len(heq) != len(aeq):
        return None, 'quarter values missing', 1
    hq = hq + [to_int(v) for v in heq]
    aq = aq + [to_int(v) for v in aeq]
    if any(v is None for v in hq + aq):
        return None, 'overtime values missing', 1
    if sum(hq) != to_int((score or {}).get('home')) or sum(aq) != to_int((score or {}).get('away')):
        return None, 'quarter sum mismatch', 1
    labels = ['1Q', '2Q', '3Q', '4Q']
    for i in range(len(heq)):
        labels.append('연장' if i == 0 else f'연장{i + 1}')
    return {'labels': labels[:len(hq)], 'home': hq, 'away': aq, 'cur': -1}, None, 1


WKBL_PC_SCHEDULE_URL = 'https://www.wkbl.or.kr/game/sch/schedule1.asp'
WKBL_PC_LIST_URL = 'https://www.wkbl.or.kr/game/sch/inc_list_1_new.asp'
WKBL_LIVE_PLAYER_URL = 'https://www.wkbl.or.kr/live11/path_live_player.asp'
WKBL_PC_HEADERS = {'Accept': 'text/html,*/*;q=0.8', 'Referer': 'https://www.wkbl.or.kr/game/sch/schedule1.asp',
                   'X-Requested-With': 'XMLHttpRequest'}


def _wkbl_live_cumulative(season_gu, game_type, game_no):
    """WKBL 실시간 기록 XML(path_live_player) → (home 누적[1..8], away 누적[1..8], err, requests).
    · 값은 '그 쿼터까지의 누적 점수'다 (예: 20,44,58,79 → 쿼터별 20·24·14·21). 0원 공개 XML."""
    ckey = urllib.parse.quote(f'{season_gu}|{game_type}|{game_no}|', safe='')
    txt, err = public_get_text(f'{WKBL_LIVE_PLAYER_URL}?ckey={ckey}', headers={
        'Accept': '*/*', 'Referer': f'{WKBL_PC_BASE}/live11/realtime2.asp', 'X-Requested-With': 'XMLHttpRequest'})
    if err or not txt:
        return None, None, err or 'empty', 1
    if '<home_qu1>' not in txt:
        return None, None, 'unexpected xml', 1
    h, a = [], []
    for i in range(1, 9):
        mh = re.search(rf'<home_qu{i}>\s*(\d+)\s*</home_qu{i}>', txt)
        ma = re.search(rf'<away_qu{i}>\s*(\d+)\s*</away_qu{i}>', txt)
        h.append(int(mh.group(1)) if mh else 0)
        a.append(int(ma.group(1)) if ma else 0)
    return h, a, None, 1


def _wkbl_periods_from_cum(hcum, acum, status):
    """누적 쿼터 점수 → teamlook periods(쿼터별 점수). 반환 (periods|None, played 쿼터 수)."""
    played = 0
    for i in range(8):
        if (hcum[i] or 0) > 0 or (acum[i] or 0) > 0:
            played = i + 1
    if played == 0:
        return None, 0
    if status == 'finished':
        played = max(4, played)
    hp, ap = [], []
    prev_h = prev_a = 0
    for i in range(played):
        hp.append((hcum[i] or 0) - prev_h)
        ap.append((acum[i] or 0) - prev_a)
        prev_h, prev_a = (hcum[i] or 0), (acum[i] or 0)
    labels = ['1Q', '2Q', '3Q', '4Q'] + [('연장' if i == 0 else f'연장{i + 1}') for i in range(max(0, played - 4))]
    cur = -1 if status == 'finished' else played - 1
    return {'labels': labels, 'home': hp, 'away': ap, 'cur': cur}, played


def _wkbl_public_games_pc(date_kst):
    """WKBL PC 일정(inc_list · goLive game_no 포함) + 실시간 기록 XML(0원) 파서.
    · 종료: 일정 행의 점수(공식) · 진행 중: path_live_player 누적 쿼터 점수 → 스코어·현재 쿼터
    · 진행 전: upcoming · 실패·불일치 시 값 없음(가짜 값 0건). 반환 (games, err, requests)."""
    ds = str(date_kst or '')
    d = ds.replace('-', '')
    ym = d[:6]
    reqs = 0
    txt, err = public_get_text(WKBL_PC_SCHEDULE_URL, headers={'Accept': 'text/html,*/*;q=0.8'})
    reqs += 1
    if err or not txt:
        return [], err or 'empty', reqs
    ms = re.search(r"season_gu\s*=\s*['\"]?(\d+)", txt)
    if not ms:
        return [], 'season_gu missing', reqs
    sg = ms.group(1)
    q = urllib.parse.urlencode({'season_gu': sg, 'ym': ym, 'viewType': '1', 'gun': '1'})
    inc, err2 = public_get_text(f'{WKBL_PC_LIST_URL}?{q}', headers=WKBL_PC_HEADERS)
    reqs += 1
    if err2 or not inc:
        return [], err2 or 'empty', reqs
    out = []
    for rm in re.finditer(r'<tr id="(\d{8})"[^>]*>(.*?)</tr>', inc, re.S):
        if rm.group(1) != d:
            continue
        body = rm.group(2)
        codes = re.findall(r'teamlogo_(\d+)\.png', body)
        if len(codes) < 2:
            continue
        hcode, acode = codes[0], codes[1]
        if hcode not in WKBL_TEAM_META or acode not in WKBL_TEAM_META:
            continue
        scores = [int(v) for v in re.findall(r'<em class="txt_score">\s*(\d+)\s*</em>', body)]
        tm = re.search(r'<td>\s*(\d{1,2}:\d{2})\s*</td>', body)
        vm = re.search(r'<td class="language"[^>]*data-kr="([^"]+)"', body)
        gl = re.search(r"goLive\(\s*'(\d+)'\s*,\s*(\d+)\s*\)", body)
        game_type, game_no = (gl.group(1), gl.group(2)) if gl else ('', '')
        finished = ('/game/result.asp' in body) and len(scores) >= 2
        kickoff = _hhmm_kickoff_iso(ds, tm.group(1).replace(':', '') if tm else '')
        home_name, home_short = WKBL_TEAM_META[hcode][0], WKBL_TEAM_META[hcode][1]
        away_name, away_short = WKBL_TEAM_META[acode][0], WKBL_TEAM_META[acode][1]
        gmkey = f'{sg}-{game_type}-{game_no}' if (game_type and game_no) else ''
        hcum = acum = None
        status, score, periods, quarter = 'upcoming', None, None, ''
        clock_sec = 0
        if gmkey:
            hcum, acum, lerr, lreq = _wkbl_live_cumulative(sg, game_type, game_no)
            reqs += lreq
            if lerr:
                hcum = acum = None
        if finished:
            hs, as_ = scores[0], scores[1]
            status, score = 'finished', {'home': hs, 'away': as_}
            if hcum:
                p, _played = _wkbl_periods_from_cum(hcum, acum, 'finished')
                if p and sum(p['home']) == hs and sum(p['away']) == as_:
                    periods = p
        elif hcum and (sum(hcum) > 0 or sum(acum) > 0):
            p, played = _wkbl_periods_from_cum(hcum, acum, 'live')
            li = played - 1
            hs, as_ = hcum[li], acum[li]
            if hs > 0 or as_ > 0:
                status, score, periods = 'live', {'home': hs, 'away': as_}, p
                quarter = f'Q{li + 1}' if li < 4 else 'OT'
                clock_sec = li * 720
        out.append({'league_id': 'wkbl', 'gmkey': gmkey, 'season_gu': sg, 'game_type': game_type, 'game_no': game_no,
                    'home_code': hcode, 'away_code': acode,
                    'home_name': home_name, 'home_short': home_short,
                    'away_name': away_name, 'away_short': away_short,
                    'home_raw': home_name, 'away_raw': away_name,
                    'kickoff': kickoff, 'venue': html.unescape(vm.group(1)).strip() if vm else '', 'round': '',
                    'score': score, 'status': status, 'quarter': quarter, 'periods': periods, 'clock_sec': clock_sec})
    return out, None, reqs


def _wkbl_public_games_mobile(date_kst):
    """WKBL 공식 모바일 일정·결과(0원) 파서 (PC 파서 실패 시 폴백). 반환 (games, err, requests)."""
    ym = str(date_kst or '')[:7].replace('-', '')
    txt, err = public_get_text(f"{WKBL_MOBILE_SCHEDULE_URL}?{urllib.parse.urlencode({'sch_ym': ym})}", headers=WKBL_PUBLIC_HEADERS)
    if err or not txt:
        return [], err or 'empty', 1
    ds = str(date_kst or '')
    mmdd = f'{ds[5:7]}.{ds[8:10]}' if len(ds) >= 10 else ''
    out = []
    for href, body in re.findall(r'<li>\s*<a href="([^"]*)"[^>]*class="link_detail">(.*?)</a>\s*</li>', txt, re.S):
        dm = re.search(r'<span class="date">\s*([0-9]{1,2}\.[0-9]{1,2})\s*</span>', body)
        if not dm or dm.group(1) != mmdd:
            continue
        teams = []
        for blk in re.findall(r'<div class="wrap_team">(.*?)</div>', body, re.S):
            cm = re.search(r'teamlogo_(\d+)\.png', blk)
            nm = re.search(r'<strong class="team_name">\s*([^<]+?)\s*</strong>', blk)
            sm2 = re.search(r'<em>\s*(\d+)\s*</em>', blk)
            if not cm or not nm:
                continue
            teams.append({'code': cm.group(1), 'schedule_name': html.unescape(nm.group(1)).strip(),
                          'score': int(sm2.group(1)) if sm2 else None})
        if len(teams) != 2:
            continue
        hcode, acode = teams[0]['code'], teams[1]['code']
        # WKBL 6개 구단 코드가 모두 있는 1군 리그 경기만 (박신자컵 등 국제팀 경기 제외)
        if hcode not in WKBL_TEAM_META or acode not in WKBL_TEAM_META:
            continue
        hs, as_ = teams[0]['score'], teams[1]['score']
        # 결과 페이지 링크(result.asp) + 양 팀 숫자 스코어가 모두 있을 때만 종료로 인정
        finished = ('result.asp' in str(href or '')) and hs is not None and as_ is not None
        out.append({'league_id': 'wkbl', 'gmkey': '', 'home_code': hcode, 'away_code': acode,
                    'home_name': WKBL_TEAM_META[hcode][0], 'home_short': WKBL_TEAM_META[hcode][1],
                    'away_name': WKBL_TEAM_META[acode][0], 'away_short': WKBL_TEAM_META[acode][1],
                    'home_raw': WKBL_TEAM_META[hcode][0], 'away_raw': WKBL_TEAM_META[acode][0],
                    'kickoff': '', 'venue': '', 'round': '',
                    'score': {'home': hs, 'away': as_} if finished else None,
                    'status': 'finished' if finished else 'upcoming', 'quarter': '', 'periods': None, 'clock_sec': 0})
    return out, None, 1


def _wkbl_public_games(date_kst):
    """WKBL 공식 경기 목록(0원) — PC 일정+실시간 XML 우선, 실패 시 모바일 일정 폴백."""
    try:
        games, err, reqs = _wkbl_public_games_pc(date_kst)
    except Exception as e:  # noqa: BLE001
        games, err, reqs = [], f'{type(e).__name__}: {e}', 1
    if err is None:
        return games, None, reqs
    mobile, merr, mreqs = _wkbl_public_games_mobile(date_kst)
    if mobile:
        return mobile, None, reqs + mreqs
    return [], err or merr, reqs + mreqs


def _supp_team_hit(team, code, meta_map, aliases=None):
    """기존 경기 팀(home/away)이 공식 팀 코드와 같은 팀인지 한글명·짧은 이름·별칭으로 확인."""
    meta = meta_map.get(str(code or ''))
    if not meta or not isinstance(team, dict):
        return False
    blob = _ko_key(team.get('name')) + '|' + _ko_key(team.get('short'))
    for c in [meta[0], meta[1]] + list((aliases or {}).get(str(code), ())):
        k = _ko_key(c)
        if k and k in blob:
            return True
    return False


def _kblwkbl_new_match(lid, og, date_kst):
    """공식(KBL·WKBL) 0원 응답 → teamlook 경기 레코드 1건 (API-Sports 정지로 목록이 비었을 때 오늘 목록을 채운다).
    · id: kbl-{gmkey} / wkbl-{season_gu}-{game_type}-{game_no}
    · 실제 응답 값만 사용(가짜 값 0건) · kickoff 가 없으면 None."""
    kick = str(og.get('kickoff') or '').strip()
    if not kick:
        return None
    status = og.get('status')
    if status not in ('upcoming', 'live', 'finished'):
        return None
    hc, ac = og['home_code'], og['away_code']
    if lid == 'kbl':
        hm, am = KBL_TEAM_META[hc], KBL_TEAM_META[ac]
        gmkey = str(og.get('gmkey') or '').strip()
        if not gmkey:
            return None
        mid = f'kbl-{gmkey}'
        home_id, away_id = f'kbl-t{hc}', f'kbl-t{ac}'
        league, league_raw = 'KBL', 'KBL'
        hlogo = KBL_TEAM_LOGOS.get(hc, '')
        alogo = KBL_TEAM_LOGOS.get(ac, '')
        round_name = str(og.get('round') or '')
    else:
        hm, am = WKBL_TEAM_META[hc], WKBL_TEAM_META[ac]
        gmkey = str(og.get('gmkey') or '').strip()
        if not gmkey:
            return None
        mid = f'wkbl-{gmkey}'
        home_id, away_id = f'wkbl-t{hc}', f'wkbl-t{ac}'
        league, league_raw = 'WKBL', 'WKBL'
        hlogo = f'https://www.wkbl.or.kr/static/images/team/teamlogo_{hc}.png'
        alogo = f'https://www.wkbl.or.kr/static/images/team/teamlogo_{ac}.png'
        round_name = ''
    q = str(og.get('quarter') or '').strip()
    period, is_ot, qko = _basketball_quarter_info(q)
    if status == 'live':
        # v3.5.1 — 'LIVE' 로 뭉개지 않고 현재 쿼터 표기('1쿼터 진행' · 연장이면 '연장 진행') · Worker 오버레이가 남은 시간을 더한다('1쿼터 5:16')
        short = 'OT' if (is_ot or (period and period > 4)) else (f'Q{period}' if period else 'LIVE')
        long_ = '진행 중'
        clock = f'{qko} 진행' if qko else '진행 중'
        clock_sec = int(og.get('clock_sec') or (((period - 1) * 720) if (period and 1 <= period <= 4) else (4 * 720 if period and period > 4 else 0)))
    elif status == 'finished':
        ot = bool(og.get('periods') and len(og['periods'].get('labels') or []) > 4)
        short = 'AOT' if ot else 'FT'
        long_ = '종료'
        clock = '연장 종료' if ot else '종료'
        clock_sec = 0
    else:
        short, long_, clock, clock_sec = 'NS', '예정', '', 0
    sc = og.get('score') if status != 'upcoming' else None
    if status != 'upcoming' and not (isinstance(sc, dict) and sc.get('home') is not None and sc.get('away') is not None):
        return None
    return {
        'id': mid, 'sport': 'basketball', 'api_id': None, 'league_id': lid, 'league': league, 'league_raw': league_raw,
        'league_logo': '', 'country_flag': '', 'country': '대한민국', 'country_raw': 'South Korea',
        'round': round_name, 'venue': str(og.get('venue') or ''), 'status': status, 'status_short': short,
        'status_long': long_, 'kickoff': kick,
        'home': {'id': home_id, 'name': hm[0], 'short': hm[1], 'badge': team_badge(hm[1]), 'logo': hlogo,
                 'name_raw': str(og.get('home_raw') or hm[0])},
        'away': {'id': away_id, 'name': am[0], 'short': am[1], 'badge': team_badge(am[1]), 'logo': alogo,
                 'name_raw': str(og.get('away_raw') or am[0])},
        'score': {'home': sc['home'], 'away': sc['away']} if sc else None,
        'elapsed': None, 'clock': clock, 'clock_sec': clock_sec,
        'periods': og.get('periods') or None, 'major': True,
    }


def collect_kbl_wkbl_supplement(date_kst, prev, matches, now, now_iso):
    """v3.3.3 / v3.4.0 — KBL·WKBL 공식 API(0원) 스코어·상태 반영.
    · 같은 리그·같은 두 팀의 기존 경기는 id·팀 정보를 유지한 채 상태·스코어·쿼터점수만 덮어쓴다.
    · v3.4.0 — 기존 경기가 없으면(API-Sports 정지) 오늘(KST) 공식 경기를 새 경기로 추가한다(kbl-… / wkbl-…).
    · 오늘(KST) 경기만 · 실패/불일치 시 기존 값 유지(가짜 값 0건) · API-Sports / SportsAPI Pro 호출 0회.
    """
    meta = {'source': 'kbl-wkbl-public', 'events': 0, 'matched': 0, 'updated': 0, 'added': 0, 'added_ids': [],
            'updated_ids': [], 'skipped': [],
            'errors': [], 'requests': 0, 'api_calls': 0,
            'leagues': {'kbl': {'events': 0, 'updated': 0, 'added': 0, 'errors': [], 'requests': 0},
                        'wkbl': {'events': 0, 'updated': 0, 'added': 0, 'errors': [], 'requests': 0}}}
    merged = [dict(m) for m in (matches or []) if isinstance(m, dict)]
    if not date_kst:
        return merged, meta
    league_games, meta_maps = {}, {'kbl': KBL_TEAM_META, 'wkbl': WKBL_TEAM_META}
    aliases = {'wkbl': WKBL_SCHEDULE_ALIASES}
    for lid, fn in (('kbl', _kbl_public_games), ('wkbl', _wkbl_public_games)):
        try:
            games, err, reqs = fn(date_kst)
        except Exception as e:  # noqa: BLE001
            games, err, reqs = [], f'{type(e).__name__}: {e}', 1
        meta['requests'] += reqs
        meta['leagues'][lid]['requests'] += reqs
        if err:
            meta['errors'].append({'league': lid, 'error': str(err)[:120]})
            meta['leagues'][lid]['errors'].append(str(err)[:120])
            continue
        league_games[lid] = games
        meta['leagues'][lid]['events'] = len(games)
    for lid in ('kbl', 'wkbl'):
        mm = meta_maps[lid]
        for og in league_games.get(lid) or []:
            meta['events'] += 1
            hit_idx = None
            for i, m in enumerate(merged):
                if m.get('sport') != 'basketball' or str(m.get('league_id') or '') != lid:
                    continue
                if (_supp_team_hit(m.get('home') or {}, og['home_code'], mm, aliases.get(lid))
                        and _supp_team_hit(m.get('away') or {}, og['away_code'], mm, aliases.get(lid))):
                    hit_idx = i
                    break
            if hit_idx is None:
                nm = _kblwkbl_new_match(lid, og, date_kst)
                if nm:
                    merged.append(nm)
                    meta['matched'] += 1
                    meta['added'] += 1
                    meta['added_ids'].append(nm['id'])
                    meta['leagues'][lid]['added'] += 1
                else:
                    meta['skipped'].append({'league': lid, 'home': og.get('home_short'), 'away': og.get('away_short'),
                                            'why': 'no matching match'})
                continue
            meta['matched'] += 1
            cur = merged[hit_idx]
            if og['status'] not in ('finished', 'live'):
                continue
            sc = og.get('score') or {}
            cur_sc = cur.get('score') if isinstance(cur.get('score'), dict) else {}
            same_score = cur_sc and to_int(cur_sc.get('home')) == sc.get('home') and to_int(cur_sc.get('away')) == sc.get('away')
            if str(cur.get('status') or '') == og['status'] and same_score and og['status'] == 'finished':
                continue
            if og['status'] == 'finished':
                periods = og.get('periods') if isinstance(og.get('periods'), dict) else None
                preq = 0
                if not periods and lid == 'kbl' and og.get('gmkey'):
                    periods, perr, preq = _kbl_public_periods(og['gmkey'], sc)
                    meta['requests'] += preq
                    meta['leagues'][lid]['requests'] += preq
                    if perr:
                        meta['leagues'][lid]['errors'].append({'gmkey': og['gmkey'], 'error': str(perr)[:120]})
                ot = bool(periods and len(periods.get('labels') or []) > 4)
                cur['status'] = 'finished'
                cur['status_short'] = 'AOT' if ot else 'FT'
                cur['status_long'] = '종료'
                cur['score'] = {'home': sc['home'], 'away': sc['away']}
                cur['clock'] = '연장 종료' if ot else '종료'
                cur['clock_sec'] = 0
                cur['elapsed'] = None
                if periods:
                    cur['periods'] = periods
            else:  # live — KBL 목록의 playingQuarter · WKBL 은 실시간 XML 의 현재 쿼터(시계 값은 공식 응답에 없음)
                q = str(og.get('quarter') or '').strip()
                period, is_ot, qko = _basketball_quarter_info(q)
                periods = og.get('periods') if isinstance(og.get('periods'), dict) else None
                if not periods and lid == 'kbl' and og.get('gmkey'):
                    periods, perr, preq = _kbl_public_periods(og['gmkey'], sc)
                    meta['requests'] += preq
                    meta['leagues'][lid]['requests'] += preq
                    if perr:
                        meta['leagues'][lid]['errors'].append({'gmkey': og['gmkey'], 'error': str(perr)[:120]})
                    if periods and period:
                        periods['cur'] = (period - 1) if 1 <= period <= 4 else 4
                cur['status'] = 'live'
                cur['status_long'] = '진행 중'
                cur['status_short'] = 'OT' if (is_ot or (period and period > 4)) else (f'Q{period}' if period else 'LIVE')
                cur['score'] = {'home': sc['home'], 'away': sc['away']}
                # v3.5.0 — 'LIVE' 로 뭉개지 않고 현재 쿼터를 표기한다(Worker 오버레이가 남은 시간까지 보완: '1쿼터 5:16')
                cur['clock'] = f'{qko} 진행' if qko else '진행 중'
                cur['clock_sec'] = int(og.get('clock_sec') or (((period - 1) * 720) if (period and 1 <= period <= 4) else (4 * 720 if period and period > 4 else 0)))
                cur['elapsed'] = None
                if periods:
                    cur['periods'] = periods
            meta['updated'] += 1
            meta['leagues'][lid]['updated'] += 1
            meta['updated_ids'].append(cur.get('id'))
    return merged, meta


# ════════════════════════════════════════════════════════════════════════════
#  v3.3.4 — 0원 공식 공개 API 상세 기록 수집 (KBL · NBA ESPN · WKBL · KOVO V리그)
#    · API-Sports / SportsAPI Pro 호출 0회 · 실제 공식 응답에 있는 값만 반영(가짜 값 0건)
#    · KBL : api.kbl.or.kr /match/{gmkey} · /player-stat · /team-record · /text-cast?quarterList=Q1..Q4
#            → 선수 박스스코어 · 팀 스탯 · 선발(startFlag) · firsts(첫 득점·첫 3점·첫 자유투 — 문자중계 득점 코드 201/207/205/203)
#    · NBA : site.api.espn.com summary(박스스코어 · 팀 스탯 · plays 의 scoringPlay → firsts)
#    · WKBL: www.wkbl.or.kr/game/ajax/ajax_game_result_2.asp (선수 박스스코어 · 팀 합계 — 선발 표시 없음 · firsts 없음)
#    · KOVO: user-api.kovo.co.kr/stat/game-schedule/{gnum} (선수 기록 · 팀 스탯 · 세트 스코어 · 1세트 선발 ynS1)
# ════════════════════════════════════════════════════════════════════════════
ESPN_NBA_SCOREBOARD_URL = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates={dates}'
ESPN_NBA_SUMMARY_URL = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event={event}'
WKBL_PC_BASE = 'https://www.wkbl.or.kr'
KOVO_API_BASE = 'https://user-api.kovo.co.kr'
KOVO_HEADERS = {'Accept': 'application/json', 'Accept-Language': 'ko', 'X-Service-Name': 'user'}
KBL_CAST_SCORING = {'201': 2, '207': 2, '205': 3, '203': 1}   # KBL 공식 문자중계 코드: 2점슛·덩크·3점슛·자유투 성공
OFFICIAL_LIVE_COOLDOWN_SEC = 480                              # 진행 중 경기 상세는 8분 간격으로만 다시 받는다


def _official_firsts(entries, now_iso):
    """농구 득점 순서(시간순) → firsts(첫 득점·첫 3점·첫 자유투) + scoringLog(압축)."""
    if not entries:
        return None, None
    log_src = entries[-SP_MAX_LOG:] if len(entries) > SP_MAX_LOG else entries
    scoring_log = [
        {'p': e['period'], 'r': e['remainingSec'], 'h': 1 if e['isHome'] else 0,
         'hs': e['homeScore'], 'as': e['awayScore'], 'n': e['player'], 'c': e['points']}
        for e in log_src
    ]
    firsts = {
        'schema': FIRSTS_SCHEMA,
        'updated_at': now_iso,
        'incident_count': len(entries),
        'scoring_log_count': len(scoring_log),
        'firstScore': entries[0],
        'first3pt': next((e for e in entries if e['points'] == 3), None),
        'firstFt': next((e for e in entries if e['points'] == 1), None),
    }
    return firsts, scoring_log


def _espn_minutes_sec(txt):
    """v3.3.26 — ESPN NBA MIN: 콜론 없는 숫자("33")는 '분'(×60초 = 1980) · "33:15" 는 분:초 그대로.
    (이전 버그: "33" 을 33초로 읽어 대칭 표·정렬이 0:33 으로 나왔다)"""
    t = str(txt or '').strip()
    if not t:
        return 0
    if ':' in t:
        return minutes_to_sec(t)
    try:
        return max(0, int(round(float(t) * 60)))
    except ValueError:
        return 0


def _official_secs_from_clock(txt):
    """'10:42' → 642 / '40.5' → 41 (남은 시간 초)."""
    t = str(txt or '').strip()
    if not t:
        return 0
    if ':' in t:
        return minutes_to_sec(t)
    try:
        return max(0, int(round(float(t))))
    except ValueError:
        return 0


def _kbl_period_label(q):
    q = str(q or '').upper()
    if q in ('Q1', 'Q2', 'Q3', 'Q4'):
        return q
    m = re.match(r'^(?:EQ|X|OT)(\d*)$', q)
    if m:
        n = to_int(m.group(1)) or 1
        return '연장' if n <= 1 else f'연장{n}'
    return q or 'Q'


# ── KBL (api.kbl.or.kr · 0원) ───────────────────────────────────────────────
def _kbl_match_gmkey(m, games):
    for og in games or []:
        if _supp_team_hit(m.get('home') or {}, og.get('home_code'), KBL_TEAM_META) and _supp_team_hit(m.get('away') or {}, og.get('away_code'), KBL_TEAM_META):
            return og
    return None


def _kbl_fetch_detail_bundle(gmkey, meta, kmeta):
    """KBL 공식 상세 응답 — /match/{gmkey} · /player-stat · /team-record · 문자중계(Q1~Q4+연장)."""
    base = f'https://api.kbl.or.kr/match/{urllib.parse.quote(str(gmkey), safe="")}'

    def get(url):
        meta['requests'] += 1
        doc, err = public_get_json(url, headers=KBL_PUBLIC_HEADERS)
        if err:
            kmeta['errors'].append(f'{urllib.parse.unquote(url.split("/match/")[-1])[:40]}: {str(err)[:70]}')
        return doc

    info = get(base)
    if not isinstance(info, dict):
        return None
    trec = info.get('teamrecords') or {}
    heq = (trec.get('home') or {}).get('scoreeq') if isinstance(trec.get('home'), dict) else None
    ot_n = len(heq) if isinstance(heq, list) else 0
    qs = ['Q1', 'Q2', 'Q3', 'Q4'] + [f'EQ{i}' for i in range(1, ot_n + 1)]
    cast = []
    for q in qs:
        doc = get(f'{base}/text-cast?quarterList={q}')
        if isinstance(doc, list):
            cast.extend(doc)
    pstat = get(f'{base}/player-stat')
    trecord = get(f'{base}/team-record')
    return {'info': info, 'player_stat': pstat, 'team_record': trecord, 'cast': cast}


def _kbl_official_detail(match, info, player_stat, team_record, cast_events, now_iso):
    """KBL 공식 API 응답 → detail 1건(KBL 값만) · 필수 값이 없으면 None."""
    game = (info or {}).get('game') or {}
    tcode_h, tcode_a = str(game.get('tcodeH') or ''), str(game.get('tcodeA') or '')
    if not tcode_h or not tcode_a or not isinstance(player_stat, list) or not isinstance(team_record, list):
        return None
    rec_by = {}
    for r in team_record:
        if isinstance(r, dict) and r.get('tcode') and isinstance(r.get('records'), dict):
            rec_by[str(r['tcode'])] = r['records']
    if tcode_h not in rec_by or tcode_a not in rec_by:
        return None

    def team_stats(r):
        fgt, fgtA = to_int(r.get('fgt')), to_int(r.get('fgtA'))
        fg2, fg2A = to_int(r.get('fg')), to_int(r.get('fgA'))
        tp, tpA = to_int(r.get('threep')), to_int(r.get('threepA'))
        ft, ftA = to_int(r.get('ft')), to_int(r.get('ftA'))
        if None in (fgt, fgtA, fg2, fg2A, tp, tpA, ft, ftA):
            return None
        return {
            'fg': {'made': fgt, 'att': fgtA, 'pct': pct_of(fgt, fgtA)},
            'fg2': {'made': fg2, 'att': fg2A, 'pct': pct_of(fg2, fg2A)},
            'tp': {'made': tp, 'att': tpA, 'pct': pct_of(tp, tpA)},
            'ft': {'made': ft, 'att': ftA, 'pct': pct_of(ft, ftA)},
            'rebounds': to_int(r.get('rb')) or 0, 'assists': to_int(r.get('ast')) or 0,
            'steals': to_int(r.get('stl')) or 0, 'blocks': to_int(r.get('bs')) or 0, 'turnovers': to_int(r.get('to')) or 0,
        }

    hs_t, as_t = team_stats(rec_by[tcode_h]), team_stats(rec_by[tcode_a])
    if not hs_t or not as_t:
        return None

    sides = {'home': {'starters': [], 'bench': []}, 'away': {'starters': [], 'bench': []}}
    for p in player_stat:
        if not isinstance(p, dict):
            continue
        pl = p.get('player') or {}
        r = p.get('records') or {}
        tc = str(pl.get('tcode') or '')
        side = 'home' if tc == tcode_h else ('away' if tc == tcode_a else None)
        if not side:
            continue
        name = re.sub(r'\s+', ' ', str(pl.get('pname') or '')).strip()
        if not name:
            continue
        mins = to_int(r.get('playMin')) or 0
        secs = to_int(r.get('playSec')) or 0
        min_sec = mins * 60 + secs
        row = {
            'id': str(pl.get('pcode') or ''),
            'name': name,
            # v3.3.23 — KBL 공식 player-stat 원문의 등번호(backNum) · 포지션(GD/FD/C)
            'no': str(pl.get('backNum') or '').strip(),
            'pos_raw': str(pl.get('pos') or '').strip(),
            'minutes': f'{mins}:{secs:02d}' if min_sec else '',
            'min_sec': min_sec,
            'points': to_int(r.get('score')) or 0,
            'fg2': {'made': to_int(r.get('fg')) or 0, 'att': to_int(r.get('fgA')) or 0},
            'tp': {'made': to_int(r.get('threep')) or 0, 'att': to_int(r.get('threepA')) or 0},
            'ft': {'made': to_int(r.get('ft')) or 0, 'att': to_int(r.get('ftA')) or 0},
            'rebounds': to_int(r.get('rb')) or 0, 'assists': to_int(r.get('ast')) or 0,
            'steals': to_int(r.get('stl')) or 0, 'blocks': to_int(r.get('bs')) or 0, 'turnovers': to_int(r.get('to')) or 0,
        }
        # KBL 공식 startFlag=1 선발 5명
        kind = 'starters' if to_int(p.get('startFlag')) == 1 else 'bench'
        sides[side][kind].append(row)
    for side in ('home', 'away'):
        for kind in ('starters', 'bench'):
            sides[side][kind].sort(key=lambda x: (-x['min_sec'], x['name']))
    if not any(sides[s][k] for s in ('home', 'away') for k in ('starters', 'bench')):
        return None

    detail = assemble_basketball_detail(match, hs_t, as_t, sides, now_iso)
    if not detail:
        return None
    detail['detail_source'] = 'kbl-official'
    detail['date_kst'] = str(match.get('kickoff') or '')[:10]

    # ── 문자중계에서 실제 득점 순서만 뽑아 firsts · scoringLog ──
    evs = [e for e in (cast_events or []) if isinstance(e, dict) and str(e.get('a') or '') in KBL_CAST_SCORING]
    evs.sort(key=lambda x: (to_int(x.get('n')) or 0))
    h_sc = to_int((match.get('score') or {}).get('home'))
    a_sc = to_int((match.get('score') or {}).get('away'))
    entries = []
    hs_run = as_run = 0
    for e in evs:
        tc = str(e.get('t') or '')
        side = 'home' if tc == tcode_h else ('away' if tc == tcode_a else None)
        if not side:
            continue
        pts = KBL_CAST_SCORING[str(e.get('a'))]
        if side == 'home':
            hs_run += pts
        else:
            as_run += pts
        rem = (to_int(e.get('m')) or 0) * 60 + (to_int(e.get('s')) or 0)
        team = match.get(side) or {}
        entries.append({
            'side': side, 'isHome': side == 'home',
            'teamName': team.get('name') or '', 'teamShort': team.get('short') or '',
            'player': re.sub(r'\s+', ' ', str(e.get('p') or '')).strip(),
            'class': 'threePoints' if pts == 3 else ('onePoint' if pts == 1 else 'twoPoints'),
            'points': pts, 'period': _kbl_period_label(e.get('q')), 'remainingSec': rem,
            'remaining': '%d:%02d' % (rem // 60, rem % 60),
            'homeScore': hs_run, 'awayScore': as_run, 'score': '%d:%d' % (hs_run, as_run),
        })
    # 문자중계 합계가 공식 최종 스코어와 정확히 같을 때만 반영(불일치 → firsts 없음)
    if entries and h_sc is not None and a_sc is not None and hs_run == h_sc and as_run == a_sc:
        firsts, scoring_log = _official_firsts(entries, now_iso)
        if firsts:
            detail['firsts'] = firsts
            detail['scoringLog'] = scoring_log or []
    if BANNED_RE.search(json.dumps(detail, ensure_ascii=False)):
        return None
    return detail


# ── NBA (ESPN 공개 summary JSON · 0원) ─────────────────────────────────────
def _espn_find_event(m, events):
    """우리 경기(홈·원정 영문 원문)와 ESPN 스코어보드 이벤트를 팀명으로 맞춘다."""
    def names_of(t):
        return [x for x in [t.get('name_raw'), t.get('name')] if x]

    def hit(ours, espn_names):
        for ours_raw in ours:
            k = _ko_key(ours_raw)
            if not k:
                continue
            for en in espn_names:
                ek = _ko_key(en)
                if not ek:
                    continue
                if k == ek or k.endswith(' ' + ek) or ek.endswith(' ' + k):
                    return True
        return False

    ours_h = names_of(m.get('home') or {})
    ours_a = names_of(m.get('away') or {})
    if not ours_h or not ours_a:
        return None
    for ev in events or []:
        comps = ((ev.get('competitions') or [{}])[0]).get('competitors') or []
        side_names = {}
        for c in comps:
            t = c.get('team') or {}
            if c.get('homeAway') in ('home', 'away'):
                side_names[c['homeAway']] = [x for x in [t.get('displayName'), t.get('shortDisplayName'), t.get('name'), t.get('abbreviation'), t.get('location')] if x]
        if hit(ours_h, side_names.get('home') or []) and hit(ours_a, side_names.get('away') or []):
            return ev
    return None


def _espn_made_att(v):
    m = re.match(r'^\s*(\d+)\s*-\s*(\d+)\s*$', str(v or ''))
    return (int(m.group(1)), int(m.group(2))) if m else None


def _espn_nba_official_detail(match, doc, now_iso):
    """ESPN NBA summary → detail 1건 (박스스코어 · 팀 스탯 · plays 의 firsts)."""
    if not isinstance(doc, dict):
        return None
    bs = doc.get('boxscore') or {}
    teams = bs.get('teams') or []
    players_blocks = bs.get('players') or []
    if not isinstance(teams, list) or len(teams) < 2 or not isinstance(players_blocks, list):
        return None
    side_of_tid = {}
    for t in teams:
        if not isinstance(t, dict):
            continue
        tid = str(((t.get('team') or {}).get('id')) or '')
        side = t.get('homeAway')
        if tid and side in ('home', 'away'):
            side_of_tid[tid] = side
    if set(side_of_tid.values()) != {'home', 'away'}:
        return None

    def team_stats(t):
        st = {}
        for s in t.get('statistics') or []:
            if isinstance(s, dict) and s.get('name'):
                st[str(s['name'])] = s.get('displayValue')
        fg = _espn_made_att(st.get('fieldGoalsMade-fieldGoalsAttempted'))
        tp = _espn_made_att(st.get('threePointFieldGoalsMade-threePointFieldGoalsAttempted'))
        ft = _espn_made_att(st.get('freeThrowsMade-freeThrowsAttempted'))
        if not fg or not tp or not ft:
            return None
        fg2m, fg2a = fg[0] - tp[0], fg[1] - tp[1]
        to = to_int(st.get('turnovers'))
        if to is None:
            to = to_int(st.get('totalTurnovers')) or 0
        return {
            'fg': {'made': fg[0], 'att': fg[1], 'pct': pct_of(fg[0], fg[1])},
            'fg2': {'made': fg2m, 'att': fg2a, 'pct': pct_of(fg2m, fg2a)},
            'tp': {'made': tp[0], 'att': tp[1], 'pct': pct_of(tp[0], tp[1])},
            'ft': {'made': ft[0], 'att': ft[1], 'pct': pct_of(ft[0], ft[1])},
            'rebounds': to_int(st.get('totalRebounds')) or 0,
            'assists': to_int(st.get('assists')) or 0,
            'steals': to_int(st.get('steals')) or 0,
            'blocks': to_int(st.get('blocks')) or 0,
            'turnovers': to or 0,
        }

    stats_by_side = {}
    for t in teams:
        if not isinstance(t, dict):
            continue
        tid = str(((t.get('team') or {}).get('id')) or '')
        side = side_of_tid.get(tid)
        if side:
            stats_by_side[side] = team_stats(t)
    if not stats_by_side.get('home') or not stats_by_side.get('away'):
        return None

    sides = {'home': {'starters': [], 'bench': []}, 'away': {'starters': [], 'bench': []}}
    player_names = {}
    for blk in players_blocks:
        if not isinstance(blk, dict):
            continue
        tid = str(((blk.get('team') or {}).get('id')) or '')
        side = side_of_tid.get(tid)
        if not side:
            continue
        for st in blk.get('statistics') or []:
            if not isinstance(st, dict):
                continue
            keys = [str(k) for k in (st.get('keys') or [])]
            if 'points' not in keys:
                continue
            for a in st.get('athletes') or []:
                if not isinstance(a, dict):
                    continue
                ath = a.get('athlete') or {}
                name = re.sub(r'\s+', ' ', str(ath.get('displayName') or '')).strip()
                if not name:
                    continue
                name = _pn(name)  # v3.3.15 — NBA 선수명 한글화(사전 + 음차 규칙)
                player_names[str(ath.get('id') or '')] = name
                if a.get('didNotPlay'):
                    continue
                vals = a.get('stats') if isinstance(a.get('stats'), list) else []

                def gv(key):
                    return vals[keys.index(key)] if key in keys and keys.index(key) < len(vals) else ''

                mins_txt = str(gv('minutes') or '').strip()
                # v3.3.26 — ESPN NBA MIN "33" = 33분(1980초) · "33:15" 는 분:초 그대로
                min_sec = _espn_minutes_sec(mins_txt) if mins_txt else 0
                fg_v = _espn_made_att(gv('fieldGoalsMade-fieldGoalsAttempted')) or (0, 0)
                tp_v = _espn_made_att(gv('threePointFieldGoalsMade-threePointFieldGoalsAttempted')) or (0, 0)
                ft_v = _espn_made_att(gv('freeThrowsMade-freeThrowsAttempted')) or (0, 0)
                row = {
                    'id': str(ath.get('id') or ''),
                    'name': name,
                    # v3.3.23 — ESPN athlete.jersey(등번호) · position.abbreviation(G/F/C)
                    'no': str(ath.get('jersey') or '').strip(),
                    'pos_raw': str((ath.get('position') or {}).get('abbreviation') or '').strip(),
                    'minutes': (f'{min_sec // 60}:{min_sec % 60:02d}' if min_sec else ''),
                    'min_sec': min_sec,
                    'points': to_int(gv('points')) or 0,
                    'fg2': {'made': fg_v[0] - tp_v[0], 'att': fg_v[1] - tp_v[1]},
                    'tp': {'made': tp_v[0], 'att': tp_v[1]},
                    'ft': {'made': ft_v[0], 'att': ft_v[1]},
                    'rebounds': to_int(gv('rebounds')) or 0,
                    'assists': to_int(gv('assists')) or 0,
                }
                kind = 'starters' if a.get('starter') else 'bench'
                sides[side][kind].append(row)
    for side in ('home', 'away'):
        for kind in ('starters', 'bench'):
            sides[side][kind].sort(key=lambda x: (-x['min_sec'], x['name']))
    if not any(sides[s][k] for s in ('home', 'away') for k in ('starters', 'bench')):
        return None

    detail = assemble_basketball_detail(match, stats_by_side['home'], stats_by_side['away'], sides, now_iso)
    if not detail:
        return None
    detail['detail_source'] = 'espn-nba'
    detail['date_kst'] = str(match.get('kickoff') or '')[:10]
    # v3.3.23 — ESPN header 의 팀 공식 대표색 → 코트 등번호 배지 색
    nba_colors = _fb_team_colors(doc)
    if nba_colors.get('home') and isinstance(detail.get('home'), dict):
        detail['home']['color'] = nba_colors['home']
    if nba_colors.get('away') and isinstance(detail.get('away'), dict):
        detail['away']['color'] = nba_colors['away']

    # ── plays 의 실제 득점(scoringPlay) → firsts · scoringLog ──
    plays = doc.get('plays') if isinstance(doc.get('plays'), list) else []
    entries = []
    for p in plays:
        if not isinstance(p, dict) or not p.get('scoringPlay'):
            continue
        pts = to_int(p.get('scoreValue')) or 0
        if pts <= 0:
            continue
        side = side_of_tid.get(str((p.get('team') or {}).get('id') or ''))
        if not side:
            continue
        per = to_int((p.get('period') or {}).get('number')) or 1
        if per <= 4:
            label = f'Q{per}'
        else:
            label = '연장' if per == 5 else f'연장{per - 4}'
        rem = _official_secs_from_clock((p.get('clock') or {}).get('displayValue'))
        pl_name = ''
        for part in p.get('participants') or []:
            aid = str(((part or {}).get('athlete') or {}).get('id') or '')
            if aid and aid in player_names:
                pl_name = player_names[aid]
                break
        team = match.get(side) or {}
        hs_after = to_int(p.get('homeScore'))
        as_after = to_int(p.get('awayScore'))
        if hs_after is None or as_after is None:
            continue
        entries.append({
            'side': side, 'isHome': side == 'home',
            'teamName': team.get('name') or '', 'teamShort': team.get('short') or '',
            'player': pl_name,
            'class': 'threePoints' if pts == 3 else ('onePoint' if pts == 1 else 'twoPoints'),
            'points': pts, 'period': label, 'remainingSec': rem,
            'remaining': '%d:%02d' % (rem // 60, rem % 60),
            'homeScore': hs_after, 'awayScore': as_after, 'score': '%d:%d' % (hs_after, as_after),
        })
    h_sc = to_int((match.get('score') or {}).get('home'))
    a_sc = to_int((match.get('score') or {}).get('away'))
    if entries and h_sc is not None and a_sc is not None and entries[-1]['homeScore'] == h_sc and entries[-1]['awayScore'] == a_sc:
        firsts, scoring_log = _official_firsts(entries, now_iso)
        if firsts:
            detail['firsts'] = firsts
            detail['scoringLog'] = scoring_log or []
    if BANNED_RE.search(json.dumps(detail, ensure_ascii=False)):
        return None
    return detail


# ════════════════════════════════════════════════════════════════════════════
#  v3.3.8 — 해외 5대 축구(EPL·라리가·분데스리가·세리에A·리그1) ESPN 공개 API(0원)
#            실시간 한글 문자 중계 — commentary · keyEvents → 한글 이벤트 한 줄
#    · API-Sports / SportsAPI Pro 추가 호출 0회 · 비용 0원
#    · 영어 원문 문장은 저장하지 않는다 — 종류·시간·팀·선수를 한글로 정제해
#      detail.scoringLog 에 [{t: '51분', k: 'goal', x: '…한글 한 줄…', s: 'home|away|', hs, as}] 로 넣는다
# ════════════════════════════════════════════════════════════════════════════
FB_DETAIL_LEAGUES = ('epl', 'laliga', 'bundesliga', 'seriea', 'ligue1')
FB_ESPN_PATHS = {'epl': 'soccer/eng.1', 'laliga': 'soccer/esp.1', 'bundesliga': 'soccer/ger.1',
                 'seriea': 'soccer/ita.1', 'ligue1': 'soccer/fra.1'}
FB_MAX_LOG = 180

# v3.3.15 — 선수명 한글화 사전(player_ko.json) + 영어→한글 음차 규칙 엔진
try:
    from player_ko import player_ko as _pn
except Exception:  # noqa: BLE001
    import os as _os, sys as _sys
    _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
    from player_ko import player_ko as _pn



def _fb_key(s):
    """팀·선수 이름 비교용 키 — 악센트·기호 제거, '&' → 'and'."""
    t = str(s or '').replace('&', ' and ').replace('’', "'")
    t = unicodedata.normalize('NFKD', t)
    t = ''.join(ch for ch in t if not unicodedata.combining(ch))
    t = re.sub(r"[^a-z0-9']+", ' ', t.lower())
    return re.sub(r'\s+', ' ', t).strip()


def _fb_name_hit(ours, theirs):
    a, b = _fb_key(ours), _fb_key(theirs)
    if not a or not b:
        return False
    if a == b:
        return True
    if b.startswith(a + ' ') or a.startswith(b + ' '):
        return True
    if b.endswith(' ' + a) or a.endswith(' ' + b):
        return True
    stop = {'fc', 'cf', 'afc', 'sc', 'club', 'the'}
    ta = [x for x in a.split() if x not in stop]
    tb = [x for x in b.split() if x not in stop]
    if not ta or not tb:
        return False
    small, big = (ta, tb) if len(ta) <= len(tb) else (tb, ta)
    return all(t in big for t in small)


def _fb_side_of(team_name, match):
    """ESPN 영문 팀명 → 우리 경기 home/away 판정."""
    if not team_name:
        return ''
    for side in ('home', 'away'):
        t = match.get(side) or {}
        for nm in (t.get('name_raw'), t.get('short_raw'), t.get('name'), t.get('short')):
            if nm and not has_hangul_str(nm) and _fb_name_hit(nm, team_name):
                return side
    ko = team_ko_lookup(team_name, match.get('league_id'))
    if ko:
        for side in ('home', 'away'):
            t = match.get(side) or {}
            if t.get('name') == ko[0]:
                return side
    return ''


def _fb_team_ko(team_name, match):
    """ESPN 영문 팀명 → 우리 경기의 한글 팀 정식명. 모르면 빈 문자열."""
    raw = str(team_name or '').strip()
    if not raw:
        return ''
    if has_hangul_str(raw):
        return raw
    side = _fb_side_of(raw, match)
    if side:
        t = match.get(side) or {}
        return str(t.get('name') or t.get('short') or '')
    ko = team_ko_lookup(raw, match.get('league_id'))
    if ko:
        return ko[0]
    return ''


def _fb_time_ko(display):
    """45'+2' → 전반 추가 2분 · 51' → 51분 · 90'+3' → 후반 추가 3분."""
    s = str(display or '').strip().replace('\u2032', "'")
    m = re.match(r"^(\d+)'(?:\s*\+\s*(\d+)')?$", s)
    if not m:
        return ''
    base = to_int(m.group(1))
    if base is None:
        return ''
    if m.group(2) is not None:
        half = '전반' if base <= 45 else '후반'
        return f'{half} 추가 {to_int(m.group(2))}분'
    return f'{base}분'


def _fb_score_line(match, s):
    """'Hull City 0, Leeds United 1.' → {h, a, hs, as, rest} (팀명은 한글)."""
    m = re.match(r'^(?P<h>.+?)\s+(?P<hs>\d+)\s*,\s*(?P<a>.+?)\s+(?P<as>\d+)\s*\.?\s*(?P<rest>.*)$', str(s or '').strip())
    if not m:
        return None
    hs, as_ = to_int(m.group('hs')), to_int(m.group('as'))
    h_ko = _fb_team_ko(m.group('h'), match) or str((match.get('home') or {}).get('name') or '')
    a_ko = _fb_team_ko(m.group('a'), match) or str((match.get('away') or {}).get('name') or '')
    return {'h': h_ko, 'a': a_ko, 'hs': hs, 'as': as_, 'rest': m.group('rest').strip()}


def _fb_loc_ko(desc):
    d = ' ' + str(desc or '').lower() + ' '
    table = [
        ('from outside the box', '박스 밖'),
        ('from the centre of the box', '박스 중앙'),
        ('from the center of the box', '박스 중앙'),
        ('from the left side of the box', '박스 왼쪽'),
        ('from the right side of the box', '박스 오른쪽'),
        ('from the left side of the six yard box', '골문 앞 왼쪽'),
        ('from the right side of the six yard box', '골문 앞 오른쪽'),
        ('from the centre of the six yard box', '골문 앞'),
        ('from the center of the six yard box', '골문 앞'),
        ('from very close range', '문전'),
        ('from a difficult angle on the left', '왼쪽 좁은 각도'),
        ('from a difficult angle on the right', '오른쪽 좁은 각도'),
        ('from a difficult angle on the left', '왼쪽 좁은 각도'),
        ('from the left side of the six yard box', '골문 앞 왼쪽'),
    ]
    for pat, ko in table:
        if pat in d:
            return ko
    return ''


def _fb_method_ko(desc):
    d = ' ' + str(desc or '').lower() + ' '
    if 'converts the penalty' in d or 'penalty kick' in d:
        return '페널티킥'
    if ' header ' in d or d.strip().startswith('header '):
        return '헤더'
    if 'left footed shot' in d:
        return '왼발 슈팅'
    if 'right footed shot' in d:
        return '오른발 슈팅'
    if 'volley' in d:
        return '발리슛'
    return ''


def _fb_assist_ko(rest):
    m = re.search(r'Assisted by\s+(.+?)(?:\s+with\s+(?:a|an)\s+\w+|\s+following\b|\.\s|\.$|$)', str(rest or ''), re.S)
    if not m:
        return ''
    name = ' '.join(m.group(1).split()).strip(' .')
    # 이름 안에 문장이 이어 붙지 않도록 첫 문장 부호 앞까지만
    name = re.split(r'[.;]', name)[0].strip()
    return name


def _fb_join(parts):
    return ' · '.join([p for p in parts if p])


def _fb_translate_commentary(match, c):
    """ESPN commentary 1건 → {t, k, x, s, hs, as} · 해석 못 하면 None (영문 원문 노출 금지)."""
    if not isinstance(c, dict):
        return None
    text = re.sub(r'\s+', ' ', str(c.get('text') or '')).strip()
    if not text:
        return None
    play = c.get('play') if isinstance(c.get('play'), dict) else {}
    typ = str(((play.get('type') or {}).get('text')) or '').strip()
    tko = _fb_time_ko((c.get('time') or {}).get('displayValue'))
    out = {'t': tko, 'k': 'info', 'x': '', 's': '', 'hs': None, 'as': None}
    low = text.lower()

    # ── 고정 문구 ──
    if low.startswith('lineups are announced'):
        out.update(k='info', x='라인업 발표 · 선수들 몸풀기 중')
        return out
    if low.startswith('fourth official has announced'):
        m = re.search(r'(\d+)\s+minutes?', low)
        out.update(k='info', x=f"추가시간 {m.group(1)}분 예고" if m else '추가시간 예고')
        return out
    if low.startswith('delay over'):
        out.update(k='resume', x='경기 재개')
        return out
    m = re.match(r'^Delay in match because of an injury\s+(.+?)\s+\(([^()]+)\)\.?$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(2), match)
        out.update(k='delay', x=_fb_join([ko, f'{_pn(m.group(1).strip())} 부상']), s=_fb_side_of(m.group(2), match))
        return out
    m = re.match(r'^Delay in match\s+\(([^()]+)\)\.?$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(1), match)
        out.update(k='delay', x=ko or '경기 중단', s=_fb_side_of(m.group(1), match))
        return out

    # ── 전·후반 시작·종료 ──
    for pat, kind, label in (
        (r'^First Half begins\.?$', 'start', '전반 시작 · 경기 시작'),
        (r'^First Half ends,\s*(.+)$', 'half', '하프타임'),
        (r'^Second Half ends,\s*(.+)$', 'end', '경기 종료'),
        (r'^Match ends,\s*(.+)$', 'end', '경기 종료'),
    ):
        m = re.match(pat, text, re.I)
        if m:
            sl = _fb_score_line(match, m.group(1)) if m.lastindex else None
            if sl:
                hs, as_ = sl['hs'], sl['as']
                out.update({'k': kind, 'x': f"{sl['h']} {hs} : {as_} {sl['a']}", 'hs': hs, 'as': as_})
            else:
                out.update(k=kind, x=label)
            return out
    m = re.match(r'^Second Half begins\s*(.*)$', text, re.I)
    if m:
        sl = _fb_score_line(match, m.group(1))
        if sl:
            out.update({'k': 'start', 'x': f"후반 시작 · {sl['h']} {sl['hs']} : {sl['as']} {sl['a']}", 'hs': sl['hs'], 'as': sl['as']})
        else:
            out.update(k='start', x='후반 시작')
        return out

    # ── VAR · 자책골 · 페널티킥 선언 ──
    m = re.match(r'^GOAL OVERTURNED BY VAR:\s*(.+?)\s+\(([^()]+)\)', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(2), match)
        out.update(k='var', x=_fb_join([ko, f"{_pn(m.group(1).strip())} 득점 취소"]), s=_fb_side_of(m.group(2), match))
        return out
    if low.startswith('var decision'):
        sl = re.search(r'(\d+)\s*[-:]\s*(\d+)', text)
        hs, as_ = (to_int(sl.group(1)), to_int(sl.group(2))) if sl else (None, None)
        out.update({'k': 'var', 'x': '비디오 판독 · 득점 취소', 'hs': hs, 'as': as_})
        return out
    m = re.match(r'^Own Goal by\s+(.+?),\s*(.+?)\.\s*(.*)$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(2), match) or str(m.group(2) or '')
        sl = _fb_score_line(match, m.group(3)) if m.group(3) else None
        hs, as_ = (sl['hs'], sl['as']) if sl else (None, None)
        out.update({'k': 'og', 'x': _fb_join([ko, _pn(m.group(1).strip())]), 's': _fb_side_of(m.group(2), match), 'hs': hs, 'as': as_})
        return out
    m = re.match(r'^Penalty conceded by\s+(.+?)\s+\(([^()]+)\)\s*(.*)$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(2), match)
        why = '핸드볼' if 'handball' in m.group(3).lower() else ('파울' if 'foul' in m.group(3).lower() else '')
        out.update(k='pen', x=_fb_join([ko, _fb_join([_pn(m.group(1).strip()), why])]), s=_fb_side_of(m.group(2), match))
        return out
    m = re.match(r'^Penalty\s+(.+?)\.\s*(.+?)\s+draws a foul.*$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(1), match) or str(m.group(1))
        out.update(k='pen', x=_fb_join([ko, f"{_pn(m.group(2).strip())} 파울 유도"]), s=_fb_side_of(m.group(1), match))
        return out

    # ── 득점 ──
    if typ.startswith('Goal') or typ.startswith('Penalty - Scored') or low.startswith('goal!'):
        body = re.sub(r'^Goal!\s*', '', text, flags=re.I)
        sl = _fb_score_line(match, body)
        rest = sl['rest'] if sl else body
        m = re.match(r'^(.+?)\s+\(([^()]+)\)\s*(.*)$', rest)
        if not m:
            return None
        scorer, team_raw, desc = m.group(1).strip(), m.group(2).strip(), m.group(3)
        ko = _fb_team_ko(team_raw, match)
        side = _fb_side_of(team_raw, match)
        method = _fb_method_ko(desc) or ('페널티킥' if 'penalty' in typ.lower() else '')
        if not method and typ.lower().endswith('header'):
            method = '헤더'
        assist = _fb_assist_ko(desc)
        scorer = _pn(scorer)
        if assist:
            assist = _pn(assist)
        line = _fb_join([ko, f'{scorer} ({method})' if method else scorer])
        if assist:
            line = f'{line} · 도움 {assist}'
        out.update({'k': 'goal', 'x': line, 's': side, 'hs': (sl['hs'] if sl else None), 'as': (sl['as'] if sl else None)})
        return out

    # ── 카드 ──
    m = re.match(r'^Second yellow card to\s+(.+?)\s+\(([^()]+)\)(.*)$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(2), match)
        why = ' — 경고 누적'
        out.update(k='red', x=_fb_join([ko, _pn(m.group(1).strip())]) + why, s=_fb_side_of(m.group(2), match))
        return out
    m = re.match(r'^(.+?)\s+\(([^()]+)\)\s+is shown the (yellow|red) card(.*)$', text, re.I)
    if m:
        kind = 'yellow' if m.group(3).lower() == 'yellow' else 'red'
        tail = m.group(4).lower()
        why = ' — 거친 파울' if 'bad foul' in tail else ''
        out.update(k=kind, x=_fb_join([_fb_team_ko(m.group(2), match), _pn(m.group(1).strip())]) + why, s=_fb_side_of(m.group(2), match))
        return out
    m = re.match(r'^(.+?)\s+\(([^()]+)\)\s+is sent off(.*)$', text, re.I)
    if m:
        out.update(k='red', x=_fb_join([_fb_team_ko(m.group(2), match), _pn(m.group(1).strip())]), s=_fb_side_of(m.group(2), match))
        return out

    # ── 교체 ──
    m = re.match(r'^Substitution,\s*(.+?)\.\s*(.+?)\s+replaces\s+(.+?)\.?$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(1), match) or str(m.group(1))
        sub_in = m.group(2).strip()
        sub_out = m.group(3).strip()
        reason_ko = ''
        rm = re.match(r'^(.+?)\s+because of\s+(?:an?\s+)?(.+?)\.?$', sub_out, re.I)
        if rm:
            sub_out = rm.group(1).strip()
            rlow = rm.group(2).strip().lower()
            if 'injur' in rlow:
                reason_ko = '부상'
            elif 'tactical' in rlow:
                reason_ko = '전술 교체'
        line = f'{ko} — {_pn(sub_in)} 투입, {_pn(sub_out)} 아웃'
        if reason_ko:
            line = f'{line} ({reason_ko})'
        out.update(k='sub', x=line, s=_fb_side_of(m.group(1), match))
        return out

    # ── 코너킥 ──
    m = re.match(r'^Corner,\s*(.+?)\.\s*Conceded by\s+(.+?)\.?$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(1), match) or str(m.group(1))
        out.update(k='corner', x=_fb_join([ko, f'{_pn(m.group(2).strip())} 걷어냄']), s=_fb_side_of(m.group(1), match))
        return out

    # ── 오프사이드 ──
    m = re.match(r'^Offside,\s*(.+?)\.\s*(.+?)\s+is caught offside\.?$', text, re.I)
    if m:
        ko = _fb_team_ko(m.group(1), match) or str(m.group(1))
        out.update(k='offside', x=_fb_join([ko, _pn(m.group(2).strip())]), s=_fb_side_of(m.group(1), match))
        return out

    # ── 핸드볼 ──
    m = re.match(r'^Handball by\s+(.+?)\s+\(([^()]+)\)\.?$', text, re.I)
    if m:
        out.update(k='hand', x=_fb_join([_fb_team_ko(m.group(2), match), _pn(m.group(1).strip())]), s=_fb_side_of(m.group(2), match))
        return out

    # ── 파울 · 프리킥 · 시뮬레이션 ──
    m = re.match(r'^Foul by\s+(.+?)\s+\(([^()]+)\)\.?$', text, re.I)
    if m:
        out.update(k='foul', x=_fb_join([_fb_team_ko(m.group(2), match), _pn(m.group(1).strip())]), s=_fb_side_of(m.group(2), match))
        return out
    m = re.match(r'^(.+?)\s+\(([^()]+)\)\s+wins a free kick\s*(.*)$', text, re.I)
    if m:
        areal = m.group(3).lower()
        loc = ''
        for pat, ko in (('defensive half', '수비 진영'), ('attacking half', '공격 진영'), ('left wing', '왼쪽 측면'),
                        ('right wing', '오른쪽 측면'), ('centre', '중앙'), ('center', '중앙')):
            if pat in areal:
                loc = ko
                break
        out.update(k='free', x=_fb_join([_fb_team_ko(m.group(2), match), _fb_join([_pn(m.group(1).strip()), loc])]),
                   s=_fb_side_of(m.group(2), match))
        return out
    m = re.match(r'^(.+?)\s+\(([^()]+)\)\s+has gone down, but the referee deems it simulation\.?$', text, re.I)
    if m:
        out.update(k='foul', x=_fb_join([_fb_team_ko(m.group(2), match), f'{_pn(m.group(1).strip())} — 시뮬레이션 판정']),
                   s=_fb_side_of(m.group(2), match))
        return out

    # ── 슈팅: 빗나감 · 막힘 · 선방 ──
    m = re.match(r'^Attempt (missed|blocked|saved)\.\s*(.+?)\s+\(([^()]+)\)\s*(.*)$', text, re.I)
    if m:
        res, who, team_raw, desc = m.group(1).lower(), m.group(2).strip(), m.group(3).strip(), m.group(4)
        ko = _fb_team_ko(team_raw, match)
        side = _fb_side_of(team_raw, match)
        method = _fb_method_ko(desc)
        loc = _fb_loc_ko(desc)
        assist = _fb_assist_ko(desc)
        who = _pn(who)
        if res == 'saved':
            gk = ''
            g = re.search(r'by\s+(.+?)\s+\(([^()]+)\)', desc)
            if g:
                gk = _pn(g.group(1).strip())
            detail = _fb_join([method, loc])
            line = _fb_join([ko, f'{who} ({detail})' if detail else who])
            line = f'{line} · {gk} 선방' if gk else f'{line} · 선방'
            out.update(k='save', x=line, s=side)
            return out
        detail = _fb_join([method, loc])
        line = _fb_join([ko, f'{who} ({detail})' if detail else who])
        if res == 'blocked':
            line = f'{line} · 막힘'
            out.update(k='block', x=line, s=side)
            return out
        # missed
        d = desc.lower()
        miss = ''
        if 'close' in d and 'misses' in d:
            miss = '아깝게 빗나감'
        elif 'too high' in d:
            miss = '높게 뜸'
        elif 'high and wide' in d:
            miss = '크게 빗나감'
        elif 'misses to the right' in d:
            miss = '오른쪽으로 빗나감'
        elif 'misses to the left' in d:
            miss = '왼쪽으로 빗나감'
        line = _fb_join([line, miss])
        if assist:
            line = f'{line} · 도움 {_pn(assist)}'
        out.update(k='miss', x=line, s=side)
        return out

    # ── 골대 강타 ──
    m = re.match(r'^(.+?)\s+\(([^()]+)\)\s+hits the (bar|left post|right post|crossbar|post)\s+with a\s+(.*)$', text, re.I)
    if m:
        who, team_raw, where, desc = _pn(m.group(1).strip()), m.group(2).strip(), m.group(3).lower(), m.group(4)
        ko = _fb_team_ko(team_raw, match)
        method = _fb_method_ko(desc)
        loc = _fb_loc_ko(desc)
        wko = '크로스바' if where in ('bar', 'crossbar') else ('왼쪽 골대' if where == 'left post' else ('오른쪽 골대' if where == 'right post' else '골대'))
        detail = _fb_join([method, loc])
        line = _fb_join([ko, f'{who} ({detail})' if detail else who, wko])
        out.update(k='wood', x=line, s=_fb_side_of(team_raw, match))
        return out

    # ── 기타 ──
    if typ:
        # 해석하지 못한 문장은 영문 원문을 내보내지 않고 종류만 한글로 남긴다 (원문 노출 0건)
        return None
    return None


def _fb_entry_from_key_event(match, e):
    """keyEvents 중 commentary 에 없는 이벤트가 있으면 같은 변환기로 보완한다."""
    if not isinstance(e, dict):
        return None
    fake = {
        'text': e.get('text') or '',
        'time': e.get('clock') or {},
        'play': {'type': e.get('type') or {}, 'period': e.get('period') or {}, 'team': e.get('team') or {}},
    }
    if not fake['text'] and (e.get('type') or {}).get('text') == 'Kickoff':
        fake['text'] = 'First Half begins.'
    if not fake['text'] and (e.get('type') or {}).get('text') == 'Halftime':
        fake['text'] = 'First Half ends, ' + str((match.get('home') or {}).get('name') or '') + ' 0, ' + str((match.get('away') or {}).get('name') or '') + ' 0'
    return _fb_translate_commentary(match, fake)


# v3.3.18 — ESPN 축구 포지션 약어 → 한글 (summary.rosters[].roster[].position.abbreviation)
FB_POS_KO = {
    'G': '골키퍼', 'GK': '골키퍼',
    'CD': '중앙 수비', 'CD-L': '중앙 수비', 'CD-R': '중앙 수비', 'CB': '중앙 수비',
    'LB': '왼쪽 수비', 'RB': '오른쪽 수비', 'LWB': '왼쪽 윙백', 'RWB': '오른쪽 윙백',
    'DM': '수비형 미드필더', 'DM-L': '수비형 미드필더', 'DM-R': '수비형 미드필더', 'CDM': '수비형 미드필더',
    'CM': '중앙 미드필더', 'CM-L': '중앙 미드필더', 'CM-R': '중앙 미드필더',
    'LM': '왼쪽 미드필더', 'RM': '오른쪽 미드필더',
    'AM': '공격형 미드필더', 'AM-L': '왼쪽 공격형 미드필더', 'AM-R': '오른쪽 공격형 미드필더',
    'LW': '왼쪽 윙', 'RW': '오른쪽 윙',
    'F': '공격수', 'CF': '공격수', 'ST': '공격수', 'CF-L': '왼쪽 공격수', 'CF-R': '오른쪽 공격수',
    'SUB': '교체',
}


def _fb_pos_ko(abbr):
    a = str(abbr or '').strip().upper()
    if not a:
        return ''
    if a in FB_POS_KO:
        return FB_POS_KO[a]
    return a if re.search(r'[가-힣]', a) else ''


def _fb_pos_order(abbr):
    a = str(abbr or '').strip().upper()
    if a in ('G', 'GK'):
        return 0
    if re.match(r'^(?:CD|CB|LB|RB|LWB|RWB|DF)', a):
        return 1
    if re.match(r'^(?:DM|CM|LM|RM|AM|LW|RW|MF)', a):
        return 2
    if re.match(r'^(?:F|CF|ST|FW)', a):
        return 3
    return 4


def _fb_stat_int(p, name):
    for s in (p.get('stats') if isinstance(p.get('stats'), list) else []):
        if isinstance(s, dict) and str(s.get('name') or '') == name:
            v = s.get('value') if s.get('value') is not None else s.get('displayValue')
            n = to_int(v)
            return 0 if n is None else max(0, n)
    return 0


def _fb_roster_row(p):
    if not isinstance(p, dict):
        return None
    a = p.get('athlete') if isinstance(p.get('athlete'), dict) else {}
    pos_abbr = str(((p.get('position') or {}).get('abbreviation')) or '').strip()
    plays = p.get('plays') if isinstance(p.get('plays'), list) else []
    goal_min, assist_min, yellow_min, red_min, sub_min = [], [], [], [], []

    def push_clock(arr, pl):
        c = str(((pl or {}).get('clock') or {}).get('displayValue') or '').strip()
        if c and c not in arr:
            arr.append(c)

    for pl in plays:
        if not isinstance(pl, dict):
            continue
        if pl.get('didScore'):
            push_clock(goal_min, pl)
        if pl.get('didAssist'):
            push_clock(assist_min, pl)
        if pl.get('yellowCard'):
            push_clock(yellow_min, pl)
        if pl.get('redCard'):
            push_clock(red_min, pl)
        if pl.get('substitution'):
            push_clock(sub_min, pl)
    name = _pn(a.get('displayName') or a.get('shortName') or a.get('fullName') or '')
    if not name:
        return None
    return {
        'id': str(a.get('id') or ''),
        'name': name,
        'no': str(p.get('jersey') if p.get('jersey') is not None else '').strip(),
        'pos': _fb_pos_ko(pos_abbr),
        'pos_raw': pos_abbr,
        'place': to_int(p.get('formationPlace')) or 0,
        'goals': _fb_stat_int(p, 'totalGoals'),
        'assists': _fb_stat_int(p, 'goalAssists'),
        'yellow': _fb_stat_int(p, 'yellowCards'),
        'red': _fb_stat_int(p, 'redCards'),
        'own_goals': _fb_stat_int(p, 'ownGoals'),
        # v3.3.21 — B안(종료 경기) 자체 평점 계산용 ESPN 원본 stats (worker.template.js fbRosterRow 와 동일)
        'shotsOnTarget': _fb_stat_int(p, 'shotsOnTarget'),
        'foulsCommitted': _fb_stat_int(p, 'foulsCommitted'),
        'saves': _fb_stat_int(p, 'saves'),
        'goalsConceded': _fb_stat_int(p, 'goalsConceded'),
        'sub_in': bool(p.get('subbedIn')) or _fb_stat_int(p, 'subIns') > 0,
        'sub_out': bool(p.get('subbedOut')),
        'goal_min': goal_min, 'assist_min': assist_min, 'yellow_min': yellow_min, 'red_min': red_min, 'sub_min': sub_min,
    }


def _espn_football_lineup(doc):
    """ESPN 축구 summary.rosters → {home:{starters,bench,formation}, away:{…}} (없으면 None)."""
    if not isinstance(doc, dict) or not isinstance(doc.get('rosters'), list):
        return None
    sides = {'home': {'starters': [], 'bench': [], 'formation': ''}, 'away': {'starters': [], 'bench': [], 'formation': ''}}
    for t in doc.get('rosters') or []:
        if not isinstance(t, dict):
            continue
        side = t.get('homeAway') if t.get('homeAway') in ('home', 'away') else ''
        if not side:
            continue
        form = str(t.get('formation') or '').strip()
        if form and not sides[side]['formation']:
            sides[side]['formation'] = form
        for p in (t.get('roster') if isinstance(t.get('roster'), list) else []):
            row = _fb_roster_row(p)
            if not row:
                continue
            if p.get('starter'):
                sides[side]['starters'].append(row)
            else:
                sides[side]['bench'].append(row)
    for side in ('home', 'away'):
        sides[side]['starters'].sort(key=lambda r: (_fb_pos_order(r['pos_raw']), r['place'], to_int(r['no']) if to_int(r['no']) is not None else 99))
        sides[side]['bench'].sort(key=lambda r: (to_int(r['no']) if to_int(r['no']) is not None else 99))
        if not sides[side]['starters'] and not sides[side]['bench']:
            del sides[side]['formation']
    if not any(sides[s]['starters'] or sides[s]['bench'] for s in ('home', 'away')):
        return None
    return sides


def _fb_team_colors(doc):
    """v3.3.21 — ESPN summary.header 의 팀 공식 대표색(color hex) → 전술판 유니폼 색."""
    if not isinstance(doc, dict):
        return {}
    comp = (((doc.get('header') or {}).get('competitions') or [{}])[0]) or {}
    out = {}
    for c in comp.get('competitors') or []:
        if not isinstance(c, dict) or c.get('homeAway') not in ('home', 'away'):
            continue
        t = c.get('team') or {}
        raw = str(t.get('color') or '').strip().lstrip('#')
        if re.match(r'^[0-9a-fA-F]{6}$', raw):
            out[c.get('homeAway')] = '#' + raw.lower()
    return out


# v3.3.25 — ESPN 축구 summary.boxscore.teams[].statistics → team_stats { home:{corners,possession…} } (Worker v2.3.5 와 동일)
_FB_TEAM_STAT_KEYS = {
    'wonCorners': 'corners', 'possessionPct': 'possession', 'totalShots': 'shots', 'shotsOnTarget': 'shotsOnTarget',
    'blockedShots': 'blockedShots', 'foulsCommitted': 'fouls', 'yellowCards': 'yellowCards', 'redCards': 'redCards',
    'offsides': 'offsides', 'saves': 'saves',
}


def _fb_stat_num(v):
    if v is None:
        return None
    t = re.sub(r'[^0-9.\-]', '', str(v)).strip()
    if not t:
        return None
    try:
        n = float(t)
    except ValueError:
        return None
    if n != n or n in (float('inf'), float('-inf')):
        return None
    return int(n) if n.is_integer() else n


def _fb_espn_team_stats(doc):
    out = {'home': {}, 'away': {}}
    if not isinstance(doc, dict):
        return out
    bs = doc.get('boxscore')
    teams = bs.get('teams') if isinstance(bs, dict) and isinstance(bs.get('teams'), list) else []
    for t in teams:
        if not isinstance(t, dict) or t.get('homeAway') not in ('home', 'away'):
            continue
        side = t.get('homeAway')
        stats = t.get('statistics') if isinstance(t.get('statistics'), list) else []
        for st in stats:
            if not isinstance(st, dict):
                continue
            key = _FB_TEAM_STAT_KEYS.get(str(st.get('name') or ''))
            if not key:
                continue
            raw = st.get('displayValue') if st.get('displayValue') is not None else st.get('value')
            n = _fb_stat_num(raw)
            if n is not None:
                out[side][key] = n
    return out


def _espn_football_detail(match, doc, now_iso, event_id=None):
    """ESPN 축구 summary → detail 1건 (한글 문자 중계 scoringLog).
    v3.3.18 — summary.rosters 파싱: 포메이션·선발 11명·교체 명단·득점/도움/경고/퇴장/교체 배지(한글 선수명·포지션) — worker.template.js buildEspnFootballDetail 와 동일.
    v3.3.21 — 평점용 ESPN stats 4필드 · 팀 대표색(color) · lineup_type('confirmed') 추가(worker v2.3.3 과 동일)."""
    if not isinstance(doc, dict):
        return None
    com = doc.get('commentary') if isinstance(doc.get('commentary'), list) else []
    entries = []
    seen_keys = set()
    for c in com:
        ent = _fb_translate_commentary(match, c)
        if not ent or not ent.get('x'):
            continue
        seq = c.get('sequence')
        key = (str(seq), ent.get('k'), ent.get('x'))
        if key in seen_keys:
            continue
        seen_keys.add(key)
        entries.append(ent)
    lineup = _espn_football_lineup(doc)
    if not entries and not lineup:
        return None
    # 시간순(sequence 순) 그대로 — 프론트에서 뒤집어 최신순으로 보여 준다
    entries = entries[:FB_MAX_LOG]
    # v3.3.21 — ESPN 확정 rosters 가 있으면 'confirmed' (worker v2.3.3 과 동일)
    colors = _fb_team_colors(doc)
    detail = {
        'schema': DETAIL_SCHEMA,
        'source': SOURCE,
        'match_id': match.get('id'),
        'sport': 'football',
        'detail_source': 'espn-football',
        'league_id': match.get('league_id') or '',
        'date_kst': str(match.get('kickoff') or '')[:10],
        'status': match.get('status') or '',
        'updated_at': now_iso,
        'home': {'name': (match.get('home') or {}).get('name') or '', 'short': (match.get('home') or {}).get('short') or '', 'color': colors.get('home') or ''},
        'away': {'name': (match.get('away') or {}).get('name') or '', 'short': (match.get('away') or {}).get('short') or '', 'color': colors.get('away') or ''},
        'score': match.get('score') if isinstance(match.get('score'), dict) else None,
        'scoringLog': entries,
        # v3.3.25 — ESPN boxscore.teams[].statistics 실제 팀 기록(코너킥·점유율·슈팅·유효슈팅·경고·퇴장 등) 그대로
        'team_stats': _fb_espn_team_stats(doc),
        'players': lineup or {'home': {'starters': [], 'bench': []}, 'away': {'starters': [], 'bench': []}},
    }
    if lineup and ((lineup.get('home', {}).get('starters')) or (lineup.get('away', {}).get('starters'))):
        detail['lineup_type'] = 'confirmed'
    ev_id = str(event_id or '').strip()
    if not ev_id:
        m = re.match(r'^espn-fbl-(\d+)$', str(match.get('id') or ''))
        ev_id = m.group(1) if m else ''
    if ev_id:
        detail['espn_event_id'] = ev_id
    if BANNED_RE.search(json.dumps(detail, ensure_ascii=False)):
        return None
    return detail


def _fb_find_event(m, events):
    """우리 축구 경기(홈·원정 영문 원문)와 ESPN 스코어보드 이벤트를 팀명으로 맞춘다."""
    h_names = [x for x in [(m.get('home') or {}).get('name_raw'), (m.get('home') or {}).get('short_raw'), (m.get('home') or {}).get('name')] if x]
    a_names = [x for x in [(m.get('away') or {}).get('name_raw'), (m.get('away') or {}).get('short_raw'), (m.get('away') or {}).get('name')] if x]
    if not h_names or not a_names:
        return None
    for ev in events or []:
        comp = (ev.get('competitions') or [{}])[0]
        by = {}
        for c in comp.get('competitors') or []:
            if isinstance(c, dict) and c.get('homeAway') in ('home', 'away'):
                t = c.get('team') or {}
                by[c['homeAway']] = [x for x in [t.get('displayName'), t.get('shortDisplayName'), t.get('name'), t.get('abbreviation'), t.get('location')] if x]
        if not by.get('home') or not by.get('away'):
            continue
        h_ok = any(_fb_name_hit(o, e) for o in h_names for e in by['home'])
        a_ok = any(_fb_name_hit(o, e) for o in a_names for e in by['away'])
        if h_ok and a_ok:
            return ev
    return None


# ── WKBL (www.wkbl.or.kr · 0원) ─────────────────────────────────────────────
def _wkbl_schedule_rows(date_kst):
    """WKBL 그 날짜 경기 행 — PC 일정(inc_list · 시즌·게임번호 포함, 0원) 우선 · 실패 시 모바일 일정 폴백."""
    try:
        games, err, reqs = _wkbl_public_games_pc(date_kst)
    except Exception as e:  # noqa: BLE001
        games, err, reqs = [], f'{type(e).__name__}: {e}', 1
    ym = str(date_kst or '')[:7].replace('-', '')
    if err is None and games:
        rows = []
        for g in games:
            if not (g.get('season_gu') and g.get('game_type') and g.get('game_no')):
                continue
            rows.append({'home_code': g['home_code'], 'away_code': g['away_code'],
                         'season_gu': g.get('season_gu') or '', 'game_type': g.get('game_type') or '',
                         'game_no': g.get('game_no') or '', 'ym': ym})
        if rows:
            return rows, None, reqs
    # ── 폴백: 모바일 일정(result.asp 링크 파라미터) ──
    txt, err2 = public_get_text(f"{WKBL_MOBILE_SCHEDULE_URL}?{urllib.parse.urlencode({'sch_ym': ym})}", headers=WKBL_PUBLIC_HEADERS)
    if err2 or not txt:
        return [], err2 or 'empty', reqs + 1
    ds = str(date_kst or '')
    mmdd = f'{ds[5:7]}.{ds[8:10]}' if len(ds) >= 10 else ''
    rows = []
    for href, body in re.findall(r'<li>\s*<a href="([^"]*)"[^>]*class="link_detail">(.*?)</a>\s*</li>', txt, re.S):
        dm = re.search(r'<span class="date">\s*([0-9]{1,2}\.[0-9]{1,2})\s*</span>', body)
        if not dm or dm.group(1) != mmdd:
            continue
        codes = []
        for blk in re.findall(r'<div class="wrap_team">(.*?)</div>', body, re.S):
            cm = re.search(r'teamlogo_(\d+)\.png', blk)
            if cm:
                codes.append(cm.group(1))
        if len(codes) != 2 or codes[0] not in WKBL_TEAM_META or codes[1] not in WKBL_TEAM_META:
            continue
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(html.unescape(str(href))).query)
        rows.append({
            'home_code': codes[0], 'away_code': codes[1],
            'season_gu': (q.get('season_gu') or [''])[0], 'game_type': (q.get('game_type') or [''])[0],
            'game_no': (q.get('game_no') or [''])[0], 'ym': (q.get('ym') or [ym])[0],
        })
    return rows, None, reqs + 1


def _strip_tags(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', str(s or '')))).strip()


def _wkbl_parse_boxscore(txt):
    """ajax_game_result_2.asp 응답(양 팀 선수 박스스코어 표 2개) → [{label, players[], total{}}]."""
    blocks = re.split(r'<h4[^>]*class="tit_area[^>]*>', str(txt or ''))[1:]
    out = []
    for blk in blocks:
        m = re.search(r'data-kr="([^"]+)"', blk)
        label = html.unescape(m.group(1)).strip() if m else _strip_tags(blk.split('</h4>')[0])
        body = blk.split('</h4>', 1)[1] if '</h4>' in blk else blk
        tbody = re.search(r'<tbody[^>]*>(.*?)</tbody>', body, re.S)
        tfoot = re.search(r'<tfoot[^>]*>(.*?)</tfoot>', body, re.S)

        def rows_of(seg):
            res = []
            for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', seg or '', re.S):
                cells = [_strip_tags(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
                if cells:
                    res.append(cells)
            return res

        players = []
        for cells in rows_of(tbody.group(1) if tbody else ''):
            if len(cells) < 15:
                continue
            name = cells[0]
            if not name or name == '팀합계':
                continue
            p2 = _espn_made_att(cells[3]) or (0, 0)
            p3 = _espn_made_att(cells[4]) or (0, 0)
            pf = _espn_made_att(cells[5]) or (0, 0)
            min_sec = minutes_to_sec(cells[2]) if ':' in cells[2] else 0
            players.append({
                'name': name, 'position': cells[1],
                'minutes': cells[2] if min_sec else '', 'min_sec': min_sec,
                'fg2': {'made': p2[0], 'att': p2[1]}, 'tp': {'made': p3[0], 'att': p3[1]}, 'ft': {'made': pf[0], 'att': pf[1]},
                'rebounds': to_int(cells[8]) or 0, 'assists': to_int(cells[9]) or 0,
                'fouls': to_int(cells[10]) or 0, 'steals': to_int(cells[11]) or 0,
                'turnovers': to_int(cells[12]) or 0, 'blocks': to_int(cells[13]) or 0,
                'points': to_int(cells[14]) or 0,
            })
        total = None
        for cells in rows_of(tfoot.group(1) if tfoot else ''):
            if len(cells) >= 14:
                p2 = _espn_made_att(cells[2]) or (0, 0)
                p3 = _espn_made_att(cells[3]) or (0, 0)
                pf = _espn_made_att(cells[4]) or (0, 0)
                total = {
                    'fg2': {'made': p2[0], 'att': p2[1]}, 'tp': {'made': p3[0], 'att': p3[1]}, 'ft': {'made': pf[0], 'att': pf[1]},
                    'rebounds': to_int(cells[7]) or 0, 'assists': to_int(cells[8]) or 0,
                    'fouls': to_int(cells[9]) or 0, 'steals': to_int(cells[10]) or 0,
                    'turnovers': to_int(cells[11]) or 0, 'blocks': to_int(cells[12]) or 0,
                    'points': to_int(cells[13]) or 0,
                }
                break
        out.append({'label': label, 'players': players, 'total': total})
    return out


def _wkbl_fetch_boxscore(row, meta, wmeta):
    if not (row.get('season_gu') and row.get('game_type') and row.get('game_no')):
        return None
    url = f'{WKBL_PC_BASE}/game/ajax/ajax_game_result_2.asp'
    meta['requests'] += 1
    txt, err = public_get_text(
        url,
        headers={'Accept': 'text/html,*/*;q=0.8', 'Referer': f'{WKBL_PC_BASE}/game/result.asp', 'X-Requested-With': 'XMLHttpRequest'},
        data={'season_gu': row['season_gu'], 'game_type': row['game_type'], 'game_no': row['game_no'], 'ym': row.get('ym') or '', 'h_player': '', 'a_player': ''},
    )
    if err or not txt:
        wmeta['errors'].append(f'game {row.get("game_no")}: {str(err or "empty")[:70]}')
        return None
    return _wkbl_parse_boxscore(txt)


def _wkbl_official_detail(match, box, now_iso):
    """WKBL 공식 선수 박스스코어·팀 합계 → detail 1건. (선발 표시·firsts 는 공식 응답에 없어 넣지 않는다)"""
    if not isinstance(box, list) or len(box) < 2:
        return None
    home = match.get('home') or {}
    away = match.get('away') or {}

    def side_of(label):
        lbl = _ko_key(label)
        for side, team in (('home', home), ('away', away)):
            for n in (team.get('name'), team.get('short')):
                k = _ko_key(n)
                if lbl and k and (lbl in k or k in lbl):
                    return side
        return None

    by_side = {}
    for i, b in enumerate(box[:2]):
        side = side_of(b.get('label') or '') or ('home' if i == 0 else 'away')
        by_side[side] = b
    if 'home' not in by_side or 'away' not in by_side:
        return None

    def team_stats(b):
        t = b.get('total') or {}
        fg2, tp, ft = t.get('fg2') or {}, t.get('tp') or {}, t.get('ft') or {}
        if not (fg2 and tp and ft):
            return None
        fgm, fga = (fg2.get('made') or 0) + (tp.get('made') or 0), (fg2.get('att') or 0) + (tp.get('att') or 0)
        return {
            'fg': {'made': fgm, 'att': fga, 'pct': pct_of(fgm, fga)},
            'fg2': {'made': fg2.get('made') or 0, 'att': fg2.get('att') or 0, 'pct': pct_of(fg2.get('made') or 0, fg2.get('att') or 0)},
            'tp': {'made': tp.get('made') or 0, 'att': tp.get('att') or 0, 'pct': pct_of(tp.get('made') or 0, tp.get('att') or 0)},
            'ft': {'made': ft.get('made') or 0, 'att': ft.get('att') or 0, 'pct': pct_of(ft.get('made') or 0, ft.get('att') or 0)},
            'rebounds': t.get('rebounds') or 0, 'assists': t.get('assists') or 0,
            'steals': t.get('steals') or 0, 'blocks': t.get('blocks') or 0, 'turnovers': t.get('turnovers') or 0,
        }

    hs_t, as_t = team_stats(by_side['home']), team_stats(by_side['away'])
    if not hs_t or not as_t:
        return None
    sides = {'home': {'starters': [], 'bench': []}, 'away': {'starters': [], 'bench': []}}
    for side in ('home', 'away'):
        for i, p in enumerate(by_side[side].get('players') or []):
            row = {
                'id': f'{side}-{i}', 'name': p['name'], 'minutes': p['minutes'], 'min_sec': p['min_sec'],
                # v3.3.23 — WKBL 공식 박스스코어 2번째 칼럼(포지션)을 그대로 싣는다
                'position': str(p.get('position') or '').strip(),
                'points': p['points'], 'fg2': p['fg2'], 'tp': p['tp'], 'ft': p['ft'],
                'rebounds': p['rebounds'], 'assists': p['assists'],
                'steals': p['steals'], 'blocks': p['blocks'], 'turnovers': p['turnovers'],
            }
            sides[side]['bench'].append(row)
        sides[side]['bench'].sort(key=lambda x: (-x['min_sec'], x['name']))
    if not any(sides[s]['bench'] for s in ('home', 'away')):
        return None
    detail = assemble_basketball_detail(match, hs_t, as_t, sides, now_iso)
    if not detail:
        return None
    detail['detail_source'] = 'wkbl-official'
    detail['date_kst'] = str(match.get('kickoff') or '')[:10]
    detail['starters_available'] = False
    if BANNED_RE.search(json.dumps(detail, ensure_ascii=False)):
        return None
    return detail


# ── KOVO V리그 (user-api.kovo.co.kr · 0원) ─────────────────────────────────
def _kovo_current_schedule(meta, kmeta):
    """2026-27 V리그(gcode=001 · 정규리그 201) 일정 → {gnum: game} · seasonCode. 실패 시 ({}, '')."""
    doc, err = public_get_json(f'{KOVO_API_BASE}/stat/season-list?gcode=001', headers=KOVO_HEADERS)
    meta['requests'] += 1
    if err or not isinstance(doc, dict) or not isinstance(doc.get('payload'), list) or not doc['payload']:
        kmeta['errors'].append(f'season-list: {str(err or "empty")[:70]}')
        return {}, ''
    season = None
    for s in doc['payload']:
        if isinstance(s, dict) and any(isinstance(l, dict) and str(l.get('leagueCode')) == '201' for l in (s.get('leagues') or [])):
            season = s
    if not season:
        return {}, ''
    sc = str(season.get('seasonCode') or '')
    q = urllib.parse.urlencode({'gcode': '001', 'seasonCode': sc, 'leagueCode': '201', 'size': 500})
    doc2, err2 = public_get_json(f'{KOVO_API_BASE}/stat/game-schedule?{q}', headers=KOVO_HEADERS)
    meta['requests'] += 1
    if err2 or not isinstance(doc2, dict):
        kmeta['errors'].append(f'game-schedule: {str(err2 or "empty")[:70]}')
        return {}, sc
    content = ((doc2.get('payload') or {}).get('content') or [])
    games = {}
    for g in content:
        if isinstance(g, dict) and g.get('gnum') is not None:
            games[str(g.get('gdate') or '') + '|' + str(g.get('gnum'))] = g
    kmeta['events'] = len(games)
    return games, sc


def _kovo_match_game(m, games, date_kst):
    gender = '1' if str(m.get('league_id') or '') == 'api-vbl-l151' else '2'
    for key, g in (games or {}).items():
        if not str(key).startswith(str(date_kst) + '|'):
            continue
        if str(g.get('gender') or '') != gender:
            continue
        if (_supp_team_hit(m.get('home') or {}, str(g.get('hcode') or ''), KOVO_TEAM_META, KOVO_TEAM_ALIASES)
                and _supp_team_hit(m.get('away') or {}, str(g.get('acode') or ''), KOVO_TEAM_META, KOVO_TEAM_ALIASES)):
            return g
    return None


def _kovo_fetch_game(gnum, season_code, meta, kmeta):
    q = urllib.parse.urlencode({'gcode': '001', 'seasonCode': season_code, 'lang': 'ko'})
    doc, err = public_get_json(f'{KOVO_API_BASE}/stat/game-schedule/{urllib.parse.quote(str(gnum))}?{q}', headers=KOVO_HEADERS)
    meta['requests'] += 1
    if err or not isinstance(doc, dict) or not isinstance(doc.get('payload'), dict):
        kmeta['errors'].append(f'game {gnum}: {str(err or "empty")[:70]}')
        return None
    return doc['payload']


def _kovo_official_detail(match, payload, now_iso):
    """KOVO 공식 경기 기록 → 배구 상세 1건 (선수 기록 · 팀 스탯 · 1세트 선발 ynS1 == '-1')."""
    if not isinstance(payload, dict):
        return None
    game = payload.get('game') or {}
    players = payload.get('player') or []
    teams = payload.get('team') or []
    if not isinstance(players, list) or not players or not isinstance(teams, list) or not teams:
        return None
    hcode, acode = str(game.get('hcode') or ''), str(game.get('acode') or '')
    by_code = {str(t.get('tcode')): t for t in teams if isinstance(t, dict)}
    if hcode not in by_code or acode not in by_code:
        return None

    def gi(d, k):
        v = d.get(k)
        if isinstance(v, bool):
            return 0
        if isinstance(v, (int, float)):
            return int(v)
        return to_int(v) or 0

    def team_stats(t):
        att, made = gi(t, 'att'), gi(t, 'ats')
        return {
            'points': gi(t, 'point'),
            'attack': {'made': made, 'att': att, 'pct': pct_of(made, att)},
            'block': gi(t, 'bs'), 'serve': gi(t, 'ss'), 'dig': gi(t, 'ds'),
            'set': gi(t, 'sets'), 'receive': gi(t, 'rs'), 'errors': gi(t, 'err'),
        }

    sides = {'home': {'starters': [], 'bench': []}, 'away': {'starters': [], 'bench': []}}
    for p in players:
        if not isinstance(p, dict):
            continue
        tc = str(p.get('tcode') or '')
        side = 'home' if tc == hcode else ('away' if tc == acode else None)
        if not side:
            continue
        name = re.sub(r'\s+', ' ', str(p.get('pname') or '')).strip()
        if not name:
            continue
        att, made = gi(p, 'att'), gi(p, 'ats')
        row = {
            'id': str(p.get('pcode') or ''), 'name': name, 'position': str(p.get('position') or ''),
            'points': gi(p, 'point'),
            'attack': {'made': made, 'att': att, 'pct': pct_of(made, att)},
            'block': gi(p, 'bs'), 'serve': gi(p, 'ss'), 'dig': gi(p, 'ds'),
            'set': gi(p, 'sets'), 'receive': gi(p, 'rs'), 'errors': gi(p, 'err'),
        }
        # KOVO ynS1 == '-1' = 1세트 선발(리베로 포함) · 그 외는 교체/벤치
        kind = 'starters' if str(p.get('ynS1') or '') == '-1' else 'bench'
        sides[side][kind].append(row)
    for side in ('home', 'away'):
        for kind in ('starters', 'bench'):
            sides[side][kind].sort(key=lambda x: (-x['points'], x['name']))
    if not any(sides[s][k] for s in ('home', 'away') for k in ('starters', 'bench')):
        return None

    def best(lst, fn):
        return max(lst, key=fn) if lst else None

    def lead(fn, extra=None):
        out = {}
        for side in ('home', 'away'):
            lst = sides[side]['starters'] + sides[side]['bench']
            p = best(lst, fn)
            if not p:
                out[side] = None
                continue
            c = {'id': p['id'], 'name': p['name'], 'value': fn(p)}
            if extra:
                c.update(extra(p))
            out[side] = c
        return out

    leaders = {
        'points': lead(lambda p: (p['points'], p['attack']['made'], p['block'], p['serve']),
                       lambda p: {'attack': p['attack']['made'], 'att': p['attack']['att'], 'block': p['block'], 'serve': p['serve']}),
        'attack': lead(lambda p: (p['attack']['made'], p['attack']['att']), lambda p: {'att': p['attack']['att'], 'pct': p['attack']['pct']}),
        'block': lead(lambda p: (p['block'], p['points']), lambda p: {'points': p['points']}),
        'serve': lead(lambda p: (p['serve'], p['points']), lambda p: {'points': p['points']}),
        'dig': lead(lambda p: (p['dig'], p['receive']), lambda p: {'receive': p['receive']}),
    }
    sc = match.get('score') or {}
    detail = {
        'schema': DETAIL_SCHEMA,
        'source': SOURCE,
        'match_id': match.get('id'),
        'sport': 'volleyball',
        'status': match.get('status'),
        'updated_at': now_iso,
        'api_game_id': match.get('api_id'),
        'date_kst': str(match.get('kickoff') or '')[:10],
        'detail_source': 'kovo-official',
        'score': {'home': to_int(sc.get('home')), 'away': to_int(sc.get('away'))},
        'home': {'name': (match.get('home') or {}).get('name'), 'short': (match.get('home') or {}).get('short')},
        'away': {'name': (match.get('away') or {}).get('name'), 'short': (match.get('away') or {}).get('short')},
        'team_stats': {'home': team_stats(by_code[hcode]), 'away': team_stats(by_code[acode])},
        'players': sides,
        'leaders': leaders,
        'mvp': None,
        'sets': {
            'labels': ['1세트', '2세트', '3세트', '4세트', '5세트'],
            'home': [gi(game, f'hs{i}point') for i in range(1, 6)],
            'away': [gi(game, f'as{i}point') for i in range(1, 6)],
        },
    }
    if BANNED_RE.search(json.dumps(detail, ensure_ascii=False)):
        return None
    return detail


def _kovo_set_done(hi, ai, idx):
    """v3.5.0 — 배구 세트 완료 판정(1~4세트 25점·5세트 15점, 2점차). KOVO hs{i}point/as{i}point 는 진행 중 세트에도 현재 점수가 들어온다."""
    hi, ai = to_int(hi) or 0, to_int(ai) or 0
    target = 15 if idx == 4 else 25
    return max(hi, ai) >= target and abs(hi - ai) >= 2


def _kovo_parse_sets(g):
    """v3.5.0 — KOVO game-schedule 1건 → (status, score, periods, set_no, cur_h, cur_a).

    2026-12-30 19:04 실측: 진행 중 경기에도 KOVO 는 result('L')·score('0 : 1') 를 채워 주고 hspoint/aspoint 는 0,
    현재 세트 점수는 hs1point/as1point(3:6)에 들어온다. 예전처럼 result/score 존재만으로 finished 로 판정하면
    진행 중 V리그 경기가 finished 0:0 으로 덮였다(화면 '[중계 마감] 0 무 0').
      · finished = 세트 승수가 3:x / x:3 으로 확정된 경우만(배구는 세트제라 무승부 없음)
      · live = 그 외에 세트 점수·score/result 값이 하나라도 있으면(경기 시작 직후 0:0 포함)
      · 진행 중 세트 승수는 hspoint/aspoint 가 0 이면 완료된 세트(25점·2점차) 수로 센다
    """
    hs = to_int(g.get('hspoint')) or 0
    as_ = to_int(g.get('aspoint')) or 0
    set_h = [to_int(g.get(f'hs{i}point')) or 0 for i in range(1, 6)]
    set_a = [to_int(g.get(f'as{i}point')) or 0 for i in range(1, 6)]
    played = max([i + 1 for i in range(5) if set_h[i] > 0 or set_a[i] > 0] or [0])
    done_h = sum(1 for i in range(5) if _kovo_set_done(set_h[i], set_a[i], i) and set_h[i] > set_a[i])
    done_a = sum(1 for i in range(5) if _kovo_set_done(set_h[i], set_a[i], i) and set_a[i] > set_h[i])
    if hs > 0 or as_ > 0:
        sets_h, sets_a = hs, as_
    else:
        sets_h, sets_a = done_h, done_a
    final_h = sets_h == 3 and sets_a <= 2
    final_a = sets_a == 3 and sets_h <= 2
    ended = bool(final_h or final_a) and played >= 3
    any_pt = (any(set_h) or any(set_a) or hs > 0 or as_ > 0
              or bool(str(g.get('score') or '').strip()) or bool(str(g.get('result') or '').strip()))
    status = 'finished' if ended else ('live' if any_pt else 'upcoming')
    labels = ['1S', '2S', '3S', '4S', '5S']
    score, periods = None, None
    if status == 'finished':
        score = {'home': sets_h, 'away': sets_a}
        if played:
            periods = {'labels': labels,
                       'home': [set_h[i] if i < played else None for i in range(5)],
                       'away': [set_a[i] if i < played else None for i in range(5)], 'cur': -1}
    elif status == 'live':
        score = {'home': sets_h, 'away': sets_a}
        periods = {'labels': labels,
                   'home': [set_h[i] if i < played else None for i in range(5)],
                   'away': [set_a[i] if i < played else None for i in range(5)],
                   'cur': max(0, played - 1)}
    set_no = max(1, played) if status == 'live' else 0
    cur_h = set_h[set_no - 1] if status == 'live' else 0
    cur_a = set_a[set_no - 1] if status == 'live' else 0
    return status, score, periods, set_no, cur_h or 0, cur_a or 0


# ── v3.4.0 KOVO V리그 공식(0원) 스코어·상태 보완 ─────────────────────────────────────────────
#   · user-api.kovo.co.kr/stat/game-schedule (시즌 정규리그 201) → 그 날짜 경기 세트 스코어·상태
#   · v3.5.0: finished = 세트 승수 3:x / x:3 확정일 때만 · 진행 중이면 status live + 현재 세트(clock_anchor_set)
#   · 기존 경기(api-vbl-l151/l152)는 팀 매칭으로 상태·스코어만 덮어쓰고, 없으면 kovo-{gnum} 로 추가한다.
def _kovo_public_games(date_kst):
    """KOVO 공식 일정 → 그 날짜 V리그 경기. 반환 (games, err, requests)."""
    meta, kmeta = {'requests': 0}, {'errors': []}
    games, _sc = _kovo_current_schedule(meta, kmeta)
    reqs = meta.get('requests', 0)
    err = (kmeta.get('errors') or [None])[0]
    out = []
    for _key, g in (games or {}).items():
        if not isinstance(g, dict) or str(g.get('gdate') or '') != str(date_kst):
            continue
        hc, ac = str(g.get('hcode') or ''), str(g.get('acode') or '')
        if hc not in KOVO_TEAM_META or ac not in KOVO_TEAM_META:
            continue
        gender = str(g.get('gender') or '')
        lid = 'api-vbl-l151' if gender == '1' else ('api-vbl-l152' if gender == '2' else '')
        if not lid:
            continue
        status, score, periods, set_no, cur_h, cur_a = _kovo_parse_sets(g)
        out.append({'league_id': lid, 'gnum': str(g.get('gnum')), 'home_code': hc, 'away_code': ac,
                    'home_name': KOVO_TEAM_META[hc][0], 'home_short': KOVO_TEAM_META[hc][1],
                    'away_name': KOVO_TEAM_META[ac][0], 'away_short': KOVO_TEAM_META[ac][1],
                    'home_raw': str(g.get('hname') or ''), 'away_raw': str(g.get('aname') or ''),
                    'home_logo': public_logo(g.get('homeEmblemUrl') or ''),
                    'away_logo': public_logo(g.get('awayEmblemUrl') or ''),
                    'kickoff': _hhmm_kickoff_iso(date_kst, str(g.get('gstime') or '').replace(':', '')),
                    'venue': str(g.get('place') or ''), 'round': str(g.get('roundName') or ''),
                    'gender': gender, 'score': score, 'status': status, 'periods': periods,
                    'set_no': set_no, 'cur_set': ({'setNo': set_no, 'home': cur_h, 'away': cur_a} if status == 'live' else None)})
    return out, err, reqs


def _kovo_new_match(og, date_kst):
    """KOVO 공식 게임 1건 → teamlook 배구 경기 레코드 (id: kovo-{gnum})."""
    kick = str(og.get('kickoff') or '').strip()
    gn = str(og.get('gnum') or '').strip()
    if not kick or not gn or og.get('status') not in ('upcoming', 'live', 'finished'):
        return None
    status = og['status']
    if status != 'upcoming' and not og.get('score'):
        return None
    if status == 'live':
        short, long_, clock, clock_sec, elapsed = 'LIVE', '진행 중', f"{og.get('set_no') or 1}세트", 0, None
    elif status == 'finished':
        short, long_, clock, clock_sec, elapsed = 'FT', '종료', '', 0, None
    else:
        short, long_, clock, clock_sec, elapsed = 'NS', '예정', '', 0, None
    lid = og['league_id']
    league = 'V리그 남자부' if lid == 'api-vbl-l151' else 'V리그 여자부'
    hc, ac = og['home_code'], og['away_code']
    hm, am = KOVO_TEAM_META[hc], KOVO_TEAM_META[ac]
    return {
        'id': f'kovo-{gn}', 'sport': 'volleyball', 'api_id': None, 'league_id': lid, 'league': league,
        'league_raw': 'V League', 'league_logo': '', 'country_flag': '', 'country': '대한민국', 'country_raw': 'South Korea',
        'round': str(og.get('round') or ''), 'venue': str(og.get('venue') or ''), 'status': status,
        'status_short': short, 'status_long': long_, 'kickoff': kick,
        'home': {'id': f'kovo-t{hc}', 'name': hm[0], 'short': hm[1], 'badge': team_badge(hm[1]),
                 'logo': og.get('home_logo') or '', 'name_raw': str(og.get('home_raw') or hm[0])},
        'away': {'id': f'kovo-t{ac}', 'name': am[0], 'short': am[1], 'badge': team_badge(am[1]),
                 'logo': og.get('away_logo') or '', 'name_raw': str(og.get('away_raw') or am[0])},
        'score': og.get('score') if status != 'upcoming' else None, 'elapsed': elapsed,
        'clock': clock, 'clock_sec': clock_sec,
        'clock_anchor_set': (og.get('cur_set') if status == 'live' else None),
        'periods': og.get('periods') or None, 'major': True,
    }


def collect_kovo_supplement(date_kst, prev, matches, now, now_iso):
    """v3.4.0 — KOVO 공식(0원)으로 V리그 남·여 경기 상태·세트 스코어를 보완(없으면 추가).
    · 기존 경기는 id·팀 정보 유지 · 종료 기록은 되돌리지 않음 · 실패 시 기존 값 유지."""
    meta = {'source': 'kovo-public', 'events': 0, 'matched': 0, 'updated': 0, 'added': 0, 'added_ids': [],
            'updated_ids': [], 'skipped': [], 'errors': [], 'requests': 0, 'api_calls': 0}
    merged = [dict(m) for m in (matches or []) if isinstance(m, dict)]
    if not date_kst:
        return merged, meta
    try:
        games, err, reqs = _kovo_public_games(date_kst)
    except Exception as e:  # noqa: BLE001
        games, err, reqs = [], f'{type(e).__name__}: {e}', 1
    meta['requests'] += reqs
    if err:
        meta['errors'].append(str(err)[:120])
    for og in games or []:
        meta['events'] += 1
        lid = og['league_id']
        hit_idx = None
        for i, m in enumerate(merged):
            if m.get('sport') != 'volleyball' or str(m.get('league_id') or '') != lid:
                continue
            if (_supp_team_hit(m.get('home') or {}, og['home_code'], KOVO_TEAM_META, KOVO_TEAM_ALIASES)
                    and _supp_team_hit(m.get('away') or {}, og['away_code'], KOVO_TEAM_META, KOVO_TEAM_ALIASES)):
                hit_idx = i
                break
        if hit_idx is None:
            nm = _kovo_new_match(og, date_kst)
            if nm:
                merged.append(nm)
                meta['matched'] += 1
                meta['added'] += 1
                meta['added_ids'].append(nm['id'])
            else:
                meta['skipped'].append({'league': lid, 'home': og.get('home_short'), 'away': og.get('away_short'),
                                        'why': 'no matching match'})
            continue
        meta['matched'] += 1
        cur = merged[hit_idx]
        target = og.get('status')
        if target not in ('finished', 'live'):
            continue
        if str(cur.get('status') or '') == 'finished':
            # v3.5.0 — 종료 기록은 되돌리지 않는다. 단 배구에서 세트 스코어가 3:x / x:3 이 아닌 finished(예: 0:0 ·
            #   KOVO 진행 중 응답을 종료로 잘못 읽은 기록)는 잘못된 값이라 공식 소스가 live 면 복구한다.
            csc = cur.get('score') if isinstance(cur.get('score'), dict) else {}
            ch, ca = to_int(csc.get('home')) or 0, to_int(csc.get('away')) or 0
            valid_final = (ch == 3 and ca <= 2) or (ca == 3 and ch <= 2)
            if valid_final or target != 'live':
                continue
        sc = og.get('score') or {}
        cur_sc = cur.get('score') if isinstance(cur.get('score'), dict) else {}
        same_score = cur_sc and to_int(cur_sc.get('home')) == sc.get('home') and to_int(cur_sc.get('away')) == sc.get('away')
        same_periods = json.dumps(cur.get('periods') or None, ensure_ascii=False) == json.dumps(og.get('periods') or None, ensure_ascii=False)
        if str(cur.get('status') or '') == target and same_score and same_periods:
            continue
        cur['status'] = target
        cur['score'] = {'home': sc['home'], 'away': sc['away']}
        cur['periods'] = og.get('periods') or cur.get('periods')
        cur['elapsed'] = None
        if target == 'finished':
            cur['status_short'] = 'FT'
            cur['status_long'] = '종료'
            cur['clock'] = ''
            cur['clock_sec'] = 0
            cur['clock_anchor_set'] = None
        else:
            cur['status_short'] = 'LIVE'
            cur['status_long'] = '진행 중'
            cur['clock'] = f"{og.get('set_no') or 1}세트"
            cur['clock_sec'] = 0
            if og.get('cur_set'):
                cur['clock_anchor_set'] = og['cur_set']
        if not str(cur.get('venue') or '').strip() and og.get('venue'):
            cur['venue'] = og['venue']
        meta['updated'] += 1
        meta['updated_ids'].append(cur.get('id'))
    return merged, meta


# ── 공통 수집기 ────────────────────────────────────────────────────────────
def _official_want(mid, m, existing, index, now_ts):
    """이번 실행에서 공식 API 상세를 새로 만들지 판단(이미 상세가 있으면 재호출 0회)."""
    if mid in (existing or {}):
        return False
    if str(m.get('status')) not in ('live', 'finished'):
        return False
    e = (index or {}).get(mid)
    if isinstance(e, dict):
        if str(m.get('status')) == 'finished' and str(e.get('status')) == 'finished':
            return False
        try:
            upd = datetime.fromisoformat(str(e.get('updated_at'))).timestamp()
        except (TypeError, ValueError):
            upd = None
        if upd is not None and (now_ts - upd) < OFFICIAL_LIVE_COOLDOWN_SEC:
            return False
    return True


def collect_official_details(matches, existing_details, index, date_kst, now, now_iso):
    """v3.3.4 — 0원 공식 공개 API 상세 수집(KBL · NBA ESPN · WKBL · KOVO V리그).
    · existing_details(API-Sports/SportsAPI Pro 가 먼저 만든 상세)의 id 는 건드리지 않는다.
    · index(detail_index.json): 종료 경기의 상세가 이미 있으면 재호출 0회 · 진행 중은 8분 쿨다운.
    반환 (details, meta) · API-Sports / SportsAPI Pro 호출 0회."""
    meta = {'sources': {'kbl': {}, 'espn_nba': {}, 'wkbl': {}, 'kovo': {}, 'espn_football': {}}, 'fetched': [], 'skipped': [], 'errors': [], 'requests': 0, 'api_calls': 0}
    out = {}
    if not matches or not date_kst:
        return out, meta
    idx = index if isinstance(index, dict) else {}
    now_ts = now.timestamp()

    # ── KBL ──
    kmeta = {'events': 0, 'matched': 0, 'fetched': [], 'skipped': [], 'errors': []}
    meta['sources']['kbl'] = kmeta
    cand = [m for m in matches if m.get('sport') == 'basketball' and str(m.get('league_id') or '') == 'kbl'
            and _official_want(m.get('id'), m, existing_details, idx, now_ts) and m.get('id') not in out]
    if cand:
        try:
            games, err, reqs = _kbl_public_games(date_kst)
        except Exception as e:  # noqa: BLE001
            games, err, reqs = [], f'{type(e).__name__}: {e}', 1
        meta['requests'] += reqs
        kmeta['events'] = len(games or [])
        if err:
            kmeta['errors'].append(str(err)[:100])
        for m in cand:
            og = _kbl_match_gmkey(m, games)
            if not og or not og.get('gmkey'):
                kmeta['skipped'].append(m.get('id'))
                continue
            kmeta['matched'] += 1
            bundle = _kbl_fetch_detail_bundle(og['gmkey'], meta, kmeta)
            if not bundle:
                continue
            det = _kbl_official_detail(m, bundle.get('info'), bundle.get('player_stat'), bundle.get('team_record'), bundle.get('cast'), now_iso)
            if det:
                out[m['id']] = det
                kmeta['fetched'].append(m['id'])
                meta['fetched'].append(m['id'])

    # ── NBA (ESPN) ──
    emeta = {'events': 0, 'matched': 0, 'fetched': [], 'skipped': [], 'errors': []}
    meta['sources']['espn_nba'] = emeta
    cand = [m for m in matches if m.get('sport') == 'basketball' and str(m.get('league_id') or '') == 'nba'
            and _official_want(m.get('id'), m, existing_details, idx, now_ts) and m.get('id') not in out]
    if cand:
        sb_events = []
        for off in (-1, 0):
            d = shift_date_kst(date_kst, off).replace('-', '')
            doc, err = public_get_json(ESPN_NBA_SCOREBOARD_URL.format(dates=d))
            meta['requests'] += 1
            if err or not isinstance(doc, dict):
                emeta['errors'].append(f'scoreboard {d}: {str(err or "empty")[:60]}')
                continue
            for ev in doc.get('events') or []:
                if isinstance(ev, dict) and ev.get('id'):
                    sb_events.append(ev)
        emeta['events'] = len(sb_events)
        for m in cand:
            ev = _espn_find_event(m, sb_events)
            if not ev:
                emeta['skipped'].append(m.get('id'))
                continue
            emeta['matched'] += 1
            doc, err = public_get_json(ESPN_NBA_SUMMARY_URL.format(event=urllib.parse.quote(str(ev.get('id')))))
            meta['requests'] += 1
            if err or not isinstance(doc, dict):
                emeta['errors'].append(f'{m.get("id")}: {str(err or "empty")[:60]}')
                continue
            det = _espn_nba_official_detail(m, doc, now_iso)
            if det:
                out[m['id']] = det
                emeta['fetched'].append(m['id'])
                meta['fetched'].append(m['id'])
            else:
                emeta['errors'].append(f'{m.get("id")}: parse failed')

    # ── WKBL ──
    wmeta = {'events': 0, 'matched': 0, 'fetched': [], 'skipped': [], 'errors': []}
    meta['sources']['wkbl'] = wmeta
    cand = [m for m in matches if m.get('sport') == 'basketball' and str(m.get('league_id') or '') == 'wkbl'
            and _official_want(m.get('id'), m, existing_details, idx, now_ts) and m.get('id') not in out]
    if cand:
        try:
            rows, err, reqs = _wkbl_schedule_rows(date_kst)
        except Exception as e:  # noqa: BLE001
            rows, err, reqs = [], f'{type(e).__name__}: {e}', 1
        meta['requests'] += reqs
        wmeta['events'] = len(rows or [])
        if err:
            wmeta['errors'].append(str(err)[:100])
        for m in cand:
            row = None
            for r in rows or []:
                if (_supp_team_hit(m.get('home') or {}, r['home_code'], WKBL_TEAM_META, WKBL_SCHEDULE_ALIASES)
                        and _supp_team_hit(m.get('away') or {}, r['away_code'], WKBL_TEAM_META, WKBL_SCHEDULE_ALIASES)):
                    row = r
                    break
            if not row:
                wmeta['skipped'].append(m.get('id'))
                continue
            wmeta['matched'] += 1
            box = _wkbl_fetch_boxscore(row, meta, wmeta)
            det = _wkbl_official_detail(m, box, now_iso) if box else None
            if det:
                out[m['id']] = det
                wmeta['fetched'].append(m['id'])
                meta['fetched'].append(m['id'])

    # ── KOVO V리그 (남·여) ──
    vmeta = {'events': 0, 'matched': 0, 'fetched': [], 'skipped': [], 'errors': []}
    meta['sources']['kovo'] = vmeta
    cand = [m for m in matches if m.get('sport') == 'volleyball' and str(m.get('league_id') or '') in ('api-vbl-l151', 'api-vbl-l152')
            and _official_want(m.get('id'), m, existing_details, idx, now_ts) and m.get('id') not in out]
    if cand:
        games, season = _kovo_current_schedule(meta, vmeta)
        vmeta['season'] = season
        for m in cand:
            g = _kovo_match_game(m, games, date_kst)
            if not g:
                vmeta['skipped'].append(m.get('id'))
                continue
            vmeta['matched'] += 1
            payload = _kovo_fetch_game(g.get('gnum'), season, meta, vmeta)
            det = _kovo_official_detail(m, payload, now_iso) if payload else None
            if det:
                out[m['id']] = det
                vmeta['fetched'].append(m['id'])
                meta['fetched'].append(m['id'])

    # ── 해외 5대 축구 (ESPN 공개 API · 0원) 실시간 한글 문자 중계 ──
    #   v3.3.8 — epl·laliga·bundesliga·seriea·ligue1 의 live/finished 경기 commentary → detail.scoringLog
    #   · 리그별 scoreboard 1회(어제·오늘 날짜 공유) + 경기별 summary 1회 · API-Sports / SportsAPI Pro 호출 0회
    #   · 종료 경기 상세가 이미 있으면 재호출 0회 · 진행 중은 8분 쿨다운(_official_want)
    fbmeta = {'events': 0, 'matched': 0, 'fetched': [], 'skipped': [], 'errors': []}
    meta['sources']['espn_football'] = fbmeta
    cand = [m for m in matches if m.get('sport') == 'football' and str(m.get('league_id') or '') in FB_DETAIL_LEAGUES
            and _official_want(m.get('id'), m, existing_details, idx, now_ts) and m.get('id') not in out]
    if cand:
        sb_by_league = {}
        for lid in sorted({str(m.get('league_id')) for m in cand}):
            path = FB_ESPN_PATHS.get(lid)
            if not path:
                continue
            evs = []
            for off in (-1, 0):
                d = shift_date_kst(date_kst, off).replace('-', '')
                doc, err = public_get_json(f"{ESPN_SCOREBOARD_BASE}{path}/scoreboard?dates={d}")
                meta['requests'] += 1
                if err or not isinstance(doc, dict):
                    fbmeta['errors'].append(f'scoreboard {lid} {d}: {str(err or "empty")[:60]}')
                    continue
                for ev in doc.get('events') or []:
                    if isinstance(ev, dict) and ev.get('id'):
                        evs.append(ev)
            sb_by_league[lid] = evs
            fbmeta['events'] += len(evs)
        for m in cand:
            lid = str(m.get('league_id'))
            ev = _fb_find_event(m, sb_by_league.get(lid) or [])
            if not ev:
                fbmeta['skipped'].append(m.get('id'))
                continue
            fbmeta['matched'] += 1
            doc, err = public_get_json(f"{ESPN_SCOREBOARD_BASE}{FB_ESPN_PATHS[lid]}/summary?event={urllib.parse.quote(str(ev.get('id')))}")
            meta['requests'] += 1
            if err or not isinstance(doc, dict):
                fbmeta['errors'].append(f'{m.get("id")}: {str(err or "empty")[:60]}')
                continue
            det = _espn_football_detail(m, doc, now_iso, ev.get('id'))
            if det:
                out[m['id']] = det
                fbmeta['fetched'].append(m['id'])
                meta['fetched'].append(m['id'])
            else:
                fbmeta['errors'].append(f'{m.get("id")}: parse failed')

    for name in ('kbl', 'espn_nba', 'wkbl', 'kovo'):
        for e in meta['sources'][name].get('errors') or []:
            meta['errors'].append(f'{name}: {e}')
    return out, meta


def update_agency_info_if_possible():
    """v3.3.2 — 에이전시 v2 스냅샷이 있으면 공개 JSON(agency_info.json)을 자동 재생성한다(실패 시 기존 파일 보존)."""
    base = BASE_DIR
    builder = os.path.join(base, 'scripts', 'build_agency_info.py')
    if not os.path.exists(builder):
        log('[teamlook-sync] agency_info hook: build_agency_info.py 없음 — 건너뜀(기존 파일 유지)')
        return {'ok': False, 'why': 'builder missing'}
    cands = []
    env_snap = os.environ.get('AGENCY_SNAPSHOT', '').strip()
    if env_snap:
        cands.append(env_snap)
    for rel in (os.path.join('..', 'agency_engine_v2', 'data', 'snapshot.json'),
                os.path.join('..', '..', 'agency_engine_v2', 'data', 'snapshot.json'),
                os.path.join('..', '..', '..', 'agency_engine_v2', 'data', 'snapshot.json')):
        cands.append(os.path.normpath(os.path.join(base, rel)))
    snap = next((p for p in cands if os.path.exists(p)), '')
    if not snap:
        log('[teamlook-sync] agency_info hook: 에이전시 스냅샷 없음 — 건너뜀(기존 파일 유지)')
        return {'ok': False, 'why': 'snapshot missing'}
    try:
        proc = subprocess.run([sys.executable, builder, '--snapshot', snap], capture_output=True, text=True, timeout=120,
                              cwd=os.path.join(base, 'scripts'))
        out = (proc.stdout or '').strip()
        if proc.returncode != 0:
            log(f'[teamlook-sync] agency_info hook 실패(기존 파일 유지): {(proc.stderr or out or "")[-200:]}')
            return {'ok': False, 'why': f'rc {proc.returncode}'}
        log(f'[teamlook-sync] agency_info hook ok: {out.splitlines()[-1] if out else ""}'[:300])
        return {'ok': True}
    except Exception as e:  # noqa: BLE001
        log(f'[teamlook-sync] agency_info hook 예외(기존 파일 유지): {type(e).__name__}: {e}')
        return {'ok': False, 'why': str(e)}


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


FUTURE_FREE_OFFSETS = (1, 2)  # v3.4.1 — 내일(D+1)·모레(D+2) KST 예정 경기 (0원 공개 소스)


def collect_future_free(date_kst, prev, now, now_iso):
    """v3.4.1 — 0원 미래 일정: D+1·D+2 KST 예정 경기를 ESPN·KBL·WKBL·KOVO 공개 소스로 모은다.
    · API-Sports / SportsAPI Pro 호출 0회 · 오늘 matches 와 분리(matches_future) · 허용 리그만.
    · ESPN 은 KST d 경기가 ESPN 날짜 d-1·d 에 있으므로 두 날짜를 읽는다.
    """
    out = []
    seen = set()
    reg = build_standings_registry(prev or {})
    blk = {'schema': FUTURE_SCHEMA, 'updated_at': now_iso, 'source': 'free-public',
           'dates': {}, 'meta': {'source': 'free-public', 'calls': [], 'skipped': [], 'errors': [], 'requests': 0}}

    def add(m, src):
        if not m or m.get('status') != 'upcoming' or not m.get('kickoff'):
            return False
        if not is_allowed_match(m) or not safe_text(m):
            return False
        mid = str(m.get('id') or '')
        if not mid or mid in seen:
            return False
        seen.add(mid)
        out.append(m)
        return True

    # 1) ESPN 공개 스코어보드 (NBA · 5대 축구 · MLB · NHL)
    for sport in ('basketball', 'football', 'baseball', 'hockey'):
        for cfg in ESPN_SCOREBOARD.get(sport) or []:
            for off in FUTURE_FREE_OFFSETS:
                d = shift_date_kst(date_kst, off)
                for ed in (shift_date_kst(d, -1), d):
                    ed8 = ed.replace('-', '')
                    url = f"{ESPN_SCOREBOARD_BASE}{cfg['path']}/scoreboard?dates={ed8}"
                    doc, err = public_get_json(url)
                    blk['meta']['requests'] += 1
                    if err or not isinstance(doc, dict):
                        blk['meta']['errors'].append({'league': cfg['league_id'], 'date': ed8, 'error': str(err or 'empty')[:120]})
                        continue
                    for ev in doc.get('events') or []:
                        if not isinstance(ev, dict):
                            continue
                        if _kst_iso_from_espn_date(ev.get('date'))[:10] != d:
                            continue
                        m = _espn_event_to_match(cfg, ev, reg, sport, {})
                        if add(m, 'espn'):
                            blk['meta']['calls'].append({'source': 'espn', 'date': d, 'id': m['id']})
    # 2) 국내 공식 (KBL · WKBL · KOVO)
    for off in FUTURE_FREE_OFFSETS:
        d = shift_date_kst(date_kst, off)
        for lid, loader in (('kbl', _kbl_public_games), ('wkbl', _wkbl_public_games), ('kovo', _kovo_public_games)):
            try:
                games, err, reqs = loader(d)
            except Exception as e:  # noqa: BLE001
                games, err, reqs = [], f'{type(e).__name__}: {e}', 1
            blk['meta']['requests'] += int(reqs or 0)
            if err:
                blk['meta']['errors'].append({'source': lid, 'date': d, 'error': str(err)[:120]})
            for og in games or []:
                if og.get('status') != 'upcoming':
                    continue
                if lid == 'kbl':
                    m = _kblwkbl_new_match('kbl', og, d)
                elif lid == 'wkbl':
                    m = _kblwkbl_new_match('wkbl', og, d)
                else:
                    m = _kovo_new_match(og, d)
                if add(m, lid):
                    blk['meta']['calls'].append({'source': lid, 'date': d, 'id': m['id']})
    out.sort(key=lambda m: m.get('kickoff') or '')
    for off in FUTURE_FREE_OFFSETS:
        d = shift_date_kst(date_kst, off)
        ids = [m['id'] for m in out if str(m.get('kickoff') or '')[:10] == d]
        blk['dates'].setdefault(d, {})['free'] = {'fetched_at': now_iso, 'ok': True, 'selected': len(ids), 'ids': ids}
    blk['meta']['selected'] = len(out)
    return out, blk


def run_free_update(args, now):
    """v3.4.0 — 0원 구조 기본 경로. API-Sports / SportsAPI Pro 호출 0회.
    · 직전 스냅샷(Worker KV 우선)에서 0원 공개 데이터만 다시 계산한다:
      ESPN 공개 스코어보드(해외 5대 축구·NBA·MLB) + KBL·WKBL 공식(국내 농구) + KOVO 공식(V리그) +
      15개 리그 공식 순위표 + 한글 문자 중계(football ESPN) + 0원 공식 상세(KBL·NBA ESPN·WKBL·KOVO·해외 5대 축구).
    · 날짜가 바뀌면(00:00 KST) 어제 경기를 버리고 오늘(KST) 경기만 새로 채운다.
    · 오늘 KBL·WKBL 경기는 기존 목록에 없어도 공식 응답으로 추가한다(14경기 → 16경기)."""
    now_iso = now.replace(microsecond=0).isoformat()
    if args.in_path:
        try:
            with open(args.in_path, encoding='utf-8') as fh:
                prev = json.load(fh)
        except Exception as e:  # noqa: BLE001
            log(f'[teamlook-sync] free-update: --in 파일을 읽을 수 없음: {e}')
            return 1
    else:
        prev = load_prev_payload(args.out, args.worker_url, '')
    if not isinstance(prev, dict) or not isinstance(prev.get('matches'), list):
        log('[teamlook-sync] free-update: 직전 스냅샷 없음 — 중단')
        return 1
    prev = dict(prev)
    prev.pop('realtime', None)  # Worker v2.0.0 실시간 오버레이(응답 전용) 는 저장하지 않는다
    prev.pop('details', None)
    date_kst = args.date or (prev.get('date_kst') if args.in_path else '') or now.strftime('%Y-%m-%d')
    same_day = str(prev.get('date_kst') or '') == str(date_kst)
    # v3.3.8 — 허용 리그(Allowlist)만 남긴다 (기존 스냅샷의 잡리그 정리 · 날짜가 다르면 어제 경기는 버린다)
    matches = [dict(m) for m in prev.get('matches') or [] if is_allowed_match(m) and same_day]
    if same_day:
        # v3.4.0 — 이전 버전이 '한도 정지' 종목을 비워 둔 경우 그날 ESPN/공식 스코어보드로 다시 채운다
        pass
    per_sport = {}
    for sport in SPORTS:
        per_sport[sport] = {
            'ok': False, 'disabled': True, 'selected': 0, 'results': 0, 'remaining': None,
            'error': 'API-Sports disabled (API_SPORTS_ENABLED=false) — 0원 공개 소스 사용',
        }
    def _replace_sport(all_list, sport, new_list):
        out_list, ins = [], False
        for m in all_list:
            if m.get('sport') == sport:
                if not ins:
                    out_list.extend(new_list)
                    ins = True
            else:
                out_list.append(m)
        if not ins:
            out_list.extend(new_list)
        return out_list

    for sport in SPORTS:
        info = per_sport[sport]
        why = info['error']
        if ESPN_SCOREBOARD.get(sport):
            sm = [m for m in matches if m.get('sport') == sport]
            merged_sport, smeta = collect_espn_supplement(sport, date_kst, prev, sm, now, now_iso)
            smeta['why'] = why
            matches = _replace_sport(matches, sport, merged_sport)
            info['supplement'] = smeta
            log(f"[teamlook-sync] {sport}: espn supplement why={why} events={smeta['events']} updated={smeta['updated']} added={smeta['added']} requests={smeta['requests']} errors={smeta['errors'][:2]}")
        if sport == 'basketball':
            sm = [m for m in matches if m.get('sport') == sport]
            merged_sport, kmeta = collect_kbl_wkbl_supplement(date_kst, prev, sm, now, now_iso)
            kmeta['why'] = why
            matches = _replace_sport(matches, sport, merged_sport)
            info['supplement_kblwkbl'] = kmeta
            log(f"[teamlook-sync] {sport}: kbl/wkbl supplement why={why} events={kmeta['events']} matched={kmeta['matched']} updated={kmeta['updated']} added={kmeta['added']} requests={kmeta['requests']} errors={kmeta['errors'][:2]}")
        if sport == 'volleyball':
            sm = [m for m in matches if m.get('sport') == sport]
            merged_sport, vmeta = collect_kovo_supplement(date_kst, prev, sm, now, now_iso)
            vmeta['why'] = why
            matches = _replace_sport(matches, sport, merged_sport)
            info['supplement_kovo'] = vmeta
            log(f"[teamlook-sync] {sport}: kovo supplement why={why} events={vmeta['events']} matched={vmeta['matched']} updated={vmeta['updated']} added={vmeta['added']} requests={vmeta['requests']} errors={vmeta['errors'][:2]}")
        info['selected'] = sum(1 for m in matches if m.get('sport') == sport)
    _reloc = 0
    for _m in matches:
        if apply_team_ko_to_match(_m):
            _reloc += 1
    if _reloc:
        log(f'[teamlook-sync] free-update team_ko re-applied(league override 포함): {_reloc} matches')
    finished_now = newly_finished_transitions(prev if same_day else None, matches)
    ft = finish_trigger_tables(finished_now)
    trigger = None
    if ft['tables']:
        trigger = {'at': now_iso, 'tables': ft['tables'], 'finished': [{'id': m.get('id'), 'league_id': m.get('league_id'), 'sport': m.get('sport')} for m in finished_now][:20]}
        log(f"[teamlook-sync] finish trigger: 새로 끝난 경기 {len(finished_now)}건 → 즉시 순위표 재수집 {ft['tables']}")
    standings_block = collect_standings(prev.get('standings'), prev, '', date_kst, now, now_iso, force_tables=set(ft['tables']), trigger=trigger)
    counts = {s: sum(1 for m in matches if m.get('sport') == s) for s in SPORTS}
    counts['total'] = len(matches)
    # v3.4.1 — 0원 미래 일정(D+1~D+2) 수집: API-Sports future 수집(정지) 대신 ESPN·KBL·WKBL·KOVO 공개 소스
    try:
        future_matches, future_block = collect_future_free(date_kst, prev, now, now_iso)
    except Exception as e:  # noqa: BLE001
        future_matches, future_block = [], {'schema': FUTURE_SCHEMA, 'updated_at': now_iso, 'source': 'free-public',
                                            'dates': {}, 'meta': {'errors': [f'{type(e).__name__}: {e}'], 'requests': 0}}
        log(f'[teamlook-sync] free future failed: {type(e).__name__}: {e}')
    future_matches = [m for m in future_matches if is_allowed_match(m)]
    counts['future'] = len(future_matches)
    log(f"[teamlook-sync] free future D+1~D+2: {len(future_matches)}경기 · requests={future_block.get('meta', {}).get('requests')} · errors={future_block.get('meta', {}).get('errors')[:2]}")
    quota = {s: {'remaining': None, 'limit': 100, 'calls_this_run': 0, 'api_sports_enabled': False} for s in SPORTS}
    payload = dict(prev)
    payload.pop('realtime', None)
    payload.pop('details', None)
    payload.update({'schema': SCHEMA, 'source': SOURCE, 'is_real': True, 'date_kst': date_kst, 'updated_at': now_iso,
                    'counts': counts, 'quota': quota, 'api_sports_enabled': False, 'sports': per_sport,
                    'team_ko_version': TEAM_KO_VERSION, 'future': future_block,
                    'standings': standings_block, 'matches': matches, 'matches_future': future_matches})
    if not same_day:
        payload.pop('sportpro', None)
    # v3.3.4 — 0원 공식 공개 API 상세(KBL · NBA ESPN · WKBL · KOVO · 해외 5대 축구) — API-Sports 호출 0회
    try:
        _idx = fetch_detail_index(args.worker_url)
        off_details, off_meta = collect_official_details(matches, {}, _idx, date_kst, now, now_iso)
        if off_details:
            payload['details'] = off_details
        payload['detail_meta'] = {'official': off_meta}
        log(f"[teamlook-sync] free-update official details: fetched={len(off_meta['fetched'])} requests={off_meta['requests']} "
            f"kbl={len(off_meta['sources']['kbl']['fetched'])} nba_espn={len(off_meta['sources']['espn_nba']['fetched'])} "
            f"wkbl={len(off_meta['sources']['wkbl']['fetched'])} kovo={len(off_meta['sources']['kovo']['fetched'])} "
            f"fbl_espn={len((off_meta['sources'].get('espn_football') or {}).get('fetched') or [])} "
            f"errors={off_meta['errors'][:3]}")
    except Exception as e:  # noqa: BLE001
        log(f'[teamlook-sync] free-update official details failed: {type(e).__name__}: {e}')
    if BANNED_RE.search(json.dumps({k: v for k, v in payload.items() if k not in ('matches', 'matches_future', 'details')}, ensure_ascii=False)):
        log('[teamlook-sync] 금지 용어 감지 — 저장 중단')
        return 1
    out_dir = os.path.dirname(os.path.abspath(args.out))
    os.makedirs(out_dir, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.live_matches_', suffix='.json', dir=out_dir)
    with os.fdopen(fd, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(payload, ensure_ascii=False, separators=(',', ':')))
    os.replace(tmp, args.out)
    try:
        os.chmod(args.out, 0o644)
    except OSError:
        pass
    log(f"[teamlook-sync] free-update saved {args.out} · total={counts['total']} ({', '.join(f'{s}={counts[s]}' for s in SPORTS)}) · updated_at={now_iso} · standings={list((standings_block.get('leagues') or {}).keys())}")
    if not args.skip_agency:
        _ag = update_agency_info_if_possible()
        log(f'[teamlook-sync] agency_info hook: {_ag}')
    return 0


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
    ap.add_argument('--free-update', action='store_true', help='v3.3.2 — API-Sports/SportsAPI Pro 호출 0회. 직전 스냅샷에서 공개 순위표와 한도 정지 종목 ESPN 보완만 갱신')
    ap.add_argument('--in', dest='in_path', default='', help='--free-update 입력 스냅샷 파일(없으면 Worker KV/--out 사용)')
    ap.add_argument('--skip-agency', action='store_true', help='agency_info.json 자동 갱신 훅 건너뛰기')
    args = ap.parse_args()

    load_team_ko()
    logo_n = load_logo_overrides()
    log(f'[teamlook-sync] logo overrides loaded: {logo_n} (scripts/logo_overrides.json)')
    if args.relocalize:
        return relocalize_existing(args.out)

    now = datetime.now(KST)
    date_kst = args.date or now.strftime('%Y-%m-%d')
    now_iso = now.replace(microsecond=0).isoformat()
    use_api = bool(args.cache_dir) or api_sports_enabled()
    use_sp = bool(args.cache_dir) or sportspipro_enabled()
    log(f'[teamlook-sync] gates: API_SPORTS_ENABLED={"true" if use_api else "false"} (호출 {"가능" if use_api else "0회"}) · SPORTSAPIPRO_LIVE_ENABLED={"true" if use_sp else "false"} (호출 {"가능" if use_sp else "0회"})')
    if args.free_update or not use_api:
        if not args.free_update:
            log('[teamlook-sync] API-Sports 기본 OFF → 0원 공개 소스(ESPN·KBL·WKBL·KOVO 공식·순위표·문자 중계) 경로로 실행')
        return run_free_update(args, now)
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
    paused_sports = []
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
        if sport not in NORM or sport not in URLS:
            # v3.3.26 — hockey 는 API-Sports 미지원 → 0원 ESPN 경로(collect_espn_supplement)에서만 채운다
            per_sport[sport] = {'ok': False, 'disabled': True, 'selected': 0, 'results': 0, 'remaining': None,
                                'error': 'not in API-Sports — 0원 ESPN(hockey/nhl) 경로 사용'}
            quota[sport] = {'remaining': None, 'limit': 100, 'calls_this_run': 0}
            kept = [m for m in (prev_same_day.get('matches', []) if prev_same_day else []) if m.get('sport') == sport]
            if kept:
                all_matches.extend(kept)
            log(f'[teamlook-sync] {sport}: API-Sports 미지원 → 건너뜀(0원 ESPN 경로)')
            continue
        prev_rem = to_int((prev_quota.get(sport) or {}).get('remaining')) if isinstance(prev_quota.get(sport), dict) else None
        if quota_guided and prev_rem is not None and prev_rem <= STOP_REMAINING:
            info = {'ok': False, 'selected': 0, 'results': 0, 'remaining': prev_rem,
                    'error': f'quota guard: remaining {prev_rem} <= {STOP_REMAINING} → 이번 실행 건너뜀', 'skipped_quota': True}
            kept = [m for m in (prev_same_day.get('matches', []) if prev_same_day else []) if m.get('sport') == sport]
            all_matches.extend(kept)
            info['kept_previous'] = len(kept)
            per_sport[sport] = info
            quota[sport] = {'remaining': prev_rem, 'limit': 100, 'calls_this_run': 0}
            paused_sports.append({'sport': sport, 'why': f'quota guard remaining {prev_rem} <= {STOP_REMAINING}'})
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
                    if not is_allowed_match(m):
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
        if not info['ok']:
            paused_sports.append({'sport': sport, 'why': info.get('error') or 'fetch failed'})
        log(f"[teamlook-sync] {sport}: ok={info['ok']} results={info['results']} selected={info['selected']} remaining={rem} err={info['error'] or '-'}")

    # v3.3.2 — 한도 정지 종목 0원 실시간 보완: ESPN 공개 스코어보드(실제 스코어·상태만 · API-Sports/SportsAPI Pro 추가 호출 0회)
    for _item in paused_sports:
        if args.cache_dir:
            break
        _sport = _item['sport']
        _sm = [m for m in all_matches if m.get('sport') == _sport]
        _merged, _smeta = collect_espn_supplement(_sport, date_kst, prev, _sm, now, now_iso)
        _smeta['why'] = _item.get('why') or ''
        if _sport == 'basketball':
            _merged, _kmeta = collect_kbl_wkbl_supplement(date_kst, prev, _merged, now, now_iso)
            _kmeta['why'] = _item.get('why') or ''
            per_sport.setdefault(_sport, {})['supplement_kblwkbl'] = _kmeta
            log(f"[teamlook-sync] {_sport}: kbl/wkbl supplement why={_item.get('why')} events={_kmeta['events']} matched={_kmeta['matched']} updated={_kmeta['updated']} requests={_kmeta['requests']} errors={_kmeta['errors'][:2]}")
        _new_all, _ins = [], False
        for _m in all_matches:
            if _m.get('sport') == _sport:
                if not _ins:
                    _new_all.extend(_merged)
                    _ins = True
            else:
                _new_all.append(_m)
        if not _ins:
            _new_all.extend(_merged)
        all_matches = _new_all
        per_sport.setdefault(_sport, {})['supplement'] = _smeta
        log(f"[teamlook-sync] {_sport}: espn supplement why={_item.get('why')} events={_smeta['events']} updated={_smeta['updated']} added={_smeta['added']} requests={_smeta['requests']} errors={_smeta['errors'][:2]}")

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
    # v3.3.4 — 리그 조건 분기(team_ko league_overrides) 포함 재적용: 배구 남자부 'KB Stars' → 의정부 KB손해보험 스타즈
    _reloc = sum(1 for _m in all_matches if apply_team_ko_to_match(_m))
    if _reloc:
        log(f'[teamlook-sync] team_ko re-applied(league override 포함): {_reloc} matches')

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
        sp_key = os.environ.get('SPORTSAPIPRO_KEY', '') if use_sp else ''
        if not args.no_firsts:
            if not use_sp:
                log('[teamlook-sync] SportsAPI Pro 플러그 OFF (SPORTSAPIPRO_LIVE_ENABLED=false) — 상세 수집 건너뜀(기존 데이터 유지)')
            elif not sp_key:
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

    # v3.3.4 — 0원 공식 공개 API 상세 기록(KBL · NBA ESPN · WKBL · KOVO V리그) — API-Sports / SportsAPI Pro 호출 0회
    #   · 위에서 이미 상세를 채운 경기(existing=details)는 건드리지 않는다 · 종료 상세가 이미 있으면 재호출 0회
    if not args.cache_dir:
        try:
            _idx = fetch_detail_index('' if args.cache_dir else args.worker_url)
            off_details, off_meta = collect_official_details(all_matches, details, _idx, date_kst, now, now_iso)
            if off_details:
                details.update(off_details)
            detail_meta['official'] = off_meta
            log(f"[teamlook-sync] official details: fetched={len(off_meta['fetched'])} requests={off_meta['requests']} "
                f"kbl={len(off_meta['sources']['kbl']['fetched'])} nba_espn={len(off_meta['sources']['espn_nba']['fetched'])} "
                f"wkbl={len(off_meta['sources']['wkbl']['fetched'])} kovo={len(off_meta['sources']['kovo']['fetched'])} "
                f"fbl_espn={len((off_meta['sources'].get('espn_football') or {}).get('fetched') or [])} "
                f"errors={off_meta['errors'][:3]}")
        except Exception as e:  # noqa: BLE001
            detail_meta['official'] = {'errors': [f'{type(e).__name__}: {e}'[:200]]}
            log(f'[teamlook-sync] official details failed: {type(e).__name__}: {e}')

    # v3.3.2 — (8) 리그 공식 순위표 15개 표(0원 공개 데이터 · 경기 종료 트리거) + (14) SportsAPI Pro 축구 V2 프리뷰
    finished_now = newly_finished_transitions(prev, all_matches)
    ft = finish_trigger_tables(finished_now)
    _trigger = None
    if ft['tables']:
        _trigger = {'at': now_iso, 'tables': ft['tables'], 'finished': [{'id': m.get('id'), 'league_id': m.get('league_id'), 'sport': m.get('sport')} for m in finished_now][:20]}
        log(f"[teamlook-sync] finish trigger: 새로 끝난 경기 {len(finished_now)}건 → 즉시 순위표 재수집 {ft['tables']}")
    standings_block = collect_standings(prev_standings, prev, args.cache_dir, date_kst, now, now_iso, force_tables=set(ft['tables']), trigger=_trigger)
    previews_block = collect_football_sp_previews(all_matches, prev, (os.environ.get('SPORTSAPIPRO_KEY', '') if use_sp else ''), args.cache_dir, date_kst, now, now_iso)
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
    if not args.skip_agency:
        _ag = update_agency_info_if_possible()
        log(f'[teamlook-sync] agency_info hook: {_ag}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
