#!/usr/bin/env python3
"""TEAMLOOK SPORTS 실시간 뉴스·하이라이트 수집기 (v2.2)

외부 유료 API 없이 표준 라이브러리만으로 아래 공개 RSS를 읽어
`teamlook/data/live_news.json`을 만든다.

  · Google News KR RSS  : 종목별 최신 기사 (제목 · 언론사 · 발행시각 · 원문 링크)
  · YouTube 공식 채널 RSS: 종목별 최신 공식 영상 (제목 · 채널 · 발행시각 · 영상 링크 · 썸네일)

원칙
  · 기사 전문은 복제하지 않는다. 제목·언론사·발행시각·링크만 담는다.
  · 사행성/도박 관련 기사는 자동 제외한다 (스토어 정책 보호).
  · 공식 채널은 직접 검증한 channel_id만 사용한다. 실패한 소스는 조용히 건너뛴다.
  · 내용이 직전 실행과 같으면 파일을 다시 쓰지 않는다 (updatedAt 유지).

실행: python3 teamlook/scripts/update_news.py
"""
import hashlib
import html as html_lib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, 'data', 'live_news.json')

UA = 'Mozilla/5.0 (compatible; TEAMLOOK-SPORTS-news-bot/2.2; +https://mememt77-afk.github.io/teamlook/)'
TIMEOUT = 20

# ── 종목 카테고리 (순서 = 뉴스 탭 표시 순서) ──────────────────────────────
# query: Google News KR RSS 검색식 (국내 종목은 국내 리그 중심, 해외는 해외 리그·해외파 중심)
SPORTS = [
    {
        'id': 'football',
        'label': '축구',
        'query': 'K리그 OR K리그1 OR K리그2 when:3d',
        'max_news': 8,
        'channels': [
            # K LEAGUE (@kleague) — 공식 채널, 피드명 "K리그 하이라이트"
            {'id': 'UCYVxbD_KLbC39PPW9iTBcmQ', 'name': 'K리그 하이라이트', 'max': 3},
        ],
    },
    {
        'id': 'basketball',
        'label': '농구',
        'query': 'KBL OR WKBL 프로농구 when:3d',
        'max_news': 8,
        'channels': [
            # KBL TV (@onkbl) — 한국프로농구 공식 채널
            {'id': 'UCoki0B1g_yItdxRWRxe_syg', 'name': 'KBL TV', 'max': 3},
        ],
    },
    {
        'id': 'volleyball',
        'label': '배구',
        'query': 'V리그 OR KOVO 프로배구 when:3d',
        'max_news': 8,
        'channels': [
            # KOVO (@KOVOvolley) — 한국배구연맹 공식 채널
            {'id': 'UC-QIqPAffXGJVgy_tnn145w', 'name': 'KOVO', 'max': 3},
        ],
    },
    {
        'id': 'baseball',
        'label': '야구',
        'query': 'KBO OR 프로야구 when:3d',
        'max_news': 8,
        'channels': [
            # KBO (@KBO1982) — KBO 공식 채널
            {'id': 'UCoVz66yWHzVsXAFG8WhJK9g', 'name': 'KBO', 'max': 3},
        ],
    },
    {
        'id': 'world',
        'label': '해외',
        'query': 'EPL OR 라리가 OR 분데스리가 OR 챔피언스리그 OR NBA OR MLB OR 손흥민 OR 김민재 OR 이강인 OR 이정후 when:3d',
        'max_news': 8,
        'channels': [],  # 해외 리그 공식 채널은 추가 검증 후 연결
    },
]

# 사행성·도박·베팅 관련 기사 제외 (스토어 정책 보호)
GAMBLING_WORDS = [
    '토토', '베팅', '배팅', '배당', '프로토', '승부식', '사설', '도박', '카지노', '바카라',
    '먹튀', '양방', '언오버', '배트맨', '픽스터', '승무패', '적중률', '적중', '핸디캡', '핸디',
    '픽', 'odds', 'betting', 'gamble', 'sportsbook', 'casino',
]
GAMBLING_RE = re.compile('|'.join(re.escape(w) for w in GAMBLING_WORDS), re.I)


def is_gambling(*texts):
    joined = ' '.join(t or '' for t in texts)
    return bool(GAMBLING_RE.search(joined))


def http_get(url):
    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': UA,
            'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
            'Accept-Language': 'ko-KR,ko;q=0.9',
        },
    )
    last_err = None
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
                return res.read()
        except Exception as err:  # noqa: BLE001 — 소스별 실패는 건너뛴다
            last_err = err
            if attempt == 0:
                time.sleep(1.2)
    raise last_err


