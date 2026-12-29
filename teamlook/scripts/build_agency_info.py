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
import json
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
FORBIDDEN = ['배당', '핸디', '언오버', '언더', '오버', '프로토', '최선픽', '추천', '가치 등급', '상 — ', '중 — ', '하 — ',
             '예상 승률', '기댓값', '커버', '%p', 'EV ']
INJURY_RE = re.compile(r'결장|부상|공백|출전|가세|합류|복귀|아웃|이탈|엔트리|MRI|선발|로테이션')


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


def build_game(g, now_iso):
    ids = g.get('ids') or {}
    api_id = ids.get('api_sports')
    sport = g.get('sport')
    if api_id is None or sport not in SPORT_PREFIX:
        return None, None
    tl_id = f"api-{SPORT_PREFIX[sport]}-{api_id}"
    if g.get('status') != 'upcoming':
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
        return tl_id, None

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

    # 화이트리스트 밖 키가 섞이지 않았는지 확인
    allowed = {'id', 'sport', 'league', 'kickoff', 'date_kst', 'updated_at', 'venue', 'form', 'rest', 'h2h', 'standings', 'lineups', 'news', 'injuriesNews'}
    assert set(entry.keys()) <= allowed, set(entry.keys()) - allowed
    return tl_id, entry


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
    now_iso = datetime.now().astimezone().replace(microsecond=0).isoformat()
    games = {}
    meta = {'snapshot_date': snap.get('date_kst'), 'snapshot_generated_at': snap.get('generated_at'), 'considered': 0, 'upcoming': 0, 'included': 0, 'no_data': []}
    for g in snap.get('games') or []:
        if g.get('date_kst') != snap.get('date_kst'):
            continue
        if g.get('status') != 'upcoming':
            continue
        meta['upcoming'] += 1
        tl_id, entry = build_game(g, now_iso)
        if tl_id is None:
            continue
        meta['considered'] += 1
        if entry:
            games[tl_id] = entry
        else:
            meta['no_data'].append(tl_id)
    meta['included'] = len(games)
    out = {
        'schema': 'teamlook-agency-info-v1',
        'updated_at': now_iso,
        'source_date': snap.get('date_kst'),
        'note': '공개 경기 정보(최근 5경기·상대전적·리그 순위·휴식일·뉴스 헤드라인·예상 라인업)만 포함',
        'games': games,
    }
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    # 금지어 자동 검사 (JSON 안에 단 1글자도 없어야 한다)
    hits = [w for w in FORBIDDEN if w in text]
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
    print('agency_info saved', primary, len(text), 'bytes · games', list(games.keys()), '· meta', meta, '· mirrored', len(mirrored))
    for k, v in games.items():
        print(' -', k, 'venue', v.get('venue'), 'form', {s: v['form'][s]['n'] for s in v.get('form', {})},
              'h2h', (v.get('h2h') or {}).get('n'), 'standings', (v.get('standings') or {}).get('home', {}).get('rank'),
              (v.get('standings') or {}).get('away', {}).get('rank'), 'lineups', bool(v.get('lineups')),
              'news', len(v.get('news') or []), 'injNews', len(v.get('injuriesNews') or []))


if __name__ == '__main__':
    main()
