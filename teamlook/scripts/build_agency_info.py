#!/usr/bin/env python3
"""TEAMLOOK v3.3.2 — 에이전시 v2 무과금 객관 경기 정보 → TEAMLOOK 공개 JSON 추출.

- 원본: work/agency_engine_v2/data/snapshot.json (+ raw/betman_<MMDD>_*.json · raw/betman_<MMDD>_news.json)
  ※ agency_engine_v2 폴더는 읽기만 한다(수정 0).
  · --snapshot / 환경변수 AGENCY_SNAPSHOT 로 경로 지정 가능 · 없으면 자동 탐색
- 산출: work/teamlook_app/data/agency_info.json (+ gh-pages-repo/teamlook/data/agency_info.json 자동 미러)
  · 원자적 쓰기(임시 파일 → 교체) — 실패해도 기존 파일 보존
- 허용 필드만 **화이트리스트**로 옮긴다. 배당·핸디캡·언오버·프로토·픽·상/중/하 등급·승률 숫자·추천 문구는
  원본에서 읽지도, 싣지도 않는다 (출력 후 금지어 자동 검사).
- 외부 API 호출 0회 (이미 저장된 JSON만 읽는다).
- v3.3.2 — teamlook_sync.py(저장 직후 훅)와 에이전시 v2 auto_refresh.py(스냅샷 빌드 후 훅)가 자동 호출한다.
"""
import argparse
import difflib
import glob
import json
import math
import os
import re
import shutil
import sys
import tempfile
from datetime import date, datetime, timedelta

BASE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(BASE, '..'))
WORK = os.path.abspath(os.path.join(APP, '..'))
AGENCY = os.path.join(WORK, 'agency_engine_v2')
SNAPSHOT = os.path.join(AGENCY, 'data', 'snapshot.json')
RAW = os.path.join(AGENCY, 'raw')
OUT_APP = os.path.join(APP, 'data', 'agency_info.json')
OUT_GH = os.path.join(WORK, 'gh-pages-repo', 'teamlook', 'data', 'agency_info.json')


def resolve_snapshot(cli=''):
    """스냅샷 경로: --snapshot → AGENCY_SNAPSHOT → 작업 폴더 기준 자동 탐색."""
    cands = [cli, os.environ.get('AGENCY_SNAPSHOT', '')]
    cands += [
        os.path.join(WORK, 'agency_engine_v2', 'data', 'snapshot.json'),
        os.path.join(os.path.dirname(WORK), 'agency_engine_v2', 'data', 'snapshot.json'),
        os.path.join(APP, '..', '..', 'agency_engine_v2', 'data', 'snapshot.json'),
    ]
    for c in cands:
        if not c:
            continue
        c = os.path.abspath(c)
        if os.path.exists(c):
            return c
    return ''


def mirror_paths(primary):
    """teamlook_app/data 와 gh-pages-repo/teamlook/data 양쪽 중 서로 다른 위치의 agency_info.json."""
    app_dir = os.path.dirname(os.path.dirname(os.path.abspath(primary)))
    w1 = os.path.dirname(app_dir)
    cands = [
        os.path.join(w1, 'teamlook_app', 'data', 'agency_info.json'),
        os.path.join(w1, 'teamlook', 'data', 'agency_info.json'),
        os.path.join(w1, 'gh-pages-repo', 'teamlook', 'data', 'agency_info.json'),
        os.path.join(os.path.dirname(w1), 'teamlook_app', 'data', 'agency_info.json'),
    ]
    out = []
    for c in cands:
        c = os.path.abspath(c)
        if os.path.isdir(os.path.dirname(c)) and c != os.path.abspath(primary) and c not in out:
            out.append(c)
    return out