def strip_html(raw):
    s = re.sub(r'<[^>]+>', ' ', raw or '')
    s = html_lib.unescape(s)
    s = s.replace('\xa0', ' ')
    return re.sub(r'\s+', ' ', s).strip()


def to_iso_utc(dt):
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


def norm_title_for_dedupe(title):
    s = re.sub(r'[^0-9a-zA-Z가-힣]', '', (title or '').lower())
    return s


DOMAIN_NEWS_RE = re.compile(r'^news\.([a-z0-9-]+)\.(?:co\.kr|com|kr|net)$', re.I)


def clean_source(source):
    """Google 뉴스 source가 도메인으로 오는 경우(예: news.sbs.co.kr)만 언론사명으로 다듬는다."""
    s = (source or '').strip()
    m = DOMAIN_NEWS_RE.match(s)
    if m:
        label = m.group(1).upper() if len(m.group(1)) <= 5 else m.group(1).capitalize()
        return f'{label} 뉴스'
    return s


def split_title_source(raw_title, raw_source):
    """Google News 제목 끝의 ' - 언론사명'을 분리한다."""
    title = strip_html(raw_title)
    source = strip_html(raw_source)
    if source and title.endswith(' - ' + source):
        title = title[: -(len(source) + 3)].strip()
    elif not source and ' - ' in title:
        head, tail = title.rsplit(' - ', 1)
        tail = tail.strip()
        if 0 < len(tail) <= 24:
            title, source = head.strip(), tail
    return title, source


def make_summary(description, title, source):
    """RSS description에서 1줄 요약을 만든다. 제목·언론사만 반복되면 빈 문자열."""
    text = strip_html(description)
    if not text:
        return ''
    for piece in (title, source):
        if piece:
            text = text.replace(piece, ' ')
    text = re.sub(r'\s+', ' ', text).strip(' -·|')
    if len(text) < 12:
        return ''
    # 도메인·URL 잔여물만 남으면 요약으로 쓰지 않는다
    if re.match(r'^(?:https?://)?[a-z0-9.-]+\.[a-z]{2,}(?:/\S*)?$', text, re.I):
        return ''
    if len(text) > 140:
        text = text[:138].rstrip() + '…'
    return text


def hash_id(prefix, value):
    return f'{prefix}-' + hashlib.sha1(value.encode('utf-8')).hexdigest()[:10]


def fetch_google_news(sport):
    q = urllib.parse.urlencode({'q': sport['query'], 'hl': 'ko', 'gl': 'KR', 'ceid': 'KR:ko'})
    url = 'https://news.google.com/rss/search?' + q
    root = ET.fromstring(http_get(url))
    out = []
    for it in root.findall('./channel/item'):
        raw_title = it.findtext('title') or ''
        raw_source = it.findtext('source') or ''
        link = (it.findtext('link') or '').strip()
        pub = (it.findtext('pubDate') or '').strip()
        desc = it.findtext('description') or ''
        if not raw_title or not link:
            continue
        title, source = split_title_source(raw_title, raw_source)
        source = clean_source(source)
        if not title or not source:
            continue  # 출처 없는 기사는 내보내지 않는다
        if not link.startswith('https://'):
            continue
        if is_gambling(title, source):
            continue
        try:
            published = to_iso_utc(parsedate_to_datetime(pub))
        except Exception:  # noqa: BLE001
            continue
        summary = make_summary(desc, title, raw_source)
        if summary and is_gambling(summary):
            summary = ''
        out.append({
            'id': hash_id('news', link),
            'sport': sport['id'],
            'type': 'news',
            'title': title,
            'source': source,
            'publishedAt': published,
            'url': link,
            'summary': summary,
        })
    # 최신순 → 중복 제거 → 상한
    out.sort(key=lambda x: x['publishedAt'], reverse=True)
    return out


ATOM_NS = {
    'a': 'http://www.w3.org/2005/Atom',
    'yt': 'http://www.youtube.com/xml/schemas/2015',
    'media': 'http://search.yahoo.com/mrss/',
}


