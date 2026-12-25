#!/usr/bin/env python3
"""TEAMLOOK SPORTS 실시간 뉴스·하이라이트 수집기 (v2.5.1)

외부 유료 API 없이 표준 라이브러리만으로 아래 공개 RSS를 읽어
`teamlook/data/live_news.json`을 만든다.

  · Google News KR RSS  : 종목별 최신 기사 (제목 · 언론사 · 발행시각 · 원문 링크 · 대표 사진 URL)
  · YouTube 공식 채널 RSS: 종목별 최신 공식 영상 (제목 · 채널 · 발행시각 · 영상 링크 · 썸네일)

원칙
  · 기사 전문·사진 파일은 복제/재호스팅하지 않는다. 제목·언론사·발행시각·링크와
    언론사가 공개한 og:image URL만 담는다 (이미지 파일은 저장소에 넣지 않는다).
  · og:image는 Google 뉴스 리다이렉트 링크 → 실제 언론사 URL → <meta property="og:image"> 순서로
    찾는다. 실패·차단·1px 트래커·비보안(http) 주소면 image를 빈 문자열로 둔다(프론트가 종목별 기본 이미지로 폴백).
  · 사행성/도박 관련 기사는 자동 제외한다 (스토어 정책 보호).
  · 공식 채널은 직접 검증한 channel_id만 사용한다. 실패한 소스는 조용히 건너뛴다.
  · 내용이 직전 실행과 같으면 파일을 다시 쓰지 않는다 (updatedAt 유지).

실행: python3 teamlook/scripts/update_news.py
"""
import base64
import concurrent.futures
import hashlib
import html as html_lib
import json
import os
import random
import re
import struct
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, 'data', 'live_news.json')

UA = 'Mozilla/5.0 (compatible; TEAMLOOK-SPORTS-news-bot/2.5; +https://mememt77-afk.github.io/teamlook/)'
TIMEOUT = 20

# ── v2.5.1 대표 사진(og:image) ───────────────────────────────────────────
# 언론사 페이지는 일반 브라우저 UA로 읽는다. 짧은 타임아웃으로 빨리 포기한다.
UA_BROWSER = (
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
)
IMG_TIMEOUT = 8
IMAGE_MAX_FALLBACK = 4  # 동시에 조회할 언론사 페이지 수
# 1px 트래커·기본 로고/기본 이미지 패턴 (경로 기준)
BAD_IMAGE_RE = re.compile(
    r'(?:^|[/_.-])(?:logo|default|noimage|no_image|no-img|placeholder|blank|spacer|pixel|1x1|transparent|sbsnews_cover|profile)(?:[/_.-]|$)',
    re.I,
)
OG_IMAGE_RES = [
    re.compile(r'<meta[^>]+(?:property|name)\s*=\s*["\']og:image(?::secure_url|:url)?["\'][^>]*content\s*=\s*["\']([^"\']+)["\']', re.I),
    re.compile(r'<meta[^>]+content\s*=\s*["\']([^"\']+)["\'][^>]*(?:property|name)\s*=\s*["\']og:image(?::secure_url|:url)?["\']', re.I),
]
GOOGLE_BATCH_URL = 'https://news.google.com/_/DotsSplashUi/data/batchexecute'
# Google News는 동시 요청에 429를 주므로 동시 2개·최소 간격 0.35초로 제한한다.
_GOOGLE_SEM = threading.Semaphore(2)
_GOOGLE_LOCK = threading.Lock()
_GOOGLE_LAST = [0.0]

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
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
                return res.read()
        except Exception as err:  # noqa: BLE001 — 소스별 실패는 건너뛴다
            last_err = err
            if attempt < 2:
                time.sleep(1.2 * (attempt + 1))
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


