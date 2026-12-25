#!/usr/bin/env python3
"""TEAMLOOK SPORTS v2.3 — TheSportsDB 무료 공개 API 팀 로고 매핑 생성 스크립트.

- 구단 공식 로고 파일을 우리 저장소에 긁어 재배포하지 않는다.
- 오직 TheSportsDB(https://www.thesportsdb.com) 무료 API 가 반환하는 공개
  strBadge / strTeamBadge 이미지 URL 만 검증해서 data_source.js 의 TEAM_LOGOS 맵에 저장한다.
- 검증 항목: HTTP 200 · JSON teams 존재 · 종목(strSport) 일치 · 팀명(strTeam) 일치 ·
  https URL · 이미지 URL GET 200 + content-type image/*
- DB 에 없는 구단은 맵에 넣지 않는다 → app.js 가 기존 벡터 크레스트(emblemSvg) 로 폴백.

실행: python3 work/teamlook_app/scripts/fetch_team_logos.py
결과: work/teamlook_app/data/team_logos.json (검증 상세 + 맵)
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_JSON = os.path.join(BASE_DIR, 'data', 'team_logos.json')
CACHE_JSON = os.path.join(BASE_DIR, 'data', 'team_logos_query_cache.json')

# 2026-12-25 확인: 기존 무료 키 '3' 은 영구 비활성 안내(403) → TheSportsDB 가 안내하는
# 새 무료 테스트 키 '123' 사용. 키가 또 바뀌면 여기 1줄만 고치면 된다.
API_KEYS = ['123', '3']
API_URL = 'https://www.thesportsdb.com/api/v1/json/{key}/searchteams.php?t={q}'

SPORT_MAP = {
    'football': 'Soccer',
    'basketball': 'Basketball',
    'volleyball': 'Volleyball',
    'baseball': 'Baseball',
}

# teamId: (sport, [(검색어, 반드시 strTeam 에 포함돼야 할 정규식 토큰 목록)], 리그 힌트 정규식)
# 토큰은 전부(AND) strTeam 에 있어야 하고, 리그 힌트가 주어지면 strLeague 에도 있어야 한다.
TEAM_CANDIDATES = {
    # ── 축구: K리그1 ──
    'incheon': ('football', [('Incheon United', [r'incheon'])], r'K League'),
    'fcseoul': ('football', [('FC Seoul', [r'seoul'])], r'K League'),
    'ulsan': ('football', [('Ulsan HD', [r'ulsan']), ('Ulsan Hyundai', [r'ulsan'])], r'K League'),
    'jeonbuk': ('football', [('Jeonbuk Hyundai Motors', [r'jeonbuk']), ('Jeonbuk', [r'jeonbuk'])], r'K League'),
    'pohang': ('football', [('Pohang Steelers', [r'pohang'])], r'K League'),
    'suwonfc': ('football', [('Suwon FC', [r'suwon', r'fc'])], r'K League'),
    'daejeon': ('football', [('Daejeon Hana Citizen', [r'daejeon', r'citizen']), ('Daejeon Citizen', [r'daejeon'])], r'K League'),
    'gwangju': ('football', [('Gwangju FC', [r'gwangju'])], r'K League'),
    'gangwon': ('football', [('Gangwon FC', [r'gangwon'])], r'K League'),
    'jeju': ('football', [('Jeju United', [r'jeju']), ('Jeju SK', [r'jeju'])], r'K League'),
    'daegu': ('football', [('Daegu FC', [r'daegu'])], r'K League'),
    'gimcheon': ('football', [('Gimcheon Sangmu', [r'gimcheon'])], r'K League'),
    # ── 축구: K리그2 ──
    'suwonsamsung': ('football', [('Suwon Samsung Bluewings', [r'suwon', r'samsung'])], r'K League'),
    'busan': ('football', [('Busan IPark', [r'busan'])], r'K League'),
    'seoul-eland': ('football', [('Seoul E-Land FC', [r'seoul']), ('Seoul E-Land', [r'seoul']), ('Seoul E Land', [r'seoul'])], r'K League'),
    'jeonnam': ('football', [('Jeonnam Dragons', [r'jeonnam'])], r'K League 2'),
    'bucheon': ('football', [('Bucheon FC 1995', [r'bucheon'])], r'K League'),
    'chungnam-asan': ('football', [('Chungnam Asan', [r'chungnam'])], r'K League 2'),
    'gyeongnam': ('football', [('Gyeongnam FC', [r'gyeongnam'])], r'K League 2'),
    'gimpo': ('football', [('Gimpo FC', [r'gimpo'])], r'K League 2'),
    'cheongju': ('football', [('Chungbuk Cheongju', [r'cheongju'])], r'K League 2'),
    'seongnam': ('football', [('Seongnam FC', [r'seongnam'])], r'K League 2'),
    'cheonan': ('football', [('Cheonan City', [r'cheonan'])], r'K League 2'),
    'ansan': ('football', [('Ansan Greeners', [r'ansan'])], r'K League 2'),
    'hwaseong': ('football', [('Hwaseong FC', [r'hwaseong'])], r'K League 2'),
    'gimhae': ('football', [('Gimhae FC', [r'gimhae'])], r'K League 2'),
    'yongin': ('football', [('Yongin FC', [r'yongin'])], r'K League 2'),
    'paju': ('football', [('Paju Frontier', [r'paju']), ('Paju Frontier FC', [r'paju'])], r'K League 2'),
    # ── 축구: 해외 (v2.5.0 유럽 5대 리그 — EPL·라리가·분데스리가·세리에A·리그1 각 10팀) ──
    'tottenham': ('football', [('Tottenham Hotspur', [r'tottenham'])], r'Premier League'),
    'arsenal': ('football', [('Arsenal', [r'arsenal'])], r'Premier League'),
    'liverpool': ('football', [('Liverpool', [r'liverpool'])], r'Premier League'),
    'mancity': ('football', [('Manchester City', [r'manchester', r'city'])], r'Premier League'),
    'chelsea': ('football', [('Chelsea', [r'chelsea'])], r'Premier League'),
    'manutd': ('football', [('Manchester United', [r'manchester', r'united'])], r'Premier League'),
    'newcastle': ('football', [('Newcastle United', [r'newcastle'])], r'Premier League'),
    'astonvilla': ('football', [('Aston Villa', [r'aston', r'villa'])], r'Premier League'),
    'brighton': ('football', [('Brighton and Hove Albion', [r'brighton']), ('Brighton', [r'brighton'])], r'Premier League'),
    'westham': ('football', [('West Ham United', [r'west ham'])], r'Premier League|Championship'),
    # 라리가
    'realmadrid': ('football', [('Real Madrid', [r'real', r'madrid'])], r'La Liga|LaLiga'),
    'barcelona': ('football', [('Barcelona', [r'barcelona']), ('FC Barcelona', [r'barcelona'])], r'La Liga|LaLiga'),
    'atletico': ('football', [('Atletico Madrid', [r'atl']), ('Atlético de Madrid', [r'atl']), ('Atletico de Madrid', [r'atl'])], r'La Liga|LaLiga'),
    'athletic': ('football', [('Athletic Bilbao', [r'athletic']), ('Athletic Club', [r'athletic'])], r'La Liga|LaLiga'),
    'sociedad': ('football', [('Real Sociedad', [r'sociedad'])], r'La Liga|LaLiga'),
    'villarreal': ('football', [('Villarreal', [r'villarreal'])], r'La Liga|LaLiga'),
    'betis': ('football', [('Real Betis', [r'betis'])], r'La Liga|LaLiga'),
    'sevilla': ('football', [('Sevilla', [r'sevilla'])], r'La Liga|LaLiga'),
    'valencia': ('football', [('Valencia', [r'valencia'])], r'La Liga|LaLiga'),
    'girona': ('football', [('Girona', [r'girona'])], r'La Liga|LaLiga'),
    # 분데스리가
    'bayern': ('football', [('Bayern Munich', [r'bayern'])], r'Bundesliga'),
    'dortmund': ('football', [('Borussia Dortmund', [r'dortmund'])], r'Bundesliga'),
    'leverkusen': ('football', [('Bayer Leverkusen', [r'bayer', r'leverkusen']), ('Bayer 04 Leverkusen', [r'bayer', r'leverkusen'])], r'Bundesliga'),
    'leipzig': ('football', [('RB Leipzig', [r'leipzig'])], r'Bundesliga'),
    'stuttgart': ('football', [('VfB Stuttgart', [r'stuttgart'])], r'Bundesliga'),
    'frankfurt': ('football', [('Eintracht Frankfurt', [r'frankfurt'])], r'Bundesliga'),
    'freiburg': ('football', [('SC Freiburg', [r'freiburg'])], r'Bundesliga'),
    'gladbach': ('football', [('Borussia Monchengladbach', [r'monchengladbach']), ('Borussia Mönchengladbach', [r'mönchengladbach']), ('Monchengladbach', [r'monchengladbach'])], r'Bundesliga'),
    'wolfsburg': ('football', [('VfL Wolfsburg', [r'wolfsburg'])], r'Bundesliga'),
    'mainz': ('football', [('Mainz', [r'mainz']), ('Mainz 05', [r'mainz'])], r'German Bundesliga'),
    # 세리에A
    'inter': ('football', [('Inter Milan', [r'inter', r'milan'])], r'Serie A'),
    'acmilan': ('football', [('AC Milan', [r'\bac\b', r'milan'])], r'Serie A'),
    'juventus': ('football', [('Juventus', [r'juventus'])], r'Serie A'),
    'napoli': ('football', [('Napoli', [r'napoli'])], r'Serie A'),
    'atalanta': ('football', [('Atalanta', [r'atalanta'])], r'Serie A'),
    'roma': ('football', [('AS Roma', [r'roma'])], r'Serie A'),
    'lazio': ('football', [('Lazio', [r'lazio'])], r'Serie A'),
    'fiorentina': ('football', [('Fiorentina', [r'fiorentina'])], r'Serie A'),
    'bologna': ('football', [('Bologna', [r'bologna'])], r'Serie A'),
    'torino': ('football', [('Torino', [r'torino'])], r'Serie A'),
    # 리그1
    'psg': ('football', [('PSG Paris', [r'paris', r'saint']), ('Paris Saint-Germain', [r'paris', r'saint']), ('Paris Saint Germain', [r'paris', r'saint'])], r'Ligue 1'),
    'monaco': ('football', [('Monaco', [r'monaco']), ('AS Monaco', [r'monaco'])], r'Ligue 1'),
    'marseille': ('football', [('Olympique Marseille', [r'marseille']), ('Olympique de Marseille', [r'marseille'])], r'Ligue 1'),
    'lille': ('football', [('Lille OSC', [r'lille']), ('Lille', [r'lille'])], r'Ligue 1'),
    'lyon': ('football', [('Olympique Lyonnais', [r'lyon'])], r'Ligue 1'),
    'nice': ('football', [('OGC Nice', [r'nice'])], r'Ligue 1'),
    'lens': ('football', [('RC Lens', [r'lens'])], r'Ligue 1'),
    'rennes': ('football', [('Stade Rennais', [r'rennes']), ('Rennes', [r'rennes'])], r'Ligue 1'),
    'brest': ('football', [('Stade Brestois', [r'brest']), ('Brest', [r'brest'])], r'Ligue 1'),
    'strasbourg': ('football', [('Strasbourg', [r'strasbourg'])], r'Ligue 1'),

    # ── 농구: KBL ──
    'seoul-sk': ('basketball', [('Seoul SK Knights', [r'sk', r'seoul']), ('SK Knights', [r'sk'])], r'Korean Basketball League|KBL'),
    'wonju-db': ('basketball', [('Wonju DB Promy', [r'wonju', r'db']), ('Wonju Dongbu Promy', [r'wonju'])], r'Korean Basketball League|KBL'),
    'changwon-lg': ('basketball', [('Changwon LG Sakers', [r'changwon', r'lg']), ('LG Sakers', [r'lg', r'saker'])], r'Korean Basketball League|KBL'),
    'suwon-kt': ('basketball', [('Suwon KT Sonicboom', [r'suwon', r'kt']), ('KT Sonicboom', [r'kt', r'sonic'])], r'Korean Basketball League|KBL'),
    'ulsan-mobis': ('basketball', [('Ulsan Hyundai Mobis Phoebus', [r'mobis']), ('Hyundai Mobis', [r'mobis'])], r'Korean Basketball League|KBL'),
    'anyang-kgc': ('basketball', [('Anyang Jung Kwan Jang Red Boosters', [r'anyang']), ('Anyang KGC', [r'anyang']), ('Anyang', [r'anyang'])], r'Korean Basketball League|KBL'),
    'goyang-sono': ('basketball', [('Goyang Sono Skygunners', [r'goyang', r'sono']), ('Goyang', [r'goyang'])], r'Korean Basketball League|KBL'),
    'daegu-kogas': ('basketball', [('Daegu KOGAS Pegasus', [r'daegu', r'kogas']), ('Daegu', [r'daegu'])], r'Korean Basketball League|KBL'),
    'seoul-samsung': ('basketball', [('Seoul Samsung Thunders', [r'samsung', r'thunder']), ('Samsung Thunders', [r'samsung', r'thunder'])], r'Korean Basketball League|KBL'),
    'busan-kcc': ('basketball', [('Busan KCC Egis', [r'kcc']), ('KCC Egis', [r'kcc'])], r'Korean Basketball League|KBL'),
    # ── 농구: WKBL ──
    'kb-stars': ('basketball', [('Cheongju KB Stars', [r'kb', r'star']), ('KB Stars Women', [r'kb', r'star']), ('Cheongju KB', [r'kb'])], r'Women|WKBL|No League'),
    'bnk': ('basketball', [('Busan BNK Sum', [r'bnk']), ('BNK Sum Women', [r'bnk']), ('BNK Sum', [r'bnk'])], r'Women|WKBL|No League'),
    'samsung-life': ('basketball', [('Yongin Samsung Life Blue Minx', [r'samsung', r'life']), ('Samsung Life Blueminx', [r'samsung', r'life'])], r'Women|WKBL|No League'),
    'woori-won': ('basketball', [('Asan Woori Bank Wibee', [r'woori']), ('Woori Bank Wibee', [r'woori']), ('Woori Bank', [r'woori'])], r'Women|WKBL|No League'),
    'shinhan': ('basketball', [('Incheon Shinhan Bank S-Birds', [r'shinhan']), ('Shinhan Bank S-Birds', [r'shinhan']), ('Incheon Shinhan', [r'shinhan'])], r'Women|WKBL|No League'),
    'hana': ('basketball', [('Bucheon Hana 1Q', [r'hana']), ('Hana 1Q Women', [r'hana']), ('Bucheon Hana', [r'hana'])], r'Women|WKBL|No League'),
    # ── 농구: NBA (v2.4.0) ──
    'nba-bos': ('basketball', [('Boston Celtics', [r'celtics'])], r'NBA'),
    'nba-nyk': ('basketball', [('New York Knicks', [r'knicks'])], r'NBA'),
    'nba-mil': ('basketball', [('Milwaukee Bucks', [r'bucks'])], r'NBA'),
    'nba-cle': ('basketball', [('Cleveland Cavaliers', [r'cavaliers'])], r'NBA'),
    'nba-orl': ('basketball', [('Orlando Magic', [r'magic'])], r'NBA'),
    'nba-mia': ('basketball', [('Miami Heat', [r'heat'])], r'NBA'),
    'nba-phi': ('basketball', [('Philadelphia 76ers', [r'76ers|sixers'])], r'NBA'),
    'nba-ind': ('basketball', [('Indiana Pacers', [r'pacers'])], r'NBA'),
    'nba-den': ('basketball', [('Denver Nuggets', [r'nuggets'])], r'NBA'),
    'nba-okc': ('basketball', [('Oklahoma City Thunder', [r'thunder'])], r'NBA'),
    'nba-min': ('basketball', [('Minnesota Timberwolves', [r'timberwolves'])], r'NBA'),
    'nba-lal': ('basketball', [('Los Angeles Lakers', [r'lakers'])], r'NBA'),
    'nba-gsw': ('basketball', [('Golden State Warriors', [r'warriors'])], r'NBA'),
    'nba-dal': ('basketball', [('Dallas Mavericks', [r'mavericks'])], r'NBA'),
    'nba-lac': ('basketball', [('Los Angeles Clippers', [r'clippers'])], r'NBA'),
    'nba-phx': ('basketball', [('Phoenix Suns', [r'suns'])], r'NBA'),

    # ── 배구: V리그 남자부 ──
    'koreanair': ('volleyball', [('Incheon Korean Air Jumbos', [r'korean air']), ('Korean Air Jumbos', [r'korean air'])], r'V-League|V League|Korean V'),
    'hyundai-capital': ('volleyball', [('Cheonan Hyundai Capital Skywalkers', [r'hyundai', r'capital']), ('Hyundai Capital Skywalkers', [r'hyundai', r'capital'])], r'V-League|V League|Korean V'),
    'okman': ('volleyball', [('Ansan OK Savings Bank Rush & Cash', [r'ok']), ('OK Rush', [r'ok']), ('Ansan OK', [r'ok'])], r'V-League|V League|Korean V|No League'),
    'kepco': ('volleyball', [('Suwon Korea Electric Power Vixtorm', [r'korea electric']), ('KEPCO Vixtorm', [r'kepco']), ('Korea Electric Power', [r'korea electric'])], r'V-League|V League|Korean V'),
    'samsung-fire': ('volleyball', [('Daejeon Samsung Fire & Marine Bluefangs', [r'samsung', r'fire']), ('Samsung Fire Bluefangs', [r'samsung', r'fire']), ('Bluefangs', [r'bluefang'])], r'V-League|V League|Korean V|No League'),
    'kb-ins': ('volleyball', [('Uijeongbu KB Insurance Stars', [r'kb', r'insurance']), ('KB Insurance', [r'kb'])], r'V-League|V League|Korean V'),
    'woori-card': ('volleyball', [('Seoul Woori Card Wibee', [r'woori', r'card']), ('Woori Card', [r'woori'])], r'V-League|V League|Korean V'),
    # ── 배구: V리그 여자부 ──
    'heungkuk': ('volleyball', [('Incheon Heungkuk Life Pink Spiders', [r'heungkuk']), ('Heungkuk', [r'heungkuk'])], r'V-League|V League|Korean V'),
    'hyundai-e': ('volleyball', [('Suwon Hyundai E&C Hillstate', [r'hyundai']), ('Hyundai Hillstate', [r'hyundai'])], r'V-League|V League|Korean V'),
    'pinkspiders': ('volleyball', [('Daejeon Jung Kwan Jang Red Sparks', [r'red spark']), ('Daejeon Red Sparks', [r'red spark']), ('Jung Kwan Jang Red Sparks', [r'red spark'])], r'V-League|V League|Korean V|No League'),
    'gs-caltex': ('volleyball', [('Seoul GS Caltex Seoul KIXX', [r'gs']), ('GS Caltex', [r'gs'])], r'V-League|V League|Korean V'),
    'ibk': ('volleyball', [('Hwaseong IBK Altos', [r'ibk']), ('IBK Altos', [r'ibk'])], r'V-League|V League|Korean V'),
    'dodram': ('volleyball', [('Gimcheon Korea Expressway Hi-pass', [r'expressway']), ('Korea Expressway', [r'expressway'])], r'V-League|V League|Korean V'),
    'pepper': ('volleyball', [('Gwangju Pepper Savings Bank AI Peppers', [r'pepper']), ('AI Peppers', [r'pepper']), ('Pepper Savings', [r'pepper'])], r'V-League|V League|Korean V|No League'),

    # ── 야구: KBO ──
    'kia': ('baseball', [('KIA Tigers', [r'kia'])], r'KBO|Korean Baseball'),
    'lg': ('baseball', [('LG Twins', [r'lg', r'twins']), ('LG Twins', [r'lg'])], r'KBO|Korean Baseball'),
    'samsung-lions': ('baseball', [('Samsung Lions', [r'samsung', r'lion'])], r'KBO|Korean Baseball'),
    'doosan': ('baseball', [('Doosan Bears', [r'doosan'])], r'KBO|Korean Baseball'),
    'ssg': ('baseball', [('SSG Landers', [r'ssg'])], r'KBO|Korean Baseball'),
    'lotte': ('baseball', [('Lotte Giants', [r'lotte'])], r'KBO|Korean Baseball'),
    'hanwha': ('baseball', [('Hanwha Eagles', [r'hanwha'])], r'KBO|Korean Baseball'),
    'nc': ('baseball', [('NC Dinos', [r'dino']), ('NC Dinos', [r'nc', r'dino'])], r'KBO|Korean Baseball'),
    'kt': ('baseball', [('KT Wiz', [r'kt']), ('KT Wiz Suwon', [r'kt']), ('KT Wiz Women', [r'kt'])], r'KBO|Korean Baseball'),
    'kiwoom': ('baseball', [('Kiwoom Heroes', [r'kiwoom']), ('Kiwoom', [r'kiwoom'])], r'KBO|Korean Baseball'),
    # ── 야구: MLB (v2.4.0) ──
    'lad': ('baseball', [('Los Angeles Dodgers', [r'dodgers'])], r'MLB|Major League Baseball'),
    'sd': ('baseball', [('San Diego Padres', [r'padres'])], r'MLB|Major League Baseball'),
    'sf': ('baseball', [('San Francisco Giants', [r'giants'])], r'MLB|Major League Baseball'),
    'nyy': ('baseball', [('New York Yankees', [r'yankees'])], r'MLB|Major League Baseball'),
    'nym': ('baseball', [('New York Mets', [r'mets'])], r'MLB|Major League Baseball'),
    'bos': ('baseball', [('Boston Red Sox', [r'red sox'])], r'MLB|Major League Baseball'),
    'phi': ('baseball', [('Philadelphia Phillies', [r'phillies'])], r'MLB|Major League Baseball'),
    'atl': ('baseball', [('Atlanta Braves', [r'braves'])], r'MLB|Major League Baseball'),
    'hou': ('baseball', [('Houston Astros', [r'astros'])], r'MLB|Major League Baseball'),
    'tex': ('baseball', [('Texas Rangers', [r'rangers'])], r'MLB|Major League Baseball'),
    'ari': ('baseball', [('Arizona Diamondbacks', [r'diamondbacks'])], r'MLB|Major League Baseball'),
    'tor': ('baseball', [('Toronto Blue Jays', [r'blue jays'])], r'MLB|Major League Baseball'),
    'chc': ('baseball', [('Chicago Cubs', [r'cubs'])], r'MLB|Major League Baseball'),
    'sea': ('baseball', [('Seattle Mariners', [r'mariners'])], r'MLB|Major League Baseball'),
    'bal': ('baseball', [('Baltimore Orioles', [r'orioles'])], r'MLB|Major League Baseball'),
    'cle': ('baseball', [('Cleveland Guardians', [r'guardians'])], r'MLB|Major League Baseball'),
}

HEADERS = {
    'User-Agent': 'curl/8.5.0',
    'Accept': 'application/json,image/*,*/*',
}

# 무료 API 제한(분당 30회) — 초과하면 Cloudflare 403/429(1015). 최소 2.4초 간격 + 429/403 백오프.
_MIN_INTERVAL = 3.0
_last_call = [0.0]
DEADLINE = [None]


def http_get(url, timeout=25):
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.headers.get('Content-Type', ''), r.read()
    except urllib.error.HTTPError as e:
        return e.code, '', e.read() if hasattr(e, 'read') else b''


def throttle():
    wait = _MIN_INTERVAL - (time.time() - _last_call[0])
    if wait > 0:
        time.sleep(wait)
    _last_call[0] = time.time()


def load_cache():
    try:
        with open(CACHE_JSON, encoding='utf-8') as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return {}


def save_cache(cache):
    os.makedirs(os.path.dirname(CACHE_JSON), exist_ok=True)
    with open(CACHE_JSON, 'w', encoding='utf-8') as f:
        json.dump(cache, f, ensure_ascii=False)


def api_search(query, retries=4):
    """TheSportsDB searchteams → teams 배열(또는 []). 실패 시 백오프 후 재시도. 쿼리 캐시."""
    cache = load_cache()
    if query in cache:
        return cache[query]
    last = ''
    for key in API_KEYS:
        url = API_URL.format(key=key, q=urllib.parse.quote(query))
        for attempt in range(retries):
            if DEADLINE[0] is not None and time.time() > DEADLINE[0]:
                return None
            throttle()
            try:
                status, _ct, raw = http_get(url)
                if status == 200:
                    text = raw.decode('utf-8', 'replace').strip()
                    if not text:
                        last = 'empty body'
                        time.sleep(6)
                        continue
                    data = json.loads(text)
                    if 'teams' in data:
                        cache[query] = data.get('teams') or []
                        save_cache(cache)
                        return cache[query]
                    last = text[:120]
                    break
                last = f'HTTP {status}'
                if status in (403, 429, 503):
                    if DEADLINE[0] is not None and time.time() + 25 > DEADLINE[0]:
                        return None
                    time.sleep(25 + attempt * 15)  # 레이트리밋 백오프
                    continue
                time.sleep(2)
            except Exception as e:  # noqa: BLE001
                last = f'{type(e).__name__}: {e}'
                time.sleep(3 + attempt * 2)
    print(f'    api fail: {query!r} → {last}', file=sys.stderr)
    return None


def validate_team(team_id, sport, tokens, league_hint, t):
    """후보 1건이 종목·팀명·리그·배지 URL 검증을 전부 통과하는지."""
    reasons = []
    expected_sport = SPORT_MAP[sport]
    if str(t.get('strSport', '')).strip().lower() != expected_sport.lower():
        reasons.append(f"sport {t.get('strSport')!r} != {expected_sport}")
    name = str(t.get('strTeam', ''))
    low = name.lower()
    for tok in tokens:
        if not re.search(tok, low):
            reasons.append(f'name {name!r} lacks /{tok}/')
    league = str(t.get('strLeague', ''))
    if league_hint and not re.search(league_hint, league, re.I):
        reasons.append(f'league {league!r} !~ /{league_hint}/')
    badge = str(t.get('strBadge') or t.get('strTeamBadge') or '').strip()
    if not badge.startswith('https://'):
        reasons.append(f'badge not https: {badge!r}')
    return reasons, badge, name, league


def probe_badge(url):
    """배지 이미지 URL 자체가 실제 HTTP 200 이미지인지 확인."""
    try:
        status, ct, raw = http_get(url)
        if status != 200:
            return False, f'HTTP {status}'
        if not ct.lower().startswith('image/'):
            return False, f'content-type {ct!r}'
        if len(raw) < 400:
            return False, f'too small {len(raw)}b'
        return True, f'{ct} {len(raw)}b'
    except Exception as e:  # noqa: BLE001
        return False, f'{type(e).__name__}: {e}'


def main():
    deadline = time.time() + float(os.environ.get('TIME_BUDGET', '235'))
    DEADLINE[0] = deadline
    results = {}
    matched = 0
    pending = []
    for team_id, (sport, candidates, league_hint) in TEAM_CANDIDATES.items():
        if time.time() > deadline:
            pending.append(team_id)
            continue
        entry = {'sport': sport, 'status': 'unmatched', 'tried': []}
        found = None
        for query, tokens in candidates:
            teams = api_search(query)
            if teams is None:
                entry['tried'].append({'q': query, 'api': 'fail'})
                continue
            entry['tried'].append({'q': query, 'n': len(teams), 'names': [x.get('strTeam') for x in teams[:6]]})
            for t in teams:
                reasons, badge, name, league = validate_team(team_id, sport, tokens, league_hint, t)
                if reasons:
                    continue
                ok, info = probe_badge(badge)
                if not ok:
                    entry['tried'].append({'q': query, 'badge_fail': f'{name} → {info}'})
                    continue
                found = {
                    'id': team_id,
                    'sport': sport,
                    'apiTeam': name,
                    'apiLeague': league,
                    'apiTeamId': t.get('idTeam'),
                    'badge': badge,
                    'badgeInfo': info,
                    'query': query,
                }
                break
            if found:
                break
        if found:
            matched += 1
            entry.update({'status': 'matched', 'match': found})
            results[team_id] = found
            print(f"MATCH {team_id:16s} → {found['apiTeam']} ({found['apiLeague']}) {found['badge']}", flush=True)
        else:
            results[team_id] = None
            print(f"NONE  {team_id:16s} (sport {sport})", flush=True)
        time.sleep(0.2)

    # 이전 실행에서 확정된 결과(캐시)는 그대로 유지
    prev_detail = {}
    prev_logos = {}
    if os.path.exists(OUT_JSON):
        try:
            with open(OUT_JSON, encoding='utf-8') as f:
                prev = json.load(f)
            prev_detail = prev.get('detail') or {}
            prev_logos = prev.get('logos') or {}
        except Exception:  # noqa: BLE001
            pass
    for k in pending:
        if k in prev_detail:
            results[k] = prev_detail[k].get('match') if prev_detail[k].get('status') == 'matched' else None
    for k, v in prev_detail.items():
        if k not in results and k not in pending:
            results[k] = v.get('match') if v.get('status') == 'matched' else None
    detail_out = {}
    for k in TEAM_CANDIDATES:
        if k in results:
            sport = TEAM_CANDIDATES[k][0]
            m = results[k]
            detail_out[k] = {'sport': sport, 'status': 'matched' if m else 'unmatched', 'match': m} if m else {'sport': sport, 'status': 'unmatched'}
        elif k in prev_detail:
            detail_out[k] = prev_detail[k]
    logos = {k: v for k, v in prev_logos.items() if k in detail_out and detail_out[k].get('status') == 'matched'}
    for k, m in results.items():
        if m:
            logos[k] = m['badge']
    payload = {
        'generatedAt': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
        'source': 'TheSportsDB free API (searchteams) — public strBadge URL only, no re-hosting',
        'apiKeys': API_KEYS,
        'totalTeams': len(TEAM_CANDIDATES),
        'matched': len(logos),
        'pending': pending,
        'logos': logos,
        'detail': detail_out,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)
    print(f'\nMatched {len(logos)}/{len(TEAM_CANDIDATES)} · pending {len(pending)} → {OUT_JSON}')
    # JS 맵 스니펫을 data_source.js 에 넣을 수 있게 별도 출력
    print('\n--- JS TEAM_LOGOS snippet ---')
    for k, v in logos.items():
        print(f"  '{k}': '{v}',")
    return 0


if __name__ == '__main__':
    sys.exit(main())