def fetch_youtube_channel(sport, channel):
    url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + urllib.parse.quote(channel['id'])
    root = ET.fromstring(http_get(url))
    feed_title = (root.findtext('a:title', namespaces=ATOM_NS) or channel['name']).strip()
    out = []
    for entry in root.findall('a:entry', ATOM_NS):
        vid = (entry.findtext('yt:videoId', namespaces=ATOM_NS) or '').strip()
        title = strip_html(entry.findtext('a:title', namespaces=ATOM_NS) or '')
        published_raw = (entry.findtext('a:published', namespaces=ATOM_NS) or '').strip()
        if not vid or not title or not published_raw:
            continue
        if is_gambling(title):
            continue
        try:
            published = to_iso_utc(datetime.fromisoformat(published_raw))
        except Exception:  # noqa: BLE001
            continue
        author = (entry.findtext('a:author/a:name', namespaces=ATOM_NS) or '').strip()
        source = feed_title or author or channel['name']
        out.append({
            'id': 'hl-' + vid,
            'sport': sport['id'],
            'type': 'highlight',
            'title': title,
            'source': source,
            'publishedAt': published,
            'url': f'https://www.youtube.com/watch?v={vid}',
            'thumb': f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg',
        })
    out.sort(key=lambda x: x['publishedAt'], reverse=True)
    return out[: channel.get('max', 3)]


def build_payload():
    seen_urls = set()
    seen_titles = set()
    items = []
    errors = []

    for sport in SPORTS:
        # 1) 뉴스
        news = []
        try:
            candidates = fetch_google_news(sport)
        except Exception as err:  # noqa: BLE001
            errors.append(f"{sport['id']} news: {err}")
            candidates = []
        for n in candidates:
            key_url = n['url'].split('?')[0]
            key_title = norm_title_for_dedupe(n['title'])
            if key_url in seen_urls or key_title in seen_titles:
                continue
            seen_urls.add(key_url)
            seen_titles.add(key_title)
            news.append(n)
            if len(news) >= sport['max_news']:
                break
        items.extend(news)

        # 2) 공식 채널 영상
        for ch in sport['channels']:
            try:
                videos = fetch_youtube_channel(sport, ch)
            except Exception as err:  # noqa: BLE001
                errors.append(f"{sport['id']} yt {ch['id']}: {err}")
                continue
            for v in videos:
                key_title = norm_title_for_dedupe(v['title'])
                if v['id'] in seen_urls or key_title in seen_titles:
                    continue
                seen_urls.add(v['id'])
                seen_titles.add(key_title)
                items.append(v)

    by_sport = {}
    for s in SPORTS:
        by_sport[s['id']] = {
            'news': sum(1 for x in items if x['sport'] == s['id'] and x['type'] == 'news'),
            'highlight': sum(1 for x in items if x['sport'] == s['id'] and x['type'] == 'highlight'),
        }
    news_n = sum(1 for x in items if x['type'] == 'news')
    hl_n = sum(1 for x in items if x['type'] == 'highlight')
    return {
        'updatedAt': to_iso_utc(datetime.now(timezone.utc)),
        'sources': {
            'news': 'Google News KR RSS',
            'highlight': 'YouTube 공식 채널 RSS',
            'notice': '기사 제목·링크 및 공식 영상의 저작권은 각 언론사와 공식 채널에 있습니다.',
        },
        'counts': {
            'news': news_n,
            'highlight': hl_n,
            'total': len(items),
            'bySport': by_sport,
        },
        'items': items,
    }, errors


def main():
    out_path = OUT_PATH
    args = sys.argv[1:]
    if '--out' in args:
        out_path = os.path.abspath(args[args.index('--out') + 1])

    payload, errors = build_payload()
    if not payload['items']:
        print('ERROR: 수집된 항목이 0건입니다.', file=sys.stderr)
        for e in errors:
            print('  -', e, file=sys.stderr)
        return 1

    # 직전 실행과 내용이 같으면 파일을 다시 쓰지 않는다 (updatedAt 유지)
    if os.path.exists(out_path):
        try:
            with open(out_path, encoding='utf-8') as f:
                prev = json.load(f)
            if prev.get('items') == payload['items'] and prev.get('counts') == payload['counts']:
                print(f"변경 없음 — {out_path} (항목 {len(payload['items'])}건 유지, updatedAt {prev.get('updatedAt')})")
                for e in errors:
                    print('  소스 실패(건너뜀):', e)
                return 0
        except Exception:  # noqa: BLE001
            pass

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    tmp = out_path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)
        f.write('\n')
    os.replace(tmp, out_path)

    c = payload['counts']
    print(f"저장 완료 — {out_path}")
    print(f"  updatedAt {payload['updatedAt']}  ·  뉴스 {c['news']} / 하이라이트 {c['highlight']} / 총 {c['total']}")
    for sid, v in c['bySport'].items():
        print(f"  - {sid}: 뉴스 {v['news']} · 하이라이트 {v['highlight']}")
    for e in errors:
        print('  소스 실패(건너뜀):', e)
    return 0


if __name__ == '__main__':
    sys.exit(main())