def google_request(url, data=None, headers=None, timeout=IMG_TIMEOUT):
    """Google 뉴스 요청 전용 — 동시성·간격 제한 + 429/5xx 재시도."""
    hdrs = headers or {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
        'Accept-Language': 'ko-KR,ko;q=0.9',
    }
    for attempt in range(4):
        with _GOOGLE_LOCK:
            wait = _GOOGLE_LAST[0] + 0.35 - time.time()
            if wait > 0:
                time.sleep(wait)
            _GOOGLE_LAST[0] = time.time()
        with _GOOGLE_SEM:
            try:
                req = urllib.request.Request(url, data=data, headers=hdrs)
                with urllib.request.urlopen(req, timeout=timeout) as res:
                    return res.read()
            except urllib.error.HTTPError as err:
                if err.code in (429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep(1.4 * (attempt + 1) + random.random() * 0.6)
                    continue
                raise
            except Exception:  # noqa: BLE001
                if attempt < 2:
                    time.sleep(0.9 * (attempt + 1))
                    continue
                raise


def decode_legacy_google_id(aid):
    """예전 형식의 Google 뉴스 기사 ID(CBMi...)는 base64 안에 원문 URL이 들어 있다."""
    try:
        raw = base64.urlsafe_b64decode(aid + '=' * (-len(aid) % 4))
        m = re.search(rb'https?://[\x21-\x7e]+', raw)
        if m:
            return m.group(0).decode('utf-8', 'ignore')
    except Exception:  # noqa: BLE001
        return None
    return None


def resolve_google_article(google_url):
    """Google 뉴스 리다이렉트 링크 → 실제 언론사 URL. 실패하면 None."""
    try:
        aid = google_url.split('/articles/', 1)[1].split('?', 1)[0]
    except IndexError:
        return None
    if not aid or '/' in aid:
        return None
    legacy = decode_legacy_google_id(aid)
    if legacy:
        return legacy
    try:
        page = google_request(google_url)
    except Exception:  # noqa: BLE001
        return None
    text = page.decode('utf-8', 'ignore')
    sg = re.search(r'data-n-a-sg="([^"]+)"', text)
    ts = re.search(r'data-n-a-ts="([^"]+)"', text)
    if not sg or not ts:
        return None
    inner = json.dumps([
        'garturlreq',
        [['ko-KR', 'KR', ['FINANCE_TOP_INDICES', 'WEB_TEST_1_0_0'], None, None, 1, 1, 'KR:ko', None, 180,
          None, None, None, None, None, 0, None, None, [1608992183, 723341000]],
         'ko-KR', 'KR', 1, [2, 3, 4, 8], 1, 0, '655000234', 0, 0, None, 0],
        aid, ts.group(1), sg.group(1),
    ])
    body = urllib.parse.urlencode({'f.req': json.dumps([[['Fbv4je', inner, None, 'generic']]])}).encode()
    try:
        res = google_request(
            GOOGLE_BATCH_URL,
            data=body,
            headers={
                'User-Agent': UA,
                'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                'Accept': '*/*',
            },
        )
    except Exception:  # noqa: BLE001
        return None
    m = re.search(r'garturlres\\",\\"(.*?)\\"', res.decode('utf-8', 'ignore'))
    if not m:
        return None
    real = m.group(1)
    # 응답이 JSON 문자열 안에 한 번 더 이스케이프돼 있어(\u003d, \/, \u0026) 여러 겹을 풀다
    for _ in range(3):
        real = (real.replace('\\\\u003d', '=').replace('\\\\u0026', '&').replace('\\\\u003f', '?')
                    .replace('\\\\u0027', "'").replace('\\\\/', '/')
                    .replace('\\u003d', '=').replace('\\u0026', '&').replace('\\u003f', '?')
                    .replace('\\u0027', "'").replace('\\/', '/'))
    if not real.startswith(('https://', 'http://')) or '\\' in real:
        return None
    return real


def image_dimensions(data):
    """이미지 헤더 바이트에서 형식과 가로·세로 크기를 읽는다 (1px 트래커 판별용)."""
    if data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) >= 24:
        return 'png', *struct.unpack('>II', data[16:24])
    if data[:6] in (b'GIF87a', b'GIF89a') and len(data) >= 10:
        return 'gif', *struct.unpack('<HH', data[6:10])
    if data[:2] == b'\xff\xd8':
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            mark = data[i + 1]
            if mark in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack('>HH', data[i + 5:i + 9])
                return 'jpg', w, h
            if mark in (0xD8, 0xD9) or 0xD0 <= mark <= 0xD7:
                i += 2
                continue
            seg = struct.unpack('>H', data[i + 2:i + 4])[0]
            if seg < 2:
                break
            i += 2 + seg
        return 'jpg', None, None
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        if data[12:16] == b'VP8X' and len(data) >= 30:
            w = 1 + int.from_bytes(data[24:27], 'little')
            h = 1 + int.from_bytes(data[27:30], 'little')
            return 'webp', w, h
        if data[12:16] == b'VP8 ' and len(data) >= 30:
            w = struct.unpack('<H', data[26:28])[0] & 0x3FFF
            h = struct.unpack('<H', data[28:30])[0] & 0x3FFF
            return 'webp', w, h
        if data[12:16] == b'VP8L' and len(data) >= 25:
            b0, b1, b2, b3 = data[21:25]
            w = 1 + (((b1 & 0x3F) << 8) | b0)
            h = 1 + (((b3 & 0x0F) << 10) | (b2 << 2) | ((b1 & 0xC0) >> 6))
            return 'webp', w, h
        return 'webp', None, None
    return '?', None, None


def clean_image_url(raw, base_url):
    """og:image 값을 검증해 https 절대 주소만 남긴다. 트래커·기본 로고는 버린다."""
    u = html_lib.unescape(raw or '').strip().strip('\'"')
    if not u or u.lower().startswith('data:'):
        return ''
    u = urllib.parse.urljoin(base_url, u)
    parts = urllib.parse.urlsplit(u)
    if parts.scheme != 'https' or not parts.netloc:
        return ''  # 비보안 http·상대경로 깨짐은 쓰지 않는다
    if any(ch.isspace() for ch in u):
        return ''
    if BAD_IMAGE_RE.search(parts.path):
        return ''  # 1px 트래커·기본 로고/기본 이미지
    return u


def probe_image(url):
    """이미지 주소에서 앞 64KB만 받아 실제 이미지이고 너무 작지 않은지 확인한다."""
    hdrs = {
        'User-Agent': UA_BROWSER,
        'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'Range': 'bytes=0-65535',
    }
    try:
        req = urllib.request.Request(url, headers=hdrs)
        with urllib.request.urlopen(req, timeout=IMG_TIMEOUT) as res:
            ctype = (res.headers.get('Content-Type') or '').lower()
            data = res.read(65536)
    except urllib.error.HTTPError:
        # Range를 거부하는 서버는 일반 GET으로 한 번 더
        req = urllib.request.Request(url, headers={'User-Agent': UA_BROWSER, 'Accept': 'image/*,*/*;q=0.8'})
        with urllib.request.urlopen(req, timeout=IMG_TIMEOUT) as res:
            ctype = (res.headers.get('Content-Type') or '').lower()
            data = res.read(65536)
    kind, w, h = image_dimensions(data)
    if kind == '?' and 'image' not in ctype:
        return False  # 이미지가 아닌 응답(로그인·오류 페이지 등)
    if len(data) < 900:
        return False  # 1px 트래커·아이콘 수준으로 너무 작다
    if w is not None and h is not None and (w < 80 or h < 50):
        return False
    return True


def fetch_og_image(publisher_url):
    """실제 언론사 기사 페이지에서 og:image를 찾아 검증된 https URL을 돌려준다."""
    if not publisher_url or not publisher_url.startswith(('https://', 'http://')):
        return ''
    try:
        req = urllib.request.Request(publisher_url, headers={
            'User-Agent': UA_BROWSER,
            'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
            'Accept-Language': 'ko-KR,ko;q=0.9',
        })
        with urllib.request.urlopen(req, timeout=IMG_TIMEOUT) as res:
            final_url = res.geturl()
            charset = res.headers.get_content_charset() or 'utf-8'
            head = res.read(300000)
    except Exception:  # noqa: BLE001 — 차단·타임아웃은 빈 값으로 두고 프론트 폴백
        return ''
    try:
        html = head.decode(charset, 'ignore') if charset.lower() not in ('euc-kr', 'ks_c_5601-1987') else head.decode('euc-kr', 'ignore')
    except LookupError:
        html = head.decode('utf-8', 'ignore')
    for rx in OG_IMAGE_RES:
        m = rx.search(html)
        if m:
            img = clean_image_url(m.group(1), final_url)
            if not img:
                return ''
            try:
                return img if probe_image(img) else ''
            except Exception:  # noqa: BLE001
                return ''
    return ''


def enrich_news_images(items):
    """뉴스 항목마다 image 필드(대표 사진 URL, 없으면 '')를 채운다. 실패해도 항목은 그대로 둔다."""
    news = [it for it in items if it.get('type') == 'news']
    for it in news:
        it['image'] = ''
    if not news:
        return
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(4, len(news))) as ex:
        pubs = list(ex.map(resolve_google_article, [it['url'] for it in news]))
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(8, len(news))) as ex:
        imgs = list(ex.map(fetch_og_image, pubs))
    for it, img in zip(news, imgs):
        it['image'] = img or ''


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
            'image': '',  # v2.5.1 — enrich_news_images()가 대표 사진(og:image URL)으로 채운다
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


def build_payload(prev_items=None):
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

    # 소스 일시 장애(503·타임아웃)로 비어 버린 종목은 직전 스냅샷 항목을 그대로 유지한다.
    # — 한 번의 장애로 뉴스·하이라이트가 통째로 사라지지 않게 한다.
    if prev_items:
        for sport in SPORTS:
            sid = sport['id']
            if not any(x['sport'] == sid and x['type'] == 'news' for x in items):
                for old in prev_items:
                    if old.get('sport') != sid or old.get('type') != 'news' or not old.get('url'):
                        continue
                    key_url = old['url'].split('?')[0]
                    key_title = norm_title_for_dedupe(old.get('title'))
                    if key_url in seen_urls or key_title in seen_titles:
                        continue
                    seen_urls.add(key_url)
                    seen_titles.add(key_title)
                    kept = dict(old)
                    kept.setdefault('image', '')
                    items.append(kept)
            if sport['channels'] and not any(x['sport'] == sid and x['type'] == 'highlight' for x in items):
                for old in prev_items:
                    if old.get('sport') != sid or old.get('type') != 'highlight' or old.get('id') in seen_urls:
                        continue
                    seen_urls.add(old['id'])
                    items.append(dict(old))

    # 3) 뉴스 대표 사진(og:image URL) — 실패·차단·트래커면 빈 문자열(프론트 폴백)
    enrich_news_images(items)

    by_sport = {}
    for s in SPORTS:
        by_sport[s['id']] = {
            'news': sum(1 for x in items if x['sport'] == s['id'] and x['type'] == 'news'),
            'highlight': sum(1 for x in items if x['sport'] == s['id'] and x['type'] == 'highlight'),
        }
    news_n = sum(1 for x in items if x['type'] == 'news')
    hl_n = sum(1 for x in items if x['type'] == 'highlight')
    img_n = sum(1 for x in items if x['type'] == 'news' and x.get('image'))
    return {
        'updatedAt': to_iso_utc(datetime.now(timezone.utc)),
        'sources': {
            'news': 'Google News KR RSS',
            'highlight': 'YouTube 공식 채널 RSS',
            'notice': '기사 제목·링크 및 공식 영상의 저작권은 각 언론사와 공식 채널에 있습니다. 기사 대표 사진은 언론사가 공개한 og:image 주소를 그대로 참조하며 복제·저장하지 않습니다.',
        },
        'counts': {
            'news': news_n,
            'highlight': hl_n,
            'total': len(items),
            'newsWithImage': img_n,
            'newsFallbackImage': news_n - img_n,
            'bySport': by_sport,
        },
        'items': items,
    }, errors


def main():
    out_path = OUT_PATH
    args = sys.argv[1:]
    if '--out' in args:
        out_path = os.path.abspath(args[args.index('--out') + 1])

    prev_items = None
    if os.path.exists(out_path):
        try:
            with open(out_path, encoding='utf-8') as f:
                prev_items = json.load(f).get('items')
        except Exception:  # noqa: BLE001
            prev_items = None
    payload, errors = build_payload(prev_items)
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
    print(f"  대표 사진 og:image 확보 {c['newsWithImage']}건 · 폴백 {c['newsFallbackImage']}건")
    for sid, v in c['bySport'].items():
        print(f"  - {sid}: 뉴스 {v['news']} · 하이라이트 {v['highlight']}")
    for e in errors:
        print('  소스 실패(건너뜀):', e)
    return 0


if __name__ == '__main__':
    sys.exit(main())