def atomic_write(path, text):
    d = os.path.dirname(os.path.abspath(path))
    os.makedirs(d, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.agency_info_', suffix='.json', dir=d)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as fh:
            fh.write(text)
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise

SPORT_PREFIX = {'football': 'fbl', 'basketball': 'bkb', 'volleyball': 'vbl', 'baseball': 'bsb'}
# 금지어 1 — 공개 JSON 전체(뉴스 제목 등 외부 글 포함)에 절대 들어가면 안 되는 말
FORBIDDEN = ['배당', '핸디', '언오버', '언더', '오버', '프로토', '최선픽', '추천', '가치 등급', '상 — ', '중 — ', '하 — ',
             '기댓값', '커버', '%p', 'EV ',
             '에이전시', '와이즈토토', 'wisetoto', 'API-Sports', 'api-sports', 'SportsAPI', 'sportsapipro', 'ESPN', '체크라인',
             '미수집', '외부 보완', '병합', '베팅', '배팅', '적중', '미적중']
# 금지어 2 — v3.3.6 회원용 예상(pred)에만 적용하는 더 엄한 목록 (엔진 내부·등급·픽·출처 용어)
FORBIDDEN_PRED = FORBIDDEN + ['등급', '픽', '투자', '수익', '출처', '항목', '번호', '근거', '확인']
# v3.3.6 — 정규식 금지(예상 텍스트): 출처 번호(#01~#09) · 배당 표기(@1.98) · 항목 체크(확인 10/15)
FORBIDDEN_RE = [
    (re.compile(r'#\s?\d{1,2}\b'), 'source-number'),
    (re.compile(r'@\s?\d'), 'odds-at'),
    (re.compile(r'확인\s*\d+\s*/\s*\d+'), 'check-count'),
    (re.compile(r'\d+\s*/\s*\d+'), 'item-fraction'),
]
INJURY_RE = re.compile(r'결장|부상|공백|출전|가세|합류|복귀|아웃|이탈|엔트리|MRI|선발|로테이션')

# ─────────────────────────────────────────────────────────────────────────────
# v3.3.58 — Google Play 안전 `preview` (V2 실제 분석 데이터 → TEAMLOOK 전 종목 프리뷰 탭 자동 연동)
#   · 배당·기준점·언오버·핸디·픽·등급·출처·V2·에이전시 같은 내부/베팅 용어 0건 (생성 직후 자동 검사)
#   · 총득점 확률 분포: V2 예상 총득점과 실제 총득점 라인을 50% 중심 ±15~20%로 압축한 3줄 막대 (모든 막대 ≤ 69%)
#   · 농구는 .5 단위 3줄, 배구는 세트 수 분포(합 100%), 하키는 골 누적 3줄
# ─────────────────────────────────────────────────────────────────────────────
TL_ESPN_PREFIX = {'football': 'fbl', 'basketball': 'bkb', 'hockey': 'hky'}
FORBIDDEN_PREVIEW = ['프로토', '배당', '기준점', '언오버', '오버', '언더', '핸디', '핸디캡', '픽', '적중', '베팅',
                     '배트맨', '토토', 'odds', 'over', 'under', 'handicap', 'proto', 'bet', 'pick', 'line', 'V2',
                     '에이전시', '미제공', '70% 보정', '보정',
                     # v3.3.62 — 감독/날씨 카드에 출처 문구·위키백과 문구 0건 (사용자 지시)
                     '위키백과', '위키', '구단 공식 확인']
EMOJI_RE = re.compile('[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u2B50\u2B06\u2194-\u21AA]')
MISSING_TXT = '데이터 수집중'


def _fnum(v):
    try:
        x = float(v)
        return x if x == x else None
    except (TypeError, ValueError):
        return None


def _clamp(x, lo, hi):
    return lo if x < lo else (hi if x > hi else x)


def _hup(x):
    """half-up 반올림 (파이썬 기본 banker's rounding 회피)."""
    x = float(x)
    return int(x + 0.5) if x >= 0 else -int(-x + 0.5)


def _tl_app_id(g, wkbl_sg=''):
    """V2 내부 경기 id → TEAMLOOK 앱 경기 id (espn-fbl-… · kbl-… · wkbl-047-… · kovo-… · espn-hky-…)."""
    ids = g.get('ids') or {}
    sport = g.get('sport')
    gid = str(g.get('id') or '')
    espn = ids.get('espn')
    if espn and sport in TL_ESPN_PREFIX:
        return f'espn-{TL_ESPN_PREFIX[sport]}-{espn}'
    m = re.match(r'^bkb-kbl-(.+)$', gid)
    if m:
        return f'kbl-{m.group(1)}'
    m = re.match(r'^bkb-wkbl-(\d{8})-(\d{4})$', gid)
    if m:
        return f'wkbl-{wkbl_sg or "000"}-{m.group(1)}-{m.group(2)}'
    m = re.match(r'^vbl-kovo-(\d+)$', gid)
    if m:
        return f'kovo-{m.group(1)}'
    m = re.match(r'^hky-(\d+)$', gid)
    if m:
        return f'espn-hky-{m.group(1)}'
    api = ids.get('api_sports')
    if api is not None and sport in SPORT_PREFIX:
        return f'api-{SPORT_PREFIX[sport]}-{api}'
    return None


def _wkbl_season_gu(raw_dir):
    """WKBL 공식 일정 원문(result_url)에서 시즌 코드(예: 047)를 읽는다 — 앱 id `wkbl-047-YYYYMMDD-0311` 용."""
    p = os.path.join(raw_dir, 'wkbl_official_schedule.json')
    try:
        txt = open(p, encoding='utf-8').read()
    except Exception:
        return ''
    m = re.search(r'season_gu=(\d+)', txt)
    return m.group(1) if m else ''


def _item(g, no):
    for it in ((g.get('engine') or {}).get('items') or []):
        if isinstance(it, dict) and it.get('no') == no:
            return it
    return None


def _item_val(g, no):
    """V2 체크라인 항목 값 — '확인' 상태이고 '미수신'이 아닐 때만."""
    it = _item(g, no)
    if not it or it.get('status') != '확인':
        return ''
    v = str(it.get('value') or '').strip()
    if not v or '미수신' in v or '미수집' in v:
        return ''
    return v


def _dash_form(s):
    s = str(s or '').strip()
    if not s:
        return ''
    return s if '-' in s else '-'.join(list(s))


def _total_line(g):
    """실제 총득점 라인 — proto.markets.totals 우선, 없으면 odds.total.line."""
    pm = ((g.get('proto') or {}).get('markets') or {})
    for t in (pm.get('totals') or []):
        if isinstance(t, dict) and _fnum(t.get('line')) is not None:
            return _fnum(t.get('line'))
    o = g.get('odds') or {}
    tot = o.get('total')
    if isinstance(tot, dict) and _fnum(tot.get('line')) is not None:
        return _fnum(tot.get('line'))
    return None


def _win_of(g):
    w = (g.get('engine') or {}).get('win')
    if not isinstance(w, dict):
        return None
    h, a = _fnum(w.get('home')), _fnum(w.get('away'))
    if h is None or a is None:
        return None
    out = {'home': round(h, 1), 'away': round(a, 1)}
    d = _fnum(w.get('draw'))
    if d is not None:
        out['draw'] = round(d, 1)
    return out


def _exp_of(g):
    e = (g.get('engine') or {}).get('expected') or {}
    return {'home': _fnum(e.get('home')), 'away': _fnum(e.get('away')),
            'total': _fnum(e.get('total')), 'margin': _fnum(e.get('margin'))}


def _clean_rest(g, h, a):
    v = _item_val(g, 6)
    if not v:
        return ''
    s = v.split(' / ')[0].strip()
    s = re.sub(r'^홈\s+', h + ' ', s)
    s = s.replace(' · 원정 ', f' · {a} ')
    return s


def _clean_rank7(g):
    v = _item_val(g, 7)
    if not v:
        return ''
    s = re.split(r'\s*②', v)[0]
    s = re.sub(r'^①\s*[^:]+:\s*', '', s).strip()
    s = re.sub(r'(\d+)위\s*/\s*\d+', r'\1위', s)
    return s


def _clean_h2h8(g, sport):
    v = _item_val(g, 8)
    if not v:
        return ''
    s = re.sub(r'\s*·\s*(?:오버|언더)\s*\d+(?:\s*/\s*(?:오버|언더)\s*\d+)?', '', v)
    s = re.sub(r'\s*0무', '', s)
    # v3.3.59 — 평균 총점도 소수점 대신 구간 단어로 (축구·하키 골 구간 / 농구 80점대 초·중·후)
    if sport in ('football', 'hockey'):
        s = re.sub(r'평균 총점 (\d+(?:\.\d+)?)', lambda m: f'평균 {_band_goal(m.group(1))}', s)
    elif sport == 'basketball':
        s = re.sub(r'평균 총점 (\d+(?:\.\d+)?)', lambda m: f'평균 {_band_basketball(m.group(1))}', s)
    return s.strip()


def _clean_recent5(g):
    v = _item_val(g, 9)
    i = v.find('최근 5경기')
    if i < 0:
        return ''
    s = v[i + len('최근 5경기'):].strip()
    out = []
    for p in [x.strip() for x in s.split('/')]:
        m = re.match(r'^(.*?)\s*([승무패]{2,7})$', p)
        if m:
            out.append(f"{m.group(1).strip()} {_dash_form(m.group(2))}")
        elif p:
            out.append(p)
    return ' · '.join(out)


def _standing_line(name, s):
    if not isinstance(s, dict) or s.get('rank') is None:
        return ''
    rk = int(s['rank'])
    if s.get('gf') is not None and s.get('ga') is not None:
        return f"{name} {rk}위 {s['gf']}득 {s['ga']}실"
    w, d, l = s.get('wins'), s.get('draws'), s.get('losses')
    if w is not None and l is not None:
        dd = f" {int(d)}무" if d else ''
        return f"{name} {rk}위 {int(w)}승{dd} {int(l)}패"
    return f"{name} {rk}위"


def _cumulative_pcts(tilt, under):
    """분석 기울기(±15~20%p)를 50% 중심 3줄 누적 확률로 압축 — 20~69, p1<p2<p3 보장.
    · 가운데 막대 = 50 + 기울기
    · 기울기 방향 쪽 간격 = 14 + 0.5·|기울기|, 반대쪽 = 14 - 0.875·|기울기| (최소 7)
    · 예) 축구 라인 2.5 · 예상 2.11골(기울기 +8) → 40% · 58% · 65%
    """
    t = int(_clamp(tilt, -18, 18))
    a = abs(t)
    near = _hup(14 + 0.5 * a)
    far = max(7, _hup(14 - 0.875 * a))
    p2 = 50 + t
    if under:
        p1, p3 = p2 - near, p2 + far
    else:
        p1, p3 = p2 - far, p2 + near
    p1 = int(_clamp(p1, 20, 69))
    p2 = int(_clamp(p2, 21, 68))
    p3 = int(_clamp(p3, 20, 69))
    if p3 <= p2:
        p3 = min(69, p2 + 1)
    if p2 >= p3:
        p2 = p3 - 1
    if p1 >= p2:
        p1 = max(20, p2 - 1)
    if p1 >= p2:
        p1 = p2 - 1
    return [p1, p2, p3]


def _tilt_of(sport, line, expected_total):
    scale = {'football': 20.0, 'hockey': 15.0, 'basketball': 2.5}.get(sport, 15.0)
    d = (line - expected_total) * scale
    t = _hup(d) if d >= 0 else -_hup(-d)
    t = int(_clamp(t, -18, 18))
    return t, d


# ── v3.3.62 — 실제 확률분포 CDF 기반 총득점 확률 분포 ─────────────────────────────
#   · 축구·하키(골) = V2 실제 expected.total 을 λ로 한 푸아송 누적확률(Poisson CDF)
#   · 농구(점)      = V2 실제 expected.total·라인 차이를 정규분포 CDF 로 (σ = 0.07×λ — 구 선형 2.5%/점 기울기와
#                     중심부가 일치하는 실제 득점 표준편차 수준, ±18%p 클램프·정수 tilt 찍어내기 제거)
#   · 기준선 L = 가장 가까운 .5 (정수 라인은 +.5) · 가운데 막대 확률이 50% 이상인 쪽으로 '이하'/'이상' 자동 전환
#     - '이하' 모드: L-1 이하 · L 이하 · L+1 이하, p1 < p2 < p3
#     - '이상' 모드: L-1 이상 · L 이상 · L+1 이상, p1 > p2 > p3
#   · 모든 막대 69% 상한(사용자 영구 규칙 '70% 이상 태우지 마') · 하한 20% · 방향별 엄격 단조 보장

def _poisson_cdf(k, lam):
    """푸아송 누적확률 P(X <= k) — lam = V2 실제 예상 총득점."""
    k = int(k)
    if k < 0:
        return 0.0
    try:
        lam = float(lam)
    except (TypeError, ValueError):
        return 0.0
    if lam <= 0:
        return 1.0
    term = math.exp(-lam)
    s = term
    for i in range(1, k + 1):
        term *= lam / i
        s += term
    return max(0.0, min(1.0, s))


def _normal_cdf(z):
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def _half_line(line):
    """기준선 L — 가장 가까운 .5 (정수 라인은 +0.5 · 최소 1.5)."""
    L = round(float(line) * 2) / 2.0
    if abs(L - round(L)) < 1e-9:
        L = float(round(L)) + 0.5
    if L < 1.5:
        L = 1.5
    return L


def _mono3(raw, mode, lo=20, hi=69):
    """세 막대 백분율을 상한(69) · 하한(20) · 방향별 엄격 단조로 보정.
    · 이하: p1 < p2 < p3 (오름차순) · 이상: p1 > p2 > p3 (내림차순)
    """
    a, b, c = [int(x) for x in raw]
    if mode == '이하':
        c = min(hi, c)
        b = min(hi, b, c - 1)
        a = min(hi, a, b - 1)
        a = max(lo, a)
        if a >= b:
            b = a + 1
            c = max(c, b + 1)
    else:
        a = min(hi, a)
        b = min(hi, b, a - 1)
        c = min(hi, c, b - 1)
        c = max(lo, c)
        if c >= b:
            b = c + 1
            a = max(a, b + 1)
    return [int(a), int(b), int(c)]


def _poisson_total_bars(L, lam):
    """축구·하키 — 푸아송 CDF로 '이하'/'이상' 3줄 확률. 반환: (mode, pcts)."""
    lam = float(lam)
    p_under = _poisson_cdf(math.floor(L), lam)
    if p_under >= 0.5:
        mode = '이하'
        raw = [_hup(100.0 * _poisson_cdf(math.floor(b), lam)) for b in (L - 1.0, L, L + 1.0)]
    else:
        mode = '이상'
        # 'b 이상' = X > b = X >= floor(b)+1 = 1 - P(X <= floor(b))
        raw = [_hup(100.0 * (1.0 - _poisson_cdf(math.floor(b), lam))) for b in (L - 1.0, L, L + 1.0)]
    return mode, _mono3(raw, mode)


def _normal_total_bars(L, lam):
    """농구 — 정규분포 CDF(연속성 보정 .5 기준선, σ = 0.07×λ)로 '이하'/'이상' 3줄 확률."""
    lam = float(lam)
    sigma = max(10.0, 0.07 * lam)
    p_under = _normal_cdf((L - lam) / sigma)
    if p_under >= 0.5:
        mode = '이하'
        raw = [_hup(100.0 * _normal_cdf((b - lam) / sigma)) for b in (L - 1.0, L, L + 1.0)]
    else:
        mode = '이상'
        raw = [_hup(100.0 * (1.0 - _normal_cdf((b - lam) / sigma))) for b in (L - 1.0, L, L + 1.0)]
    return mode, _mono3(raw, mode)


# v3.3.59 — 프리뷰 예상 점수는 정확한 소수점 숫자 대신 구간 단어로만 (사용자 지시: 초·중·후)
def _band_basketball(v):
    """농구 득점 구간 단어: 80점대 초/중/후 (0~3=초, 4~6=중, 7~9=후)"""
    try:
        x = float(v)
    except (TypeError, ValueError):
        return ''
    if x < 0:
        x = 0.0
    base = int(x // 10) * 10
    rem = x - base
    part = '초' if rem < 4 else ('중' if rem < 7 else '후')
    return f"{base}점대 {part}"


def _band_goal(v):
    """축구·하키 골 구간 단어 (소수점 예상 골 수 직접 표기 금지)"""
    try:
        x = float(v)
    except (TypeError, ValueError):
        return ''
    if x < 0:
        x = 0.0
    if x <= 0.6:
        return '무득점~1골'
    if x <= 1.4:
        return '1골 안팎'
    if x <= 2.4:
        return '2골 안팎'
    if x <= 3.4:
        return '3골 안팎'
    if x <= 4.4:
        return '4골 안팎'
    return f"{int(round(x))}골 안팎"


def _band_score(sport, v):
    if sport == 'basketball':
        return _band_basketball(v)
    return _band_goal(v)


def _margin_band(sport, eh, ea, dist=None):
    """v3.3.59 — 프리뷰 '점수 차 흐름' 방향(접전 vs 여유 우세). 소수점·핸디캡 용어 없이 구간만 저장.
    · 축구·하키: 1골 차 이하(접전) vs 2골 차 이상(여유 우세)
    · 농구: 5점 차 이하(접전) vs 6점 차 이상(여유 우세)
    · 배구: 5세트 접전 vs 3~4세트 우세 승리
    """
    if sport == 'volleyball':
        bars = (dist or {}).get('bars') or []
        if bars:
            best = max(bars, key=lambda b: b.get('pct') or 0)
            return 'close' if '5세트' in str(best.get('label') or '') else 'clear'
        return None
    if eh is None or ea is None:
        return None
    try:
        diff = abs(float(eh) - float(ea))
    except (TypeError, ValueError):
        return None
    if sport == 'basketball':
        return 'close' if diff <= 5.0 else 'clear'
    return 'close' if diff < 1.5 else 'clear'


def _dist_total(sport, line, expected_total):
    """축구·하키(골 누적) · 농구(.5 단위 점수 누적) 3줄 확률 분포.
    v3.3.62 — 실제 CDF: 축구·하키는 푸아송 CDF(λ=V2 expected.total), 농구는 정규분포 CDF.
    기준선 L(.5)의 실제 확률이 50% 이상인 쪽으로 라벨이 '이하'/'이상' 자동 전환된다.
    """
    L = _half_line(line)
    if sport == 'basketball':
        mode, pcts = _normal_total_bars(L, expected_total)
        unit = '점'
        expected = f"예상 {_band_basketball(expected_total)}"
        title = '총점 확률 분포'
    elif sport == 'hockey':
        # v3.3.61 — 아이스하키는 프로토 승부식 미발매라 배당 기준선이 없다 → V2 예상 총득점에서 가장 가까운 .5 기준선
        mode, pcts = _poisson_total_bars(L, expected_total)
        unit = '골'
        expected = f"예상 {_band_goal(expected_total)}"
        title = '총득점 확률 분포'
    else:
        mode, pcts = _poisson_total_bars(L, expected_total)
        unit = '골'
        expected = f"예상 {_band_goal(expected_total)}"
        title = '총득점 확률 분포'
    labels = [f"{b:.1f}{unit} {mode}" for b in (L - 1.0, L, L + 1.0)]
    return {'kind': 'total', 'title': title, 'expected': expected,
            'bars': [{'label': l, 'pct': p} for l, p in zip(labels, pcts)]}


def _kovo_set_points():
    """KOVO 공식 경기 상세(raw/kovo_official_detail_*.json)의 실제 세트 점수로
    1~4세트 세트당 합계 평균 · 5세트 합계 평균을 구한다 (실측이 없으면 안전 기본값)."""
    per4, per5 = [], []
    try:
        for p in sorted(glob.glob(os.path.join(RAW, 'kovo_official_detail_*.json'))):
            try:
                gg = (json.load(open(p, encoding='utf-8')) or {}).get('game') or {}
            except Exception:
                continue
            for i in range(1, 6):
                h, a = gg.get(f'hs{i}point'), gg.get(f'as{i}point')
                if isinstance(h, (int, float)) and isinstance(a, (int, float)) and (h + a) > 0:
                    (per5 if i == 5 else per4).append(float(h) + float(a))
    except Exception:
        pass
    return (round(sum(per4) / len(per4), 1) if per4 else 45.5,
            round(sum(per5) / len(per5), 1) if per5 else 25.0)


def _dist_total_volleyball(g, line, sets_dist=None):
    """v3.3.62 — 배구 총득점 .5 기준 3줄 확률 분포 (실제 라인 있을 때만).
    · V2에는 배구 예상 총득점(engine.expected.total)이 없다 → 값을 지어내지 않고,
      V2 실제 산출값인 세트 수 분포(3세트/4세트/5세트 종료 확률 — 승률 격차 + KOVO 최근 5경기 세트 실측)에서
      총득점 분포를 만든다: 세트당 합계·5세트 합계는 KOVO 공식 경기 상세 실측 평균.
    · 세트 수별 총점 = 3세트 3×세트당 / 4세트 4×세트당 / 5세트 4×세트당+5세트 · 세트 내 변동 σ=5.
    · 가운데 기준선의 실제 확률이 50% 이상인 쪽으로 '이하'/'이상' 자동 전환 (v3.3.62 이전의 일률 tilt 찍어내기 제거).
    """
    L = _half_line(line)
    per4, per5 = _kovo_set_points()
    w3 = w4 = w5 = 0.0
    if isinstance(sets_dist, dict) and len(sets_dist.get('bars') or []) == 3:
        w3 = float(sets_dist['bars'][0].get('pct') or 0) / 100.0
        w4 = float(sets_dist['bars'][1].get('pct') or 0) / 100.0
        w5 = float(sets_dist['bars'][2].get('pct') or 0) / 100.0
    tot = (w3 + w4 + w5) or 1.0
    w3, w4, w5 = w3 / tot, w4 / tot, w5 / tot
    centers = [(3.0 * per4, w3), (4.0 * per4, w4), (4.0 * per4 + per5, w5)]
    sig = 5.0

    def _p_under(x):
        return sum(w * _normal_cdf((x - c) / sig) for c, w in centers)

    p_under = _p_under(L)
    if p_under >= 0.5:
        mode = '이하'
        raw = [_hup(100.0 * _p_under(b)) for b in (L - 1.0, L, L + 1.0)]
    else:
        mode = '이상'
        raw = [_hup(100.0 * (1.0 - _p_under(b))) for b in (L - 1.0, L, L + 1.0)]
    pcts = _mono3(raw, mode)
    labels = [f"{b:.1f}점 {mode}" for b in (L - 1.0, L, L + 1.0)]
    return {'kind': 'total', 'title': '총득점 확률 분포', 'expected': f"기준 {L:.1f}점",
            'bars': [{'label': l, 'pct': p} for l, p in zip(labels, pcts)]}


def _dist_sets(g, win):
    """배구 — V2 승률 격차(접전도)와 최근 세트 득실 성향으로 3세트/4세트/5세트 분포(합 100%)."""
    wh, wa = _fnum(win.get('home')), _fnum(win.get('away'))
    if wh is None or wa is None:
        return None
    c = _clamp(1.0 - abs(wh - wa) / 100.0, 0.0, 1.0)
    p5 = 10 + 22 * c
    p3 = 44 - 22 * c
    an = g.get('analysis') or {}
    base = an.get('base') or {}
    hb = base.get('home') or {}
    ab = base.get('away') or {}
    try:
        sf = (float(hb.get('sets_for')) + float(hb.get('sets_against'))
              + float(ab.get('sets_for')) + float(ab.get('sets_against'))) / 2.0
        p5 += (sf - 4.0) * 10
        p3 -= (sf - 4.0) * 4
    except (TypeError, ValueError):
        pass
    p5 = int(_clamp(_hup(p5), 8, 30))
    p3 = int(_clamp(_hup(p3), 20, 45))
    p4 = 100 - p3 - p5
    if p4 > 69:
        p5 = max(8, p5 - (p4 - 69))
        p4 = 100 - p3 - p5
    if p4 < 8:
        p3 = max(20, p3 - (8 - p4))
        p4 = 100 - p3 - p5
    expected = (3 * p3 + 4 * p4 + 5 * p5) / 100.0
    n = int(_hup(expected))
    return {'kind': 'sets', 'title': '예상 세트 수 분포', 'expected': f'예상 {n}세트',
            'bars': [{'label': '3세트 종료', 'pct': p3}, {'label': '4세트 종료', 'pct': p4},
                     {'label': '5세트 접전', 'pct': p5}]}


def _hockey_base_line(expected_total):
    """v3.3.61 — 아이스하키 기준선: V2 예상 총득점에 가장 가까운 .5 라인(정수에 닿으면 예상보다 큰 쪽 .5).
    예) 6.26 → 6.5 · 6.35 → 6.5 · 6.89 → 6.5 · 6.0 → 6.5 · 5.4 → 5.5
    """
    if expected_total is None:
        return None
    e = float(expected_total)
    L = round(e * 2) / 2.0
    if abs(L - round(L)) < 1e-9:
        L = float(round(L)) + 0.5 if e >= L else float(round(L)) - 0.5
    return L


def _hockey_total_sentence(et, base):
    """아이스하키 한 줄 — 소수점 예상 골 대신 구간 단어만 (기준선 .5 는 분포 막대와 같은 값)."""
    if et is None or base is None:
        return ''
    band = _band_goal(et)
    d = round(base - et, 1)
    if d >= 0.25:
        return f"예상 총득점은 {band}으로, {base:.1f}골 기준보다 적어 저득점 흐름으로 봅니다."
    if d <= -0.25:
        return f"예상 총득점은 {band}으로, {base:.1f}골 기준보다 많아 다득점 흐름으로 봅니다."
    return f"예상 총득점은 {band}으로, {base:.1f}골 기준과 비슷한 흐름입니다."


def _total_sentence(exp, line, unit='골', sport='football'):
    """예상 총득점이 실제 라인보다 높/낮은지 — 한 줄 (금지어 0 · v3.3.59 소수점 숫자 대신 구간 단어).
    v3.3.62 — 같은 구간 단어가 두 번 반복되던 '제시된 기준(4골 안팎)과 비슷한 흐름' 문구 제거.
    """
    et = exp.get('total')
    if et is None or line is None:
        return ''
    band = _band_score(sport, et)
    d = round(line - et, 1)
    if d >= 0.25:
        return f"예상 총득점은 {band}으로, 저득점 흐름으로 봅니다."
    if d <= -0.25:
        return f"예상 총득점은 {band}으로, 다득점 흐름으로 봅니다."
    return f"예상 총득점은 {band}으로, 평균적인 득점 흐름으로 봅니다."


def _safe_preview_check(prev):
    txt = json.dumps(prev, ensure_ascii=False)
    low = txt.lower()
    bad = [w for w in FORBIDDEN_PREVIEW if w.lower() in low]
    if bad or EMOJI_RE.search(txt):
        raise ValueError(f'preview forbidden: {bad[:6]} emoji={bool(EMOJI_RE.search(txt))}')


def _team_name(g, side):
    t = g.get(side) or {}
    return str(t.get('name') or t.get('short') or '').strip()


def _football_facts(g, entry, h, a):
    facts = []
    st = entry.get('standings') or {}
    v = ' · '.join(x for x in (_standing_line(h, st.get('home')), _standing_line(a, st.get('away'))) if x)
    facts.append({'k': '현재 순위', 'v': v or _clean_rank7(g) or MISSING_TXT})
    fm = entry.get('form') or {}
    fh = ((fm.get('home') or {}).get('form') or '')
    fa = ((fm.get('away') or {}).get('form') or '')
    if fh and fa:
        v = f"{h} {_dash_form(fh)} · {a} {_dash_form(fa)}"
    else:
        v = _clean_recent5(g) or MISSING_TXT
    facts.append({'k': '최근 5경기', 'v': v})
    h2h = entry.get('h2h') or {}
    if int(h2h.get('n') or 0) > 0:
        v = (f"최근 {int(h2h['n'])}경기 {h} {int(h2h.get('homeW') or 0)}승 "
             f"{int(h2h.get('draw') or 0)}무 {int(h2h.get('awayW') or 0)}패")
        if h2h.get('avgTotal') is not None:
            v += f", 평균 {_band_goal(h2h['avgTotal'])}"
    else:
        v = _clean_h2h8(g, 'football') or MISSING_TXT
    facts.append({'k': '맞대결 흐름', 'v': v})
    lu = entry.get('lineups') or {}
    fh2 = ((lu.get('home') or {}).get('formation') or '')
    fa2 = ((lu.get('away') or {}).get('formation') or '')
    if fh2 or fa2:
        v = f"{h} {fh2 or '미정'} · {a} {fa2 or '미정'}, 확정 라인업 확인 전"
    else:
        v = MISSING_TXT
    facts.append({'k': '예상 포메이션', 'v': v})
    rest = entry.get('rest') or {}
    hd = (rest.get('home') or {}).get('restDays')
    ad = (rest.get('away') or {}).get('restDays')
    if hd is not None and ad is not None:
        b2b = (rest.get('home') or {}).get('b2b') or (rest.get('away') or {}).get('b2b')
        v = f"{h} {hd}일 · {a} {ad}일, {'백투백 있음' if b2b else '백투백 없음'}"
    else:
        v = _clean_rest(g, h, a) or MISSING_TXT
    facts.append({'k': '휴식일', 'v': v})
    return facts


def _generic_facts(g, h, a, sport):
    """농구·배구·하키 — V2 체크라인(일정·최근 5경기·순위·최근 흐름) 그대로."""
    return [
        {'k': '일정·휴식', 'v': _clean_rest(g, h, a) or MISSING_TXT},
        {'k': '최근 5경기', 'v': _clean_recent5(g) or MISSING_TXT},
        {'k': '현재 순위', 'v': _clean_rank7(g) or MISSING_TXT},
        {'k': '최근 흐름', 'v': _clean_h2h8(g, sport) or MISSING_TXT},
    ]


def _bkb_facts(g, h, a, exp):
    facts = _generic_facts(g, h, a, 'basketball')
    an = g.get('analysis') or {}
    base = an.get('base') or {}
    hb = base.get('home') or {}
    ab = base.get('away') or {}
    if hb.get('pf') is not None and ab.get('pf') is not None:
        v = (f"{h} 평균 {_band_basketball(hb['pf'])} 득점 · {_band_basketball(hb['pa'])} 실점 / "
             f"{a} 평균 {_band_basketball(ab['pf'])} 득점 · {_band_basketball(ab['pa'])} 실점")
        facts.append({'k': '평균 득실', 'v': v})
    elif exp.get('total') is not None and exp.get('home') is not None and exp.get('away') is not None:
        facts.append({'k': '예상 점수', 'v': f"{h} {_band_basketball(exp['home'])} · {a} {_band_basketball(exp['away'])}, 총 {_band_basketball(exp['total'])}"})
    elif exp.get('total') is not None:
        facts.append({'k': '예상 점수', 'v': f"총 {_band_basketball(exp['total'])}"})
    else:
        facts.append({'k': '예상 점수', 'v': MISSING_TXT})
    return facts


def _vbl_facts(g, h, a):
    facts = _generic_facts(g, h, a, 'volleyball')
    an = g.get('analysis') or {}
    base = an.get('base') or {}
    hb = base.get('home') or {}
    ab = base.get('away') or {}
    try:
        # v3.3.59 — 세트 득실 평균은 소수점 없이 정수로만 표기(점/골 외 숫자도 소수점 금지 규칙 통일)
        v = (f"최근 5경기 세트 득실 {h} {round(float(hb['sets_for']))}–{round(float(hb['sets_against']))} · "
             f"{a} {round(float(ab['sets_for']))}–{round(float(ab['sets_against']))}")
    except (TypeError, ValueError, KeyError):
        v = MISSING_TXT
    facts.append({'k': '세트 성향', 'v': v})
    return facts


def _hockey_facts(g, h, a, exp):
    facts = _generic_facts(g, h, a, 'hockey')
    if exp.get('total') is not None:
        facts.append({'k': '예상 합계', 'v': f"총 {_band_goal(exp['total'])}"})
    else:
        facts.append({'k': '예상 합계', 'v': MISSING_TXT})
    return facts


# v3.3.62 — 해외 감독 영문명 → 한글 표기 통일 (사용자 지시 9명)
COACH_KO = {
    'Fabio Pisacane': '파비오 피사카네',
    'Beñat San José': '베냐트 산 호세',
    'Paolo Vanoli': '파올로 바놀리',
    'Davide Nicola': '다비데 니콜라',
    'Keith Andrews': '키스 앤드루스',
    'Thomas Frank': '토마스 프랑크',
    'Giovanni Savarese': '조반니 사바레세',
    'Adam Griffiths': '애덤 그리피스',
    'Matthias Jaissle': '마티아스 야이슬레',
}


def _coach_ko(name):
    s = str(name or '').strip()
    return COACH_KO.get(s, s)


def _coach_body(side_form, side_lineup):
    """v3.3.62 — 감독 카드 본문: 출처 문구·추측 성향 대신 V2 실제 수치만.
    예) '포메이션 3-5-2 · 경기당 0.2득 1.4실 · 최근 5경기 1무 4패'
    """
    fm = side_form if isinstance(side_form, dict) else {}
    lu = side_lineup if isinstance(side_lineup, dict) else {}
    parts = []
    form_s = str(lu.get('formation') or '').strip()
    if form_s:
        parts.append(f"포메이션 {form_s}")
    try:
        if fm.get('avgFor') is not None and fm.get('avgAgainst') is not None:
            parts.append(f"경기당 {float(fm['avgFor']):.1f}득 {float(fm['avgAgainst']):.1f}실")
    except (TypeError, ValueError):
        pass
    n = int(fm.get('n') or 0)
    if n > 0:
        rec = []
        for key, word in (('w', '승'), ('d', '무'), ('l', '패')):
            v = int(fm.get(key) or 0)
            if v:
                rec.append(f"{v}{word}")
        if rec:
            parts.append(f"최근 {n}경기 " + ' '.join(rec))
    return ' · '.join(parts)


def _weather_body(imp):
    """v3.3.62 — '약한 소나기 15.9°C — 비 가능성 5% — 젖은 잔디로…' 같은 대시(—) 나열을
    자연스러운 문장으로 정리. 실제 Open-Meteo 수치(기온·강수 확률·바람 등)는 그대로 보존한다.
    """
    s = str(imp or '').strip()
    if not s:
        return ''
    parts = [p.strip() for p in re.split(r'\s*—\s*', s) if p.strip()]
    if not parts:
        return ''
    head = parts[0]
    prob = ''
    rest = parts[1:]
    if rest and ('가능성' in rest[0]):
        prob = rest[0]
        rest = rest[1:]
    reasons = ' '.join(rest).strip()
    m = re.match(r'^(.*?)\s*(\d+(?:\.\d+)?)\s*°C$', head)
    cond = f"{m.group(1).strip()} {m.group(2)}°C" if m else head
    if prob:
        mm = re.match(r'^(?:비\s*)?가능성\s*(\d+)%$', prob)
        p_txt = f"강수 확률은 {mm.group(1)}%" if mm else prob
        first = f"{cond}이고 {p_txt}입니다."
    else:
        first = f"{cond}입니다."
    if not reasons:
        return first
    clauses = re.findall(r'.+?(?:있어요|조건이에요)', reasons) or [reasons]
    out = []
    for i, c in enumerate(clauses):
        c = c.strip()
        if i < len(clauses) - 1 and c.endswith('있어요'):
            c = c[:-3] + '있고'
        out.append(c)
    second = ', '.join(out).rstrip('.')
    if not second.endswith('.'):
        second += '.'
    return f"{first} {second}"


def build_preview(g, entry, ctx):
    """V2 실제 분석 데이터만으로 TEAMLOOK `프리뷰` 탭 데이터(preview)를 만든다.

    V2 예상 승률·예상 총득점 같은 실제 분석 값이 하나도 없으면 None(프리뷰 미생성).
    """
    sport = g.get('sport')
    if sport not in ('football', 'basketball', 'volleyball', 'hockey'):
        return None
    win = _win_of(g)
    exp = _exp_of(g)
    if win is None and exp.get('total') is None:
        return None
    h = _short(g, 'home')
    a = _short(g, 'away')
    line = _total_line(g)
    pred = entry.get('pred') or build_pred(g, entry) or {}
    score = pred.get('score') or {}
    story = str(pred.get('summary') or '').strip()
    summary = ''
    points = []
    facts = []
    weather = None
    coaches = []
    flow = ''
    dist = None
    sets_dist = None
    eh, ea, et = exp.get('home'), exp.get('away'), exp.get('total')

    if sport == 'football':
        facts = _football_facts(g, entry, h, a)
        # v3.3.58 — V2 예상 점수의 음수 잔차(예: -0.2)는 화면에 음수 골로 보여 주지 않는다 (0.0 으로 표시)
        ehd = None if eh is None else max(0.0, eh)
        ead = None if ea is None else max(0.0, ea)
        if win is not None:
            wtxt = f"{h} {win['home']}% · 무승부 {win.get('draw', 0)}% · {a} {win['away']}%"
            sh = ehd if ehd is not None else score.get('home')
            sa = ead if ead is not None else score.get('away')
            stt = score.get('total') if score.get('total') is not None else et
            stxt = f"{h} {_band_goal(sh)} · {a} {_band_goal(sa)}" if (sh is not None and sa is not None) else ''
            extra = (f"예상 승률은 {wtxt}"
                     + (f", 예상 점수는 {stxt}" if stxt else '')
                     + (f"(총 {_band_goal(stt)})" if stt is not None else '') + "입니다.")
            st0 = story.rstrip(' .')
            summary = (st0 + '. ' + extra).strip() if st0 else extra.strip()
            gap = abs(win['home'] - win['away'])
            fav = h if win['home'] >= win['away'] else a
            lead = f"{fav} 우세" if gap >= 8 else '박빙 승부'
            temp = ''
            if et is not None and line is not None:
                d = round(line - et, 1)
                temp = '저득점 흐름' if d >= 0.25 else ('다득점 흐름' if d <= -0.25 else '평균 흐름')
            flow = ' · '.join(x for x in (lead, temp) if x)
            if ehd is not None and ead is not None and stt is not None:
                points.append(f"예상 승률은 {h} {win['home']}% · 무승부 {win.get('draw', 0)}% · {a} {win['away']}%이고, "
                              f"예상 점수는 {h} {_band_goal(ehd)} · {a} {_band_goal(ead)}(총 {_band_goal(stt)})입니다.")
            else:
                points.append(f"예상 승률은 {wtxt}입니다.")
        ts = _total_sentence(exp, line, '골', 'football')
        if ts:
            points.append(ts)
        wf = (ctx.get('weather') or {}).get(str(g.get('id')))
        hm = entry.get('form') or {}
        hf = _dash_form((hm.get('home') or {}).get('form') or '')
        af = _dash_form((hm.get('away') or {}).get('form') or '')
        if isinstance(wf, dict):
            if wf.get('weather'):
                weather = {'forecast': str(wf.get('weather') or '').strip(),
                           'body': _weather_body(wf.get('weather_impact'))}
            # v3.3.62 — 출처 문구·추측 성향 제거 · 영문 감독명 한글화 · V2 실측 수치(포메이션·경기당 득실·최근 전적)만
            hc = _coach_ko(wf.get('home_coach'))
            ac = _coach_ko(wf.get('away_coach'))
            fm_sides = entry.get('form') or {}
            lu_sides = entry.get('lineups') or {}
            if hc:
                body = _coach_body(fm_sides.get('home'), lu_sides.get('home')) or (f"최근 5경기 {hf}" if hf else '')
                coaches.append({'name': f"{_team_name(g, 'home')} · {hc}", 'body': body or MISSING_TXT})
            if ac:
                body = _coach_body(fm_sides.get('away'), lu_sides.get('away')) or (f"최근 5경기 {af}" if af else '')
                coaches.append({'name': f"{_team_name(g, 'away')} · {ac}", 'body': body or MISSING_TXT})
        rest = _clean_rest(g, h, a)
        if rest or (hf and af):
            pts = []
            if rest:
                pts.append(f"{rest}.")
            if hf and af:
                pts.append(f"최근 5경기 흐름은 {h} {hf} · {a} {af}입니다.")
            points.append(' '.join(pts))
        if line is not None and et is not None:
            dist = _dist_total('football', line, et)
    elif sport == 'basketball':
        facts = _bkb_facts(g, h, a, exp)
        if win is not None:
            gap = abs(win['home'] - win['away'])
            fav = h if win['home'] >= win['away'] else a
            if gap < 4:
                lead = '양 팀 전력이 팽팽한 접전'
            else:
                lead = f"{fav} 쪽으로 {'크게 ' if gap >= 20 else ('살짝 ' if gap < 8 else '')}기울어요"
            sc = (f", 예상 점수는 {h} {_band_basketball(eh)} · {a} {_band_basketball(ea)}, 총 {_band_basketball(et)}"
                  if (eh is not None and ea is not None and et is not None) else '')
            summary = f"{lead}. 예상 승률은 {h} {win['home']}% · {a} {win['away']}%{sc}입니다."
            flow = (f"{fav} 우세 · 총 {_band_basketball(et)}" if (gap >= 4 and et is not None)
                    else lead + (f" · 총 {_band_basketball(et)}" if et is not None else ''))
            if eh is not None and ea is not None and et is not None:
                points.append(f"예상 승률은 {h} {win['home']}% · {a} {win['away']}%이고, "
                              f"예상 점수는 {h} {_band_basketball(eh)} · {a} {_band_basketball(ea)}(총 {_band_basketball(et)})입니다.")
            else:
                points.append(f"예상 승률은 {h} {win['home']}% · {a} {win['away']}%입니다.")
        ts = _total_sentence(exp, line, '점', 'basketball')
        if ts:
            points.append(ts)
        rest = _clean_rest(g, h, a)
        r5 = _clean_recent5(g)
        if rest or r5:
            pts = []
            if rest:
                pts.append(f"{rest}.")
            if r5:
                pts.append(f"최근 5경기 흐름은 {r5}입니다.")
            points.append(' '.join(pts))
        if line is not None and et is not None:
            dist = _dist_total('basketball', line, et)
    elif sport == 'volleyball':
        facts = _vbl_facts(g, h, a)
        if win is not None:
            sets_dist = _dist_sets(g, win)
            dist = sets_dist
            n = None
            if sets_dist:
                n = int(_hup((3 * sets_dist['bars'][0]['pct'] + 4 * sets_dist['bars'][1]['pct']
                              + 5 * sets_dist['bars'][2]['pct']) / 100.0))
            gap = abs(win['home'] - win['away'])
            fav = h if win['home'] >= win['away'] else a
            if gap < 4:
                lead = '양 팀 전력이 팽팽한 접전'
            else:
                lead = f"{fav} 쪽으로 {'크게 ' if gap >= 20 else ('살짝 ' if gap < 8 else '')}기울어요"
            ntxt = f", 예상 세트 수는 {n}세트" if n else ''
            summary = f"{lead}. 예상 승률은 {h} {win['home']}% · {a} {win['away']}%{ntxt}입니다."
            flow = (f"{fav} 우세 · 예상 {n}세트" if (gap >= 4 and n)
                    else lead + (f" · 예상 {n}세트" if n else ''))
            points.append(f"예상 승률은 {h} {win['home']}% · {a} {win['away']}%입니다."
                          + (f" 예상 세트 수는 {n}세트입니다." if n else ''))
            if sets_dist:
                points.append(f"세트 수 분포는 3세트 종료 {sets_dist['bars'][0]['pct']}% · 4세트 종료 {sets_dist['bars'][1]['pct']}% · "
                              f"5세트 접전 {sets_dist['bars'][2]['pct']}%로 봅니다.")
            an = g.get('analysis') or {}
            base = an.get('base') or {}
            hb = base.get('home') or {}
            ab = base.get('away') or {}
            try:
                points.append(f"최근 5경기 세트 득실은 {h} {round(float(hb['sets_for']))}–{round(float(hb['sets_against']))}, "
                              f"{a} {round(float(ab['sets_for']))}–{round(float(ab['sets_against']))}입니다.")
            except (TypeError, ValueError, KeyError):
                pass
        rest = _clean_rest(g, h, a)
        r5 = _clean_recent5(g)
        if rest or r5:
            pts = []
            if rest:
                pts.append(f"{rest}.")
            if r5:
                pts.append(f"최근 5경기 흐름은 {r5}입니다.")
            points.append(' '.join(pts))
        # v3.3.59 — 실제 총득점 .5 라인이 있으면 총득점 확률 분포(3줄)로, 없으면 기존 세트 분포를 유지한다
        vline = _total_line(g)
        if vline is not None:
            dist = _dist_total_volleyball(g, vline, sets_dist)
            try:
                points.append(f"총득점 기준은 {float(vline):.1f}점 선으로 봤습니다.")
            except (TypeError, ValueError):
                pass
    else:  # hockey
        facts = _hockey_facts(g, h, a, exp)
        # v3.3.61 — 아이스하키는 배당 기준선이 없어 V2 예상 총득점에서 .5 기준선을 잡는다 (분포 막대와 같은 값)
        if line is None and et is not None:
            line = _hockey_base_line(et)
        if win is not None:
            gap = abs(win['home'] - win['away'])
            fav = h if win['home'] >= win['away'] else a
            lead = f"{fav} 우세" if gap >= 8 else '박빙 승부'
            temp = ''
            if et is not None and line is not None:
                d = round(line - et, 1)
                temp = '저득점 흐름' if d >= 0.25 else ('다득점 흐름' if d <= -0.25 else '평균 흐름')
            flow = ' · '.join(x for x in (lead, temp) if x)
            sc = (f", 예상 점수는 {h} {_band_goal(eh)} · {a} {_band_goal(ea)}, 총 {_band_goal(et)}"
                  if (eh is not None and ea is not None and et is not None) else '')
            summary = f"{lead}. 예상 승률은 {h} {win['home']}% · {a} {win['away']}%{sc}입니다."
            points.append(f"예상 승률은 {h} {win['home']}% · {a} {win['away']}%입니다."
                          + (f" 예상 합계는 총 {_band_goal(et)}입니다." if et is not None else ''))
        ts = _hockey_total_sentence(et, line) if line is not None else ''
        if ts:
            points.append(ts)
        rest = _clean_rest(g, h, a)
        r5 = _clean_recent5(g)
        if rest or r5:
            pts = []
            if rest:
                pts.append(f"{rest}.")
            if r5:
                pts.append(f"최근 5경기 흐름은 {r5}입니다.")
            points.append(' '.join(pts))
        if line is not None and et is not None:
            dist = _dist_total('hockey', line, et)

    if not points and not facts:
        return None
    inj = entry.get('injuriesNews') or []
    absence = ' · '.join(str(n.get('title') or '').strip() for n in inj[:2] if str(n.get('title') or '').strip())
    prev = {
        'sport': sport,
        'summary': summary,
        'facts': facts,
        'points': [p for p in points if p],
        'flow': flow,
        'winProb': win,
        'absence': absence or '공식 부상자 데이터 수집중',
        'note': '확정 라인업·부상자 명단은 경기 시작 전 공식 확인 시 자동 반영됩니다.',
    }
    if dist:
        prev['dist'] = dist
    mb = _margin_band(sport, eh, ea, (sets_dist if sport == 'volleyball' and win is not None else dist))
    if mb:
        prev['marginBand'] = mb
    if weather:
        prev['weather'] = weather
    if coaches:
        prev['coaches'] = coaches
    _safe_preview_check(prev)
    return prev


# ─────────────────────────────────────────────────────────────────────────────
# v3.3.63 — 홈 카드·프리뷰 `참고 배당`(oddsRef): 국내 프로토 공시 + 해외 평균 + 직전 대비 변동 방향
#   · 원본: snapshot.json 의 proto.markets(국내 0원 공시) · engine.odds.overseas(해외 평균 0원) — 창작 0
#   · 직전 비교 저장소: data/odds_prev.json — 값과 마지막 변동 방향(up/down)을 유지한다
#   · 첫 실행(저장소에 기록 없는 경기)은 V2 snapshot 백업 · raw/wt_proto_round_*.parsed.json
#     의 실제 이전 수치와 비교해, 실제로 달랐던 가장 최근 값 대비 방향을 잡는다(가짜 화살표 0)
#   · 변동 폭 0.01 이상일 때만 방향 갱신 · 변동 없으면 저장된 마지막 방향 유지 · 첫 수집이면 null
#   · 구매 링크·베팅 유도 없음 (숫자와 기준선·방향만)
# ─────────────────────────────────────────────────────────────────────────────
ODDS_PREV_PATH = os.path.join(APP, 'data', 'odds_prev.json')
ODDS_PREV_SCHEMA = 'teamlook-odds-prev-v1'
ODDS_CHANGE_MIN = 0.01 - 1e-9
ODDS_BACKUP_WINDOW_HOURS = 48


def _o2(v):
    """배당 숫자 → 소수 둘째 자리(1.01~999.99) · 없거나 범위 밖이면 None."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if f != f or f <= 1.0 or f >= 1000.0:
        return None
    return round(f, 2)


def _oline(v):
    """기준선 숫자 → 소수 한 자리(.0/.5) · 없으면 None."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if f != f:
        return None
    return round(f, 1)


def load_odds_prev(path=None):
    """직전 배당 저장소(data/odds_prev.json) 읽기 · 없거나 손상이면 빈 저장소."""
    p = path or ODDS_PREV_PATH
    try:
        d = json.load(open(p, encoding='utf-8'))
        if isinstance(d, dict) and d.get('schema') == ODDS_PREV_SCHEMA and isinstance(d.get('games'), dict):
            return d
    except Exception:
        pass
    return {'schema': ODDS_PREV_SCHEMA, 'updated_at': '', 'games': {}}


def _raw_proto_history(raw_dir):
    """raw/wt_proto_round_*.parsed.json(읽기 전용) → seq 별 (fetched_at, type, row) 이력."""
    hist = {}
    for p in sorted(glob.glob(os.path.join(raw_dir, 'wt_proto_round_*.parsed.json'))):
        try:
            d = json.load(open(p, encoding='utf-8'))
        except Exception:
            continue
        ft = str(d.get('fetched_at') or '')
        for g in d.get('games') or []:
            mk = g.get('markets') or {}
            rows = []
            if isinstance(mk.get('main'), dict):
                rows.append(('main', mk['main']))
            for h in (mk.get('handicaps') or []):
                if isinstance(h, dict):
                    rows.append(('handicap', h))
            for t in (mk.get('totals') or []):
                if isinstance(t, dict):
                    rows.append(('total', t))
            for typ, r in rows:
                seq = r.get('seq')
                if seq is None:
                    continue
                hist.setdefault(str(seq), []).append({'at': ft, 'type': typ, 'row': r})
    for seq in hist:
        hist[seq].sort(key=lambda x: x['at'])
    return hist


def _odds_leaves_snapshot(g):
    """스냅샷 게임 1건의 배당 잎 값 — 백업 이력 비교용. {(market, side, key): value | (line, value)}"""
    out = {}
    pm = ((g.get('proto') or {}).get('markets') or {}) if isinstance(g.get('proto'), dict) else {}
    if not isinstance(pm, dict):
        pm = {}
    m = pm.get('main') if isinstance(pm.get('main'), dict) else {}
    for k, kk in (('home', 'win'), ('draw', 'draw'), ('away', 'lose')):
        v = _o2(m.get(kk))
        if v is not None:
            out[('main', 'domestic', k)] = v
    hs = pm.get('handicaps') if isinstance(pm.get('handicaps'), list) else []
    if hs and isinstance(hs[0], dict):
        line = _oline(hs[0].get('line'))
        for k in ('home', 'draw', 'away'):
            v = _o2(hs[0].get(k))
            if v is not None:
                out[('handicap', 'domestic', k)] = (line, v)
    ts = pm.get('totals') if isinstance(pm.get('totals'), list) else []
    if ts and isinstance(ts[0], dict):
        line = _oline(ts[0].get('line'))
        for k in ('under', 'over'):
            v = _o2(ts[0].get(k))
            if v is not None:
                out[('total', 'domestic', k)] = (line, v)
    eo = ((g.get('engine') or {}).get('odds') or {}) if isinstance(g.get('engine'), dict) else {}
    ovs = eo.get('overseas') if isinstance(eo.get('overseas'), dict) else {}
    og = ovs.get('general') if isinstance(ovs.get('general'), dict) else {}
    for k in ('home', 'draw', 'away'):
        v = _o2(og.get(k))
        if v is not None:
            out[('main', 'overseas', k)] = v
    oh = ovs.get('handicap') if isinstance(ovs.get('handicap'), dict) else {}
    if oh:
        line = _oline(oh.get('line'))
        for k in ('home', 'draw', 'away'):
            v = _o2(oh.get(k))
            if v is not None:
                out[('handicap', 'overseas', k)] = (line, v)
    ot = ovs.get('total') if isinstance(ovs.get('total'), dict) else {}
    if ot:
        line = _oline(ot.get('line'))
        for k in ('under', 'over'):
            v = _o2(ot.get(k))
            if v is not None:
                out[('total', 'overseas', k)] = (line, v)
    return out


def _snapshot_backup_history(snap_path, snap):
    """같은 폴더의 이전 snapshot 백업(v*_pre 등)에서 게임별 배당 잎 이력(오래된 순)을 모은다(읽기 전용)."""
    cur_gen = str(snap.get('generated_at') or '')
    cur_dt = None
    try:
        cur_dt = datetime.fromisoformat(cur_gen)
    except Exception:
        cur_dt = None
    files = []
    for p in glob.glob(os.path.join(os.path.dirname(os.path.abspath(snap_path)), 'snapshot*.json')):
        if os.path.abspath(p) == os.path.abspath(snap_path) or os.path.basename(p) == 'snapshot.json':
            continue
        try:
            d = json.load(open(p, encoding='utf-8'))
        except Exception:
            continue
        ga = str(d.get('generated_at') or '')
        if not ga or (cur_gen and ga >= cur_gen):
            continue
        if cur_dt is not None:
            try:
                if abs((cur_dt - datetime.fromisoformat(ga)).total_seconds()) > ODDS_BACKUP_WINDOW_HOURS * 3600:
                    continue
            except Exception:
                pass
        files.append((ga, d))
    files.sort(key=lambda x: x[0])
    hist = {}
    for ga, d in files:
        for g in d.get('games') or []:
            gid = str(g.get('id') or '')
            if not gid:
                continue
            for lk, v in _odds_leaves_snapshot(g).items():
                if isinstance(v, tuple):
                    line, val = v
                else:
                    line, val = None, v
                hist.setdefault((gid, lk[0], lk[1], lk[2]), []).append((ga, line, val))
    return hist


def _odds_leaf(cur, prev_rec, hist_vals, line=None):
    """잎 값 1개의 (저장 레코드, delta) — delta 는 'up'|'down'|None.

    hist_vals: 시간순 (시각, 기준선 | None, 값) 목록 — 가장 최근에 '달랐던' 값을 찾는다.
    """
    if cur is None:
        return (prev_rec if isinstance(prev_rec, dict) else None), None
    if isinstance(prev_rec, dict) and isinstance(prev_rec.get('v'), (int, float)):
        pv = _o2(prev_rec.get('v'))
        if pv is not None and abs(cur - pv) >= ODDS_CHANGE_MIN:
            d = 'up' if cur > pv else 'down'
        else:
            d = prev_rec.get('d') if prev_rec.get('d') in ('up', 'down') else None
        return {'v': cur, 'd': d}, d
    # 저장소에 기록이 없는 첫 수집 → 실제 이전 값 이력 중 '가장 최근에 달랐던 값'과 비교
    d = None
    if hist_vals:
        for hv in reversed(hist_vals):
            if not isinstance(hv, (tuple, list)) or len(hv) < 3:
                continue
            _t, hl, v = hv[0], hv[1], hv[2]
            if line is not None:
                if hl is None or abs(float(hl) - float(line)) > 1e-9:
                    continue
            vv = _o2(v)
            if vv is not None and abs(cur - vv) >= ODDS_CHANGE_MIN:
                d = 'up' if cur > vv else 'down'
                break
    return {'v': cur, 'd': d}, d


def _odds_market_side(keys, cur_map, prev_side, hist_map, line=None):
    out = {}
    delta = {}
    store = {}
    for k in keys:
        cur = _o2(cur_map.get(k)) if isinstance(cur_map, dict) else None
        prec = prev_side.get(k) if isinstance(prev_side, dict) else None
        rec, d = _odds_leaf(cur, prec, hist_map.get(k) if isinstance(hist_map, dict) else None, line=line)
        out[k] = cur
        delta[k] = d
        if isinstance(rec, dict):
            store[k] = rec
    return out, delta, store


def build_odds_ref(g, tl_id, ctx):
    """게임 1건의 oddsRef(국내·해외 참고 배당 + 변동 방향)와 저장소 기록을 만든다. 없으면 (None, None)."""
    ctx = ctx or {}
    pm = ((g.get('proto') or {}).get('markets') or {}) if isinstance(g.get('proto'), dict) else {}
    if not isinstance(pm, dict):
        pm = {}
    eo = ((g.get('engine') or {}).get('odds') or {}) if isinstance(g.get('engine'), dict) else {}
    dom = eo.get('domestic') if isinstance(eo.get('domestic'), dict) else {}
    ovs = eo.get('overseas') if isinstance(eo.get('overseas'), dict) else {}
    check_at = str((g.get('proto') or {}).get('checked_at') or '') if isinstance(g.get('proto'), dict) else ''
    sport = g.get('sport')
    is3 = sport == 'football'
    keys = ('home', 'draw', 'away') if is3 else ('home', 'away')
    raw_hist = ctx.get('proto_hist') or {}
    snap_hist = ctx.get('snap_hist') or {}
    gid = str(g.get('id') or '')
    prev_games = ((ctx.get('odds_prev') or {}).get('games') or {}) if isinstance(ctx.get('odds_prev'), dict) else {}
    prev_game = prev_games.get(tl_id) if isinstance(prev_games.get(tl_id), dict) else {}
    new_game = {}
    out = {}

    def cut_at(lst):
        # 현재 값이 수집된 시각(check_at) 이후의 기록은 '직전'이 아니므로 비교에서 뺄다
        if not check_at:
            return lst
        return [x for x in lst if str(x[0] or '') <= check_at]

    def snap_vals(market, side, key):
        return cut_at(list(snap_hist.get((gid, market, side, key)) or []))

    def raw_rows(seq, typ):
        arr = raw_hist.get(str(seq)) if seq is not None else None
        if not arr:
            return []
        return [e for e in arr if e.get('type') == typ and (not check_at or str(e.get('at') or '') <= check_at)]

    def merge_hist(*lists):
        out = []
        for lst in lists:
            out.extend(lst)
        out.sort(key=lambda x: str(x[0] or ''))
        return out


    # ── 승무패 / 승패 ────────────────────────────────────────────────
    main_row = pm.get('main') if isinstance(pm.get('main'), dict) else None
    dg = dom.get('general') if isinstance(dom.get('general'), dict) else {}
    dom_main = None
    if main_row and (_o2(main_row.get('win')) is not None or _o2(main_row.get('lose')) is not None):
        dom_main = {'home': main_row.get('win'), 'draw': main_row.get('draw'), 'away': main_row.get('lose')}
    elif _o2(dg.get('home')) is not None or _o2(dg.get('away')) is not None:
        dom_main = {'home': dg.get('home'), 'draw': dg.get('draw'), 'away': dg.get('away')}
    og = ovs.get('general') if isinstance(ovs.get('general'), dict) else {}
    ovs_main = {'home': og.get('home'), 'draw': og.get('draw'), 'away': og.get('away')}
    if dom_main is not None or any(_o2(ovs_main.get(k)) is not None for k in keys):
        seq = (main_row or {}).get('seq')
        rr = raw_rows(seq, 'main')
        hist_dom = {}
        for k, kk in (('home', 'win'), ('draw', 'draw'), ('away', 'lose')):
            rv = [(str(e.get('at') or ''), None, e['row'].get(kk)) for e in rr
                  if isinstance(e.get('row'), dict) and e['row'].get(kk) is not None]
            hist_dom[k] = merge_hist(snap_vals('main', 'domestic', k), rv)
        hist_ovs = {k: snap_vals('main', 'overseas', k) for k in ('home', 'draw', 'away')}
        pm0 = prev_game.get('main') if isinstance(prev_game.get('main'), dict) else {}
        dout, ddel, dstore = _odds_market_side(keys, dom_main or {}, pm0.get('domestic'), hist_dom)
        oout, odel, ostore = _odds_market_side(keys, ovs_main, pm0.get('overseas'), hist_ovs)
        if any(dout[k] is not None for k in keys) or any(oout[k] is not None for k in keys):
            out['main'] = {'name': '승무패' if is3 else '승패', 'domestic': dout, 'overseas': oout,
                           'delta': {'domestic': ddel, 'overseas': odel}}
            new_game['main'] = {'domestic': dstore, 'overseas': ostore}

    # ── 핸디캡 ───────────────────────────────────────────────────────
    hs = pm.get('handicaps') if isinstance(pm.get('handicaps'), list) else []
    hrow = hs[0] if hs and isinstance(hs[0], dict) else None
    dh = dom.get('handicap') if isinstance(dom.get('handicap'), dict) else None
    if hrow is None and dh and (_o2(dh.get('home')) is not None or _o2(dh.get('away')) is not None):
        hrow = dh
    oh = ovs.get('handicap') if isinstance(ovs.get('handicap'), dict) else None
    hline = _oline((hrow or {}).get('line'))
    if hline is None:
        hline = _oline((oh or {}).get('line'))
    if hline is not None and (hrow is not None or oh is not None):
        oh_ok = oh is not None and _oline(oh.get('line')) is not None and abs(_oline(oh.get('line')) - hline) < 1e-9
        dmap = {'home': (hrow or {}).get('home'), 'draw': (hrow or {}).get('draw'), 'away': (hrow or {}).get('away')}
        omap = {'home': oh.get('home') if oh_ok else None, 'draw': oh.get('draw') if oh_ok else None, 'away': oh.get('away') if oh_ok else None}
        if any(_o2(dmap.get(k)) is not None for k in keys) or any(_o2(omap.get(k)) is not None for k in keys):
            seq = (hrow or {}).get('seq')
            rr = raw_rows(seq, 'handicap')
            hist_dom = {}
            for k in ('home', 'draw', 'away'):
                rv = [(str(e.get('at') or ''), hline, e['row'].get(k)) for e in rr
                      if isinstance(e.get('row'), dict) and e['row'].get(k) is not None]
                hist_dom[k] = merge_hist(snap_vals('handicap', 'domestic', k), rv)
            hist_ovs = {k: snap_vals('handicap', 'overseas', k) for k in ('home', 'draw', 'away')}
            pmh = prev_game.get('handicap') if isinstance(prev_game.get('handicap'), dict) else {}
            dout, ddel, dstore = _odds_market_side(keys, dmap, pmh.get('domestic'), hist_dom, line=hline)
            oout, odel, ostore = _odds_market_side(keys, omap, pmh.get('overseas'), hist_ovs, line=hline)
            blk = {'line': hline}
            for k in keys:
                blk[k] = dout[k]
            blk['overseas'] = {k: oout[k] for k in keys}
            blk['delta'] = {'domestic': ddel, 'overseas': odel}
            out['handicap'] = blk
            new_game['handicap'] = {'line': hline, 'domestic': dstore, 'overseas': ostore}

    # ── 언오버(총득점) ───────────────────────────────────────────────
    ts = pm.get('totals') if isinstance(pm.get('totals'), list) else []
    trow = ts[0] if ts and isinstance(ts[0], dict) else None
    dt = dom.get('total') if isinstance(dom.get('total'), dict) else None
    if trow is None and dt and (_o2(dt.get('under')) is not None or _o2(dt.get('over')) is not None):
        trow = dt
    ot = ovs.get('total') if isinstance(ovs.get('total'), dict) else None
    tline = _oline((trow or {}).get('line'))
    if tline is None:
        tline = _oline((ot or {}).get('line'))
    if tline is not None and (trow is not None or ot is not None):
        ot_ok = ot is not None and _oline(ot.get('line')) is not None and abs(_oline(ot.get('line')) - tline) < 1e-9
        dmap = {'under': (trow or {}).get('under'), 'over': (trow or {}).get('over')}
        omap = {'under': ot.get('under') if ot_ok else None, 'over': ot.get('over') if ot_ok else None}
        if any(_o2(dmap.get(k)) is not None for k in ('under', 'over')) or any(_o2(omap.get(k)) is not None for k in ('under', 'over')):
            seq = (trow or {}).get('seq')
            rr = raw_rows(seq, 'total')
            hist_dom = {}
            for k in ('under', 'over'):
                rv = [(str(e.get('at') or ''), tline, e['row'].get(k)) for e in rr
                      if isinstance(e.get('row'), dict) and e['row'].get(k) is not None]
                hist_dom[k] = merge_hist(snap_vals('total', 'domestic', k), rv)
            hist_ovs = {k: snap_vals('total', 'overseas', k) for k in ('under', 'over')}
            pmt = prev_game.get('total') if isinstance(prev_game.get('total'), dict) else {}
            dout, ddel, dstore = _odds_market_side(('under', 'over'), dmap, pmt.get('domestic'), hist_dom, line=tline)
            oout, odel, ostore = _odds_market_side(('under', 'over'), omap, pmt.get('overseas'), hist_ovs, line=tline)
            out['total'] = {'line': tline, 'under': dout['under'], 'over': dout['over'],
                            'overseas': {'under': oout['under'], 'over': oout['over']},
                            'delta': {'domestic': ddel, 'overseas': odel}}
            new_game['total'] = {'line': tline, 'domestic': dstore, 'overseas': ostore}

    return (out or None), (new_game or None)


def validate_odds_ref(o):
    """oddsRef 구조·숫자·delta 검증 (문제 목록 반환 · 빈 목록이면 정상)."""
    probs = []
    if not isinstance(o, dict):
        return ['type']
    txt = json.dumps(o, ensure_ascii=False)
    for bad in ('http://', 'https://', 'www.', '토토', '베팅', '배팅', '미제공', '위키'):
        if bad in txt:
            probs.append(f'text:{bad}')
    allowed_mk = {'main', 'handicap', 'total'}
    if set(o.keys()) - allowed_mk:
        probs.append(f'key:{sorted(set(o.keys()) - allowed_mk)}')
    for mk in ('main', 'handicap', 'total'):
        mb = o.get(mk)
        if mb is None:
            continue
        if not isinstance(mb, dict):
            probs.append(f'{mk}:type')
            continue
        if mk == 'main':
            if mb.get('name') not in ('승무패', '승패'):
                probs.append(f'main:name:{mb.get("name")}')
            sides = {'domestic': mb.get('domestic'), 'overseas': mb.get('overseas')}
        else:
            if _oline(mb.get('line')) is None:
                probs.append(f'{mk}:line:{mb.get("line")}')
            if mk == 'handicap':
                dkeys = ('home', 'draw', 'away') if 'draw' in mb else ('home', 'away')
            else:
                dkeys = ('under', 'over')
            sides = {'domestic': {k: mb.get(k) for k in dkeys}, 'overseas': mb.get('overseas')}
        dlt = mb.get('delta') if isinstance(mb.get('delta'), dict) else {}
        any_val = False
        for side, sv in sides.items():
            if not isinstance(sv, dict):
                probs.append(f'{mk}.{side}:type')
                continue
            for kk, val in sv.items():
                if val is None:
                    continue
                if _o2(val) is None:
                    probs.append(f'{mk}.{side}.{kk}:value:{val}')
                elif abs(val - _o2(val)) > 1e-9:
                    probs.append(f'{mk}.{side}.{kk}:round:{val}')
                else:
                    any_val = True
                d = (dlt.get(side) or {}).get(kk) if isinstance(dlt.get(side), dict) else None
                if d not in (None, 'up', 'down'):
                    probs.append(f'{mk}.{side}.{kk}:delta:{d}')
        if not any_val:
            probs.append(f'{mk}:empty')
    return probs


def parse_date(s):
    try:
        return date.fromisoformat(str(s)[:10])
    except Exception:
        return None


def rank_int(s):
    m = re.search(r'(\d+)', str(s or ''))
    return int(m.group(1)) if m else None


def parse_record(rec):
    """'17승 8패 (0.680)' / '1승 6무 1패 (9점)' → (w,d,l,pts|null)"""
    w = d = l = pts = None
    m = re.search(r'(\d+)승', str(rec or ''))
    if m:
        w = int(m.group(1))
    m = re.search(r'(\d+)무', str(rec or ''))
    if m:
        d = int(m.group(1))
    m = re.search(r'(\d+)패', str(rec or ''))
    if m:
        l = int(m.group(1))
    m = re.search(r'\((\d+)점\)', str(rec or ''))
    if m:
        pts = int(m.group(1))
    return w, d, l, pts


def pick_rank_row(rows, rank, names):
    cands = [r for r in rows if r.get('rank') == rank]
    if not cands:
        return None
    if len(cands) == 1:
        return cands[0]

    def score(r):
        t = str(r.get('team') or '')
        return max(difflib.SequenceMatcher(None, t, str(n or '')).ratio() for n in names if n)

    return max(cands, key=score)


def clean_mid(mid):
    s = str(mid or '').strip()
    # '46 : 40 창원LG 82 : 79 안양정관' / '1 : 1 웰링피닉 2 : 1 멜버빅토' → 하프타임(앞 숫자쌍) 제거
    m = re.match(r'^\d+\s*:\s*\d+\s+(.+)$', s)
    if m and re.search(r'\d+\s*:\s*\d+', m.group(1)):
        s = m.group(1).strip()
    return s


def parse_h2h_row(r):
    s = clean_mid(r.get('mid'))
    m = re.match(r'^(.*?)\s*(\d+)\s*:\s*(\d+)\s*(.*)$', s)
    if not m:
        return None
    ta, sa, sb, tb = m.group(1).strip(), int(m.group(2)), int(m.group(3)), m.group(4).strip()
    return {'date': str(r.get('date') or ''), 'teamA': ta, 'scoreA': sa, 'scoreB': sb, 'teamB': tb}


def _f1(v):
    """1자리 소수로 반올림(없으면 None). 예: 157.95 → 157.9 · 2.88 → 2.9"""
    if v is None:
        return None
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return round(x, 1)


def _short(g, side):
    t = g.get(side) or {}
    s = str(t.get('short') or t.get('name') or '').strip()
    return s or ('홈팀' if side == 'home' else '원정팀')


def _josa(word, with_b, without_b):
    """받침 여부에 따라 조사를 고른다: 보스턴→이, 피닉스→가."""
    s = str(word or '').strip()
    if not s:
        return without_b
    c = ord(s[-1])
    if 0xAC00 <= c <= 0xD7A3:
        return with_b if (c - 0xAC00) % 28 else without_b
    if '0' <= s[-1] <= '9':
        return with_b if int(s[-1]) in (0, 1, 3, 6, 7, 8) else without_b
    return without_b


def _pace_clause(g, score, entry):
    """예상 총점이 최근 맞대결 평균과 얼마나 다른지 — 한 줄 요약 뒤에 붙이는 짧은 꼬리."""
    if not isinstance(score, dict) or score.get('total') is None:
        return ''
    avg = (entry.get('h2h') or {}).get('avgTotal')
    if avg is None:
        return ''
    thr = 0.5 if g.get('sport') in ('football', 'volleyball') else 4.0
    try:
        d = float(score['total']) - float(avg)
    except (TypeError, ValueError):
        return ''
    if d >= thr:
        return '평소 맞대결보다 점수가 더 나올 흐름이에요'
    if d <= -thr:
        return '평소 맞대결보다 점수가 덜 나올 흐름이에요'
    return ''


def _form_val(f):
    """최근 폼 점수(0~3): 승 3 · 무 1 · 패 0 을 경기당 평균."""
    if not isinstance(f, dict):
        return None
    n = int(f.get('n') or 0)
    if n <= 0:
        return None
    return (int(f.get('w') or 0) * 3 + int(f.get('d') or 0)) / n


def build_summary(g, win, entry, score=None):
    """v3.3.6 — 회원용 쉬운 한글 한 줄 요약.

    예상 승률(win)과 이미 공개된 객관 기록(최근 폼·상대전적·리그 순위·최근 맞대결 평균)만 엮어
    해요체 한 문장으로 만든다. 배당·핸디·언오버·픽·등급·출처는 읽지도 쓰지도 않는다.
    """
    if not win or win.get('home') is None or win.get('away') is None:
        return ''
    h = _short(g, 'home')
    a = _short(g, 'away')
    form = entry.get('form') or {}
    hv = _form_val(form.get('home'))
    av = _form_val(form.get('away'))
    form_lean = ''
    if hv is not None and av is not None:
        d = hv - av
        if abs(d) >= 0.45:
            form_lean = 'home' if d > 0 else 'away'
    h2h = entry.get('h2h') or {}
    h2h_lean = ''
    if int(h2h.get('n') or 0) >= 4:
        d = int(h2h.get('homeW') or 0) - int(h2h.get('awayW') or 0)
        if abs(d) >= 2:
            h2h_lean = 'home' if d > 0 else 'away'
    st = entry.get('standings') or {}
    hr = (st.get('home') or {}).get('rank')
    ar = (st.get('away') or {}).get('rank')
    rank_lean = ''
    if hr is not None and ar is not None and int(hr) != int(ar):
        d = int(ar) - int(hr)
        if abs(d) >= 2:
            rank_lean = 'home' if d > 0 else 'away'

    hp = float(win['home'])
    ap = float(win['away'])
    diff = hp - ap
    gap = abs(diff)
    fav = 'home' if diff > 0 else ('away' if diff < 0 else '')

    # ── 접전 (격차 4%p 미만) ──
    if not fav or gap < 4:
        if form_lean and h2h_lean and form_lean != h2h_lean:
            tf = h if form_lean == 'home' else a
            th = h if h2h_lean == 'home' else a
            main = f'최근 폼은 {tf} 우위, 맞대결은 {th} 우위여서 팽팽한 접전 예상'
        elif form_lean:
            tf = h if form_lean == 'home' else a
            main = f'최근 폼이 좋은 {tf}지만 홈 이점과 맞물려 팽팽한 접전 예상'
        elif h2h_lean:
            th = h if h2h_lean == 'home' else a
            main = f'맞대결에서 앞선 {th}지만 양 팀 전력이 비슷해 팽팽한 접전 예상'
        else:
            main = '최근 전력이 비슷해 막판까지 팽팽한 접전 예상'
        return main

    fname = h if fav == 'home' else a
    oname = a if fav == 'home' else h
    f_j = fname + _josa(fname, '이', '가')
    o_j = oname + _josa(oname, '이', '가')
    adv = '뚜렷하게 ' if gap >= 25 else ('' if gap >= 12 else '살짝 ')
    lean = '크게 ' if gap >= 25 else adv
    if form_lean == fav:
        main = f'최근 폼이 좋은 {f_j} {adv}앞서요'
    elif h2h_lean == fav:
        main = f'맞대결에서 앞선 {f_j} {adv}앞서요'
    elif rank_lean == fav:
        main = f'리그 순위가 높은 {f_j} {adv}앞서요'
    elif form_lean and form_lean != fav:
        main = f'최근 폼은 {o_j} 좋지만 {fname} 쪽으로 {lean}기울어요'
    elif h2h_lean and h2h_lean != fav:
        main = f'맞대결은 {o_j} 앞섰지만 {fname} 쪽으로 {lean}기울어요'
    elif rank_lean and rank_lean != fav:
        main = f'리그 순위는 {o_j} 높지만 {fname} 쪽으로 {lean}기울어요'
    elif gap >= 25:
        main = f'{fname} 쪽으로 크게 기울어요'
    else:
        main = f'{fname} 쪽으로 {lean}기울어요'

    pace = _pace_clause(g, score, entry)
    if pace:
        main = main.replace('앞서요', '앞서고').replace('기울어요', '기울고')
        return f'{main}, {pace}'
    return main


def build_pred(g, entry):
    """v3.3.6 — 회원용 초간결 예상: 예상 승률 · 예상 점수 · 한 줄 요약만 추린다.

    · 예상 승률 = engine.win (없으면 analysis.probs) — 홈/원정 %(축구는 무 포함)
    · 예상 점수 = engine.expected (없으면 analysis.expected) — 홈/원정/총점
    · 픽·등급·배당·근거 번호·출처 분포는 이 함수에서 아예 읽지 않는다.
    · 값이 없으면 그 줄은 빼고(null), 아무 값도 없으면 pred 자체를 넣지 않는다.
    """
    e = g.get('engine') if isinstance(g.get('engine'), dict) else {}
    a = g.get('analysis') if isinstance(g.get('analysis'), dict) else {}
    w = e.get('win') if isinstance(e.get('win'), dict) else None
    if not w or w.get('home') is None or w.get('away') is None:
        w = a.get('probs') if isinstance(a.get('probs'), dict) else None
    exp = e.get('expected') if isinstance(e.get('expected'), dict) else None
    if not exp or exp.get('home') is None or exp.get('away') is None:
        exp = a.get('expected') if isinstance(a.get('expected'), dict) else None
    win = None
    if w and w.get('home') is not None and w.get('away') is not None:
        win = {'home': _f1(w.get('home')), 'away': _f1(w.get('away'))}
        if w.get('draw') is not None:
            win['draw'] = _f1(w.get('draw'))
    score = None
    if exp and exp.get('home') is not None and exp.get('away') is not None:
        score = {'home': _f1(exp.get('home')), 'away': _f1(exp.get('away'))}
        if exp.get('total') is not None:
            score['total'] = _f1(exp.get('total'))
    if not win and not score:
        return None
    out = {}
    if win:
        out['win'] = win
    if score:
        out['score'] = score
    summary = build_summary(g, win, entry, score)
    if summary:
        out['summary'] = summary
    return out


def build_game(g, now_iso, ctx=None):
    ctx = ctx or {}
    sport = g.get('sport')
    # v3.3.58 — 앱 경기 id 로 키를 맞춘다 (espn-fbl-… · kbl-… · wkbl-047-… · kovo-… · espn-hky-…)
    tl_id = _tl_app_id(g, ctx.get('wkbl_sg') or '')
    if tl_id is None:
        return None, None
    if g.get('status') not in ('upcoming', 'live') and not (ctx.get('allow_finished') and g.get('status') == 'finished'):
        return tl_id, None

    entry = {
        'id': tl_id,
        'sport': sport,
        'league': g.get('league') or '',
        'kickoff': g.get('kickoff') or '',
        'date_kst': g.get('date_kst') or '',
        'updated_at': now_iso,
    }
    fs = g.get('free_sources') or {}
    raw = None
    if fs.get('wisetoto'):
        p = os.path.join(RAW, str(fs['wisetoto']))
        if os.path.exists(p):
            try:
                raw = json.load(open(p, encoding='utf-8'))
            except Exception:
                raw = None
    if not raw:
        raw = {}

    detail = raw.get('detail') or {}
    venue = str(detail.get('venue') or g.get('venue') or '').strip()
    if venue and venue not in ('-', '?', 'TBD'):
        entry['venue'] = venue

    kick_date = parse_date(entry['kickoff'][:10])

    # ── 최근 5경기 (팀별) ───────────────────────────────────────────
    recent = raw.get('recent') or {}
    latest = raw.get('latest') or {}
    form_out = {}
    rest_out = {}
    for side in ('home', 'away'):
        f = recent.get(side) or {}
        n = int(f.get('n') or 0)
        if n > 0:
            gf = f.get('gf')
            ga = f.get('ga')
            rec = {
                'n': n, 'w': int(f.get('w') or 0), 'd': int(f.get('d') or 0), 'l': int(f.get('l') or 0),
                'gf': gf, 'ga': ga,
                'avgFor': round(gf / n, 2) if isinstance(gf, (int, float)) else None,
                'avgAgainst': round(ga / n, 2) if isinstance(ga, (int, float)) else None,
                'form': str(f.get('form') or ''),
            }
            rows = latest.get(f'{side}_rows') or []
            if rows:
                last = rows[0]
                ld = parse_date(last.get('date'))
                rec['lastDate'] = last.get('date')
                if ld and kick_date:
                    rec['restDays'] = (kick_date - ld).days
                    cnt10 = 0
                    for r in rows:
                        rd = parse_date(r.get('date'))
                        if rd and 0 < (kick_date - rd).days <= 10:
                            cnt10 += 1
                    rest_out[side] = {
                        'lastDate': last.get('date'),
                        'games10': cnt10,
                        'b2b': (kick_date - ld).days == 1,
                    }
            form_out[side] = rec
    if form_out:
        entry['form'] = form_out
    if rest_out:
        entry['rest'] = rest_out

    # ── 상대전적 H2H ─────────────────────────────────────────────────
    h = raw.get('h2h') or {}
    hrows = h.get('rows') or []
    if hrows:
        rows_parsed = []
        home_w = draw = away_w = 0
        totals = []
        for r in hrows:
            res = str(r.get('res') or '')
            if res == '승':
                home_w += 1
            elif res == '무':
                draw += 1
            elif res == '패':
                away_w += 1
            pr = parse_h2h_row(r)
            if pr:
                rows_parsed.append(pr)
                totals.append(pr['scoreA'] + pr['scoreB'])
        entry['h2h'] = {
            'n': len(hrows),
            'homeW': home_w, 'draw': draw, 'awayW': away_w,
            'avgTotal': round(sum(totals) / len(totals), 1) if totals else None,
            'rows': rows_parsed[:5],
        }

    # ── 리그 순위 (공식 순위표) ───────────────────────────────────────
    rank_rows = (raw.get('rank') or {}).get('rows') or []
    total_teams = len(rank_rows) or None
    st = {}
    for side in ('home', 'away'):
        dd = detail.get(side) or {}
        rk = rank_int(dd.get('rank'))
        if rk is None:
            continue
        names = [g.get(side, {}).get('name'), g.get(side, {}).get('short'), dd.get('name')]
        row = pick_rank_row(rank_rows, rk, [x for x in names if x])
        w, d, l, pts = parse_record(dd.get('record'))
        item = {'rank': rk, 'draws': (int(row.get('draws')) if isinstance(row, dict) and row.get('draws') is not None else (d if sport == 'football' else None)),
                'wins': int(row.get('wins')) if isinstance(row, dict) and row.get('wins') is not None else w,
                'losses': int(row.get('losses')) if isinstance(row, dict) and row.get('losses') is not None else l,
                'games': int(row.get('games')) if isinstance(row, dict) and row.get('games') is not None else None,
                'gf': row.get('gf') if isinstance(row, dict) else None,
                'ga': row.get('ga') if isinstance(row, dict) else None,
                'pts': int(row.get('points')) if isinstance(row, dict) and row.get('points') is not None else pts,
                'record': str(dd.get('record') or '').strip()}
        st[side] = item
    if st:
        st['label'] = '리그 순위'
        st['totalTeams'] = total_teams
        entry['standings'] = st

    # ── 예상 라인업 (있을 때만) ────────────────────────────────────────
    lu = raw.get('lineup') or {}
    parsed_lu = lu.get('parsed') if isinstance(lu, dict) else None
    if lu.get('has_data') and isinstance(parsed_lu, dict):
        lin = {}
        for side in ('home', 'away'):
            s = parsed_lu.get(side) or {}
            starters = [str(x).strip() for x in (s.get('starters') or []) if str(x).strip()][:11]
            if starters:
                lin[side] = {'formation': str(s.get('formation') or '').strip(), 'starters': starters}
        if lin:
            entry['lineups'] = lin

    # ── 뉴스 헤드라인 (최근 기사만 · engine 12번에 실제로 붙은 기사 제목만) ──
    news_file = None
    mmdd = str(g.get('date_kst') or '').replace('-', '')[4:8]
    cand = os.path.join(RAW, f'betman_{mmdd}_news.json')
    if os.path.exists(cand):
        news_file = cand
    titles = []
    for it in (g.get('engine') or {}).get('items') or []:
        if it.get('no') == 12 and it.get('status') == '확인':
            titles = re.findall(r'「(.+?)」', str(it.get('value') or ''))
            break
    news_out = []
    if news_file and titles:
        try:
            news_map = json.load(open(news_file, encoding='utf-8'))
        except Exception:
            news_map = {}
        by_title = {}
        for arr in news_map.values():
            for a in arr or []:
                t = str(a.get('title') or '').strip()
                if t and t not in by_title:
                    by_title[t] = a
        snap_d = parse_date(g.get('date_kst'))
        for t in titles:
            a = by_title.get(t)
            if not a:
                continue
            ad = parse_date(a.get('date'))
            if snap_d and ad and (snap_d - ad).days > 3:
                continue
            news_out.append({
                'title': t, 'publisher': str(a.get('source') or ''), 'date': str(a.get('date') or '')[:16],
                'link': str(a.get('link') or ''),
            })
    if news_out:
        entry['news'] = news_out
        inj = [n for n in news_out if INJURY_RE.search(n['title'])]
        if inj:
            entry['injuriesNews'] = inj

    # ── v3.3.6 — 회원용 초간결 예상 (예상 승률 · 예상 점수 · 한 줄 요약) ──
    pred = build_pred(g, entry)
    if pred:
        entry['pred'] = pred

    # ── v3.3.58 — Google Play 안전 `프리뷰` (전 종목 · V2 실제 분석 데이터만) ──
    prev = None
    try:
        prev = build_preview(g, entry, ctx)
    except ValueError as e:  # 금지어가 섞인 경기 1건이 전체 생성을 막지 않도록 그 경기만 프리뷰를 뺀다
        print('preview skipped', tl_id, e, file=sys.stderr)
        prev = None
    if prev:
        entry['preview'] = prev
    # v3.3.63 — 홈 카드·프리뷰 참고 배당(국내·해외)+변동 방향 (실제 값이 없으면 넣지 않는다)
    try:
        oref, ostore = build_odds_ref(g, tl_id, ctx)
    except Exception as e:  # noqa: BLE001
        print('oddsRef skipped', tl_id, e, file=sys.stderr)
        oref, ostore = None, None
    if oref:
        entry['oddsRef'] = oref
    if ostore and isinstance(ctx.get('odds_prev_new'), dict):
        ctx['odds_prev_new'][tl_id] = dict(ostore, at=now_iso)
    if not pred and not prev:
        return tl_id, None

    # 화이트리스트 밖 키가 섞이지 않았는지 확인
    allowed = {'id', 'sport', 'league', 'kickoff', 'date_kst', 'updated_at', 'venue', 'form', 'rest', 'h2h', 'standings', 'lineups', 'news', 'injuriesNews', 'pred', 'preview', 'oddsRef'}
    assert set(entry.keys()) <= allowed, set(entry.keys()) - allowed
    return tl_id, entry


def _load_ledger(agency_dir):
    p = os.path.join(agency_dir, 'data', 'ledger.json')
    if os.path.exists(p):
        try:
            return json.load(open(p, encoding='utf-8'))
        except Exception:
            return None
    return None


def collect_candidates(snap, ledger):
    """예정·진행 중 경기 후보 — snapshot(예정 + D+1) → ledger(오늘 전체 경기) 순, V2 id 중복 제거."""
    out = []
    seen = set()
    for g in snap.get('games') or []:
        if g.get('status') in ('upcoming', 'live'):
            gid = str(g.get('id') or '')
            if gid and gid not in seen:
                seen.add(gid)
                out.append(g)
    today = str(snap.get('date_kst') or '')
    days = (ledger or {}).get('days') or {}
    for g in (days.get(today) or {}).get('games') or []:
        if g.get('status') in ('upcoming', 'live'):
            gid = str(g.get('id') or '')
            if gid and gid not in seen:
                seen.add(gid)
                out.append(g)
    return out


def main():
    global SNAPSHOT, AGENCY, RAW
    ap = argparse.ArgumentParser()
    ap.add_argument('--snapshot', default='', help='에이전시 v2 snapshot.json 경로')
    ap.add_argument('--out', default='', help='출력 파일 경로(기본: teamlook/data/agency_info.json)')
    ap.add_argument('--no-mirror', action='store_true', help='다른 위치로 미러 복사하지 않음')
    args, _unknown = ap.parse_known_args()
    snap_path = resolve_snapshot(args.snapshot)
    if not snap_path:
        print('agency snapshot missing — 기존 파일 유지', file=sys.stderr)
        sys.exit(3)
    SNAPSHOT = snap_path
    AGENCY = os.path.dirname(os.path.dirname(os.path.abspath(snap_path)))
    RAW = os.path.join(AGENCY, 'raw')
    snap = json.load(open(SNAPSHOT, encoding='utf-8'))
    ledger = _load_ledger(AGENCY)
    wkbl_sg = _wkbl_season_gu(RAW)
    # v3.3.63 — 참고 배당 직전 저장소·이전 수치 이력(첫 실행 부트스트랩은 백업 이력 · raw 원문)
    odds_prev = load_odds_prev()
    snap_hist = {}
    if len(odds_prev.get('games') or {}) < 10:
        try:
            snap_hist = _snapshot_backup_history(SNAPSHOT, snap)
        except Exception as e:  # noqa: BLE001
            print('snap backup history skip', e, file=sys.stderr)
            snap_hist = {}
    ctx = {
        'wkbl_sg': wkbl_sg,
        'weather': {str(w.get('id')): w for w in ((snap.get('free_weather_coach') or {}).get('games') or [])
                    if isinstance(w, dict) and w.get('id')},
        'odds_prev': odds_prev,
        'odds_prev_new': {},
        'proto_hist': _raw_proto_history(RAW),
        'snap_hist': snap_hist,
        'snapshot_generated_at': str(snap.get('generated_at') or ''),
    }
    now_iso = datetime.now().astimezone().replace(microsecond=0).isoformat()
    games = {}
    meta = {'snapshot_date': snap.get('date_kst'), 'snapshot_generated_at': snap.get('generated_at'),
            'wkbl_season': wkbl_sg, 'considered': 0, 'upcoming': 0, 'included': 0, 'preview': 0,
            'by_sport': {}, 'no_data': [], 'carried_finished': 0,
            'odds_ref': 0, 'odds_main_domestic': 0, 'odds_main_overseas': 0,
            'odds_handicap': 0, 'odds_total': 0, 'odds_delta_games': 0, 'odds_delta_leaves': 0}
    # v3.3.59 — 종료 경기 프리뷰 결과 대조: 직전 agency_info 에 있던 preview 를 종료 경기에도 유지(새로 지어내지 않는다)
    primary_path = args.out or OUT_APP
    prev_games = {}
    try:
        if os.path.exists(primary_path):
            prev_games = (json.load(open(primary_path, encoding='utf-8')).get('games') or {})
    except Exception as e:  # noqa: BLE001
        print('prev agency_info load skip', e, file=sys.stderr)
        prev_games = {}
    for g in collect_candidates(snap, ledger):
        meta['upcoming'] += 1
        tl_id, entry = build_game(g, now_iso, ctx)
        if tl_id is None:
            continue
        meta['considered'] += 1
        if entry:
            games[tl_id] = entry
            sp = entry.get('sport') or '?'
            meta['by_sport'][sp] = meta['by_sport'].get(sp, 0) + 1
            if entry.get('preview'):
                meta['preview'] += 1
        else:
            meta['no_data'].append(tl_id)
    # 종료 경기 carry-over (오늘·어제 종료 경기 중 기존 preview 가 있던 것만 · preview 없던 경기는 만들지 않음)
    snap_date_d = parse_date(snap.get('date_kst'))
    for g in snap.get('games') or []:
        if g.get('status') != 'finished':
            continue
        dk_d = parse_date(str(g.get('date_kst') or ''))
        if snap_date_d and dk_d and abs((dk_d - snap_date_d).days) > 1:
            continue
        tl_id = _tl_app_id(g, wkbl_sg)
        if not tl_id or tl_id in games:
            continue
        pe = prev_games.get(tl_id)
        if not isinstance(pe, dict) or not isinstance(pe.get('preview'), dict):
            continue
        # v3.3.62 — v3.3.59 carry-over 는 직전 preview 를 그대로 복사해 옛 규칙(정수 라벨·옛 감독 문구)이 종료 경기에 남았다.
        #   → V2 실데이터로 build_game 을 다시 돌려 새 규칙 preview 가 나오면 그것을 쓰고, 실패할 때만 직전 preview 를 유지한다.
        r_id, r_entry = build_game(g, now_iso, dict(ctx, allow_finished=True))
        if r_id and isinstance(r_entry, dict) and isinstance(r_entry.get('preview'), dict):
            games[tl_id] = r_entry
            meta['carried_finished'] += 1
            continue
        pv = dict(pe.get('preview') or {})
        if not pv.get('marginBand'):
            exp = _exp_of(g)
            mb = _margin_band(g.get('sport'), exp.get('home'), exp.get('away'), pv.get('dist'))
            if mb:
                pv['marginBand'] = mb
        entry = {}
        for k in ('id', 'sport', 'league', 'kickoff', 'date_kst', 'venue', 'form', 'rest', 'h2h', 'standings', 'lineups', 'news', 'injuriesNews', 'pred', 'oddsRef', 'updated_at'):
            if pe.get(k) is not None:
                entry[k] = pe.get(k)
        entry['id'] = entry.get('id') or tl_id
        entry['preview'] = pv
        games[tl_id] = entry
        meta['carried_finished'] += 1
    # v3.3.59 — ledger.json(읽기 전용)에 실제 기록된 종료 경기 전체도 preview 내보내기 대상에 포함
    #   · 승률(engine.win) 또는 예상 점수(engine.expected) 같은 실제 사전 분석 데이터가 없으면 지어내지 않고 제외
    meta['ledger_finished'] = 0
    for dk, dv in ((ledger or {}).get('days') or {}).items():
        for g in (dv.get('games') or []):
            if g.get('status') != 'finished':
                continue
            if g.get('sport') not in ('football', 'basketball', 'volleyball', 'hockey'):
                continue
            eng = g.get('engine') if isinstance(g.get('engine'), dict) else {}
            has_win = bool(isinstance(eng.get('win'), dict) and eng['win'].get('home') is not None and eng['win'].get('away') is not None)
            has_exp = bool(isinstance(eng.get('expected'), dict) and eng['expected'].get('total') is not None)
            # v3.3.59 — 배구는 engine.expected.total 이 없어도 실제 총득점 .5 라인이 있으면 사전 분석 데이터로 인정
            if g.get('sport') == 'volleyball' and not has_exp and _total_line(g) is not None:
                has_exp = True
            if not (has_win and has_exp):
                continue
            tl_lid = _tl_app_id(g, wkbl_sg)
            if not tl_lid or tl_lid in games:
                continue
            lid2, lentry = build_game(g, now_iso, dict(ctx, allow_finished=True))
            if lid2 is None:
                continue
            meta['considered'] += 1
            if lentry and lentry.get('preview'):
                games[lid2] = lentry
                meta['ledger_finished'] += 1
                sp = lentry.get('sport') or '?'
                meta['by_sport'][sp] = meta['by_sport'].get(sp, 0) + 1
            elif lentry:
                games[lid2] = lentry
                sp = lentry.get('sport') or '?'
                meta['by_sport'][sp] = meta['by_sport'].get(sp, 0) + 1
                meta['no_data'].append(lid2)
    meta['included'] = len(games)
    # v3.3.61 — 아이스하키(NHL) 종료 경기는 장부(ledger) 밖(스냅샷 전용)이라 스냅샷의 종료 경기에서 직접 프리뷰를 만든다
    #   · V2 엔진의 실제 예상 승률·예상 골(engine.win · engine.expected)이 있는 경기만 · 지어내기 0건
    meta['snapshot_finished_hockey'] = 0
    for g in snap.get('games') or []:
        if g.get('sport') != 'hockey' or g.get('status') != 'finished':
            continue
        tl_id = _tl_app_id(g, wkbl_sg)
        if not tl_id or tl_id in games:
            continue
        eng = g.get('engine') if isinstance(g.get('engine'), dict) else {}
        has_win = bool(isinstance(eng.get('win'), dict) and eng['win'].get('home') is not None and eng['win'].get('away') is not None)
        has_exp = bool(isinstance(eng.get('expected'), dict) and eng['expected'].get('total') is not None)
        if not (has_win and has_exp):
            continue
        lid2, lentry = build_game(g, now_iso, dict(ctx, allow_finished=True))
        if lid2 is None:
            continue
        meta['considered'] += 1
        if lentry and lentry.get('preview'):
            games[lid2] = lentry
            meta['snapshot_finished_hockey'] += 1
            sp = lentry.get('sport') or '?'
            meta['by_sport'][sp] = meta['by_sport'].get(sp, 0) + 1
        elif lentry:
            games[lid2] = lentry
            meta['no_data'].append(lid2)
    meta['included'] = len(games)
    meta['preview'] = sum(1 for v in games.values() if v.get('preview'))

    def _odds_any(side):
        return isinstance(side, dict) and any(side.get(k) is not None for k in ('home', 'draw', 'away', 'under', 'over'))

    def _odds_delta_count(o):
        n = 0
        for mk in ('main', 'handicap', 'total'):
            mb = o.get(mk) if isinstance(o.get(mk), dict) else {}
            dl = mb.get('delta') if isinstance(mb.get('delta'), dict) else {}
            for side in dl.values():
                if isinstance(side, dict):
                    n += sum(1 for d in side.values() if d in ('up', 'down'))
        return n

    for v in games.values():
        o = v.get('oddsRef')
        if not isinstance(o, dict):
            continue
        meta['odds_ref'] += 1
        mn = o.get('main') if isinstance(o.get('main'), dict) else {}
        if _odds_any(mn.get('domestic')):
            meta['odds_main_domestic'] += 1
        if _odds_any(mn.get('overseas')):
            meta['odds_main_overseas'] += 1
        if isinstance(o.get('handicap'), dict):
            meta['odds_handicap'] += 1
        if isinstance(o.get('total'), dict):
            meta['odds_total'] += 1
        dn = _odds_delta_count(o)
        if dn:
            meta['odds_delta_games'] += 1
            meta['odds_delta_leaves'] += dn
    out = {
        'schema': 'teamlook-agency-info-v1',
        'updated_at': now_iso,
        'source_date': snap.get('date_kst'),
        'note': '공개 경기 정보(최근 5경기·상대전적·리그 순위·휴식일·뉴스 헤드라인·예상 라인업)와 회원용 경기 예상(예상 승률·예상 점수·한 줄 요약·프리뷰)만 포함',
        'games': games,
    }
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    # 금지어 자동 검사 — ① 공개 JSON 전체에 금지어 0건 ② 회원용 예상(pred)에는 더 엄한 목록 + 정규식 0건
    hits = [w for w in FORBIDDEN if w in text]
    pred_text = json.dumps({k: (v.get('pred') or {}) for k, v in games.items() if v.get('pred')}, ensure_ascii=False)
    hits += [f'pred:{w}' for w in FORBIDDEN_PRED if w in pred_text]
    hits += [f'pred:{label}:{m.group(0)}' for rx, label in FORBIDDEN_RE for m in rx.finditer(pred_text)]
    # ③ v3.3.58 프리뷰(preview) 전용 금지어 + 이모지 0건
    prev_text = json.dumps({k: (v.get('preview') or {}) for k, v in games.items() if v.get('preview')}, ensure_ascii=False)
    hits += [f'preview:{w}' for w in FORBIDDEN_PREVIEW if w.lower() in prev_text.lower()]
    if EMOJI_RE.search(prev_text):
        hits.append('preview:emoji')
    # ④ v3.3.59 — 프리뷰에 정확한 소수점 예상 점수 0건 (구간 단어로만)
    EXACT_PRED_RE = [
        re.compile(r'예상\s*점수.{0,40}?\d+\.\d+'),
        re.compile(r'총\s*\d+\.\d+\s*[점골]'),
        re.compile(r'예상\s*\d+\.\d+\s*[점골]'),
        re.compile(r'\d+\.[012346789]\s*[점골]'),  # v3.3.59 — 소수점은 .5만 허용
        re.compile(r'\d+\.\d+\s*[-–]\s*\d+\.\d+'),  # v3.3.59 — 소수점 쌍(세트 평균 등) 금지
        re.compile(r'(?:예상|총)\s*\d+\.\d+\s*[점골]'),
    ]
    for rx in EXACT_PRED_RE:
        m0 = rx.search(prev_text)
        if m0:
            hits.append(f'preview:exact-score:{m0.group(0)[:40]}')
    for k, v in games.items():
        mb = (v.get('preview') or {}).get('marginBand')
        if mb is not None and mb not in ('close', 'clear'):
            hits.append(f'preview:marginBand:{k}:{mb}')
    # ⑤ v3.3.62 — 총득점 확률 분포 규칙(.5점/골 (이하|이상) · 방향별 엄격 단조 · 20~69%) · 감독명 영문 0건
    for k, v in games.items():
        pv = v.get('preview') or {}
        dd = pv.get('dist') or {}
        bars = dd.get('bars') or []
        if dd.get('kind') == 'total' and len(bars) == 3:
            lbls = [str(b.get('label') or '') for b in bars]
            pcts = [int(b.get('pct') or 0) for b in bars]
            if not all(re.match(r'^\d+\.5[점골] (이하|이상)$', x) for x in lbls):
                hits.append(f'preview:dist-label:{k}:{lbls}')
            elif len({x.rsplit(' ', 1)[-1] for x in lbls}) != 1:
                hits.append(f'preview:dist-mode:{k}:{lbls}')
            elif lbls[2].endswith('이하'):
                if not (pcts[0] < pcts[1] < pcts[2]):
                    hits.append(f'preview:dist-order:{k}:{pcts}')
            elif not (pcts[0] > pcts[1] > pcts[2]):
                hits.append(f'preview:dist-order:{k}:{pcts}')
            if any(p > 69 or p < 20 for p in pcts):
                hits.append(f'preview:dist-cap:{k}:{pcts}')
        for c in (pv.get('coaches') or []):
            nm = str((c or {}).get('name') or '')
            coach_part = nm.split('·')[-1].strip() if '·' in nm else nm
            if re.search(r'[A-Za-z]', coach_part):
                hits.append(f'preview:coach-latin:{k}:{nm}')
    # ⑥ v3.3.63 — oddsRef 구조·숫자·delta·링크 금지 검증 (가짜 값·외부 링크 0)
    for k, v in games.items():
        if v.get('oddsRef') is not None:
            for pr in validate_odds_ref(v.get('oddsRef')):
                hits.append(f'oddsRef:{k}:{pr}')
    if hits:
        print('FORBIDDEN TERMS FOUND:', hits)
        sys.exit(2)
    primary = args.out or OUT_APP
    atomic_write(primary, text)
    mirrored = []
    if not args.no_mirror:
        for mp in mirror_paths(primary):
            try:
                atomic_write(mp, text)
                mirrored.append(mp)
            except Exception as e:  # noqa: BLE001
                print('mirror skip', mp, e, file=sys.stderr)
    # v3.3.63 — 직전 배당 저장소(data/odds_prev.json) 갱신: 값과 마지막 변동 방향 유지 · 72시간 지난 경기 정리
    #   · 테스트 실행(--no-mirror)은 저장소를 건드리지 않는다
    if not args.no_mirror:
        try:
            store_old = odds_prev.get('games') or {}
            merged = dict(store_old)
            for gk, gv in (ctx.get('odds_prev_new') or {}).items():
                if not isinstance(gv, dict):
                    continue
                old = merged.get(gk) if isinstance(merged.get(gk), dict) else {}
                rec = dict(old)
                for mk in ('main', 'handicap', 'total'):
                    if isinstance(gv.get(mk), dict):
                        rec[mk] = gv[mk]
                rec['at'] = gv.get('at') or now_iso
                merged[gk] = rec
            cutoff = datetime.now().astimezone() - timedelta(hours=72)
            kept = {}
            for gk, gv in merged.items():
                if not isinstance(gv, dict):
                    continue
                at = str(gv.get('at') or '')
                if at:
                    try:
                        if datetime.fromisoformat(at) < cutoff:
                            continue
                    except Exception:
                        pass
                else:
                    gv = dict(gv, at=now_iso)
                kept[gk] = gv
            prev_doc = {'schema': ODDS_PREV_SCHEMA, 'updated_at': now_iso, 'games': kept}
            atomic_write(ODDS_PREV_PATH, json.dumps(prev_doc, ensure_ascii=False, separators=(',', ':')))
            meta['odds_prev'] = len(kept)
        except Exception as e:  # noqa: BLE001
            print('odds_prev save skip', e, file=sys.stderr)
    print('agency_info saved', primary, len(text), 'bytes · games', len(games), '· meta', meta, '· mirrored', len(mirrored))
    for k, v in games.items():
        p = v.get('pred') or {}
        pv = v.get('preview') or {}
        d = pv.get('dist') or {}
        print(' -', k, v.get('sport'), '|', pv.get('flow'), '| winProb', pv.get('winProb'),
              '| dist', d.get('title'), d.get('expected'), [(b.get('label'), b.get('pct')) for b in d.get('bars') or []],
              '| pred', (p.get('win'), p.get('score')) if p else None)
    return 0


if __name__ == '__main__':
    main()
